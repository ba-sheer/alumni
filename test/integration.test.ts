// Needs PostgreSQL: set TEST_DATABASE_URL (shell, CI service container, or .env.test). Never skipped: without it the suite fails loudly.
// The database name must end in _test, so these tests can never touch real data.
import { randomUUID, createHmac } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { signWebhook } from './helpers.ts';
const suite = describe;
const TEST_DB = process.env['TEST_DATABASE_URL'] ?? '';
const SESSION_SECRET = 'test-session-secret-0123456789abcdef', HOOK_SECRET = 'test-webhook-secret-123456', ORIGIN = 'http://localhost:3000';
const signCookie = (sid: string) => `s:${sid}.${createHmac('sha256', SESSION_SECRET).update(sid).digest('base64').replace(/=+$/, '')}`;

suite('security, authorization and workflow', () => {
  let server: Server | undefined, base = '';
  let db: typeof import('../src/db/index.ts').db;
  const sessionFor = async (uid: string) => {
    const sid = randomUUID();
    await db.execute(sql`insert into session (sid, sess, expire) values (${sid}, ${JSON.stringify({ cookie: { originalMaxAge: 3_600_000, httpOnly: true, path: '/' }, uid })}::json, now() + interval '1 hour')`);
    return { sid, cookie: `hca=${encodeURIComponent(signCookie(sid))}` };
  };
  const form = { 'content-type': 'application/x-www-form-urlencoded' };
  const hook = (body: object, ts = String(Math.floor(Date.now() / 1000)), tamper = false) => {
    const raw = Buffer.from(JSON.stringify(body));
    return fetch(`${base}/hooks/fillout`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-fillout-timestamp': ts, 'x-fillout-signature': signWebhook(HOOK_SECRET, ts, raw) },
      body: tamper ? Buffer.from(JSON.stringify({ ...body, tampered: true })) : raw });
  };
  beforeAll(async () => {
    if (!TEST_DB) throw new Error('TEST_DATABASE_URL is not set. Start the test database and copy .env.test.example to .env.test (see README).');
    if (!new URL(TEST_DB).pathname.endsWith('_test')) throw new Error('TEST_DATABASE_URL must point at a database whose name ends in _test.');
    const mod = await import('../src/db/index.ts');
    db = mod.db; await mod.migrate();
    await db.execute(sql`insert into members (id, name) values ('admin1','Admin'), ('rev1','Reviewer'), ('user1','Plain User'), ('m-hook','Hook Member') on conflict (id) do nothing`);
    server = (await import('../src/app.ts')).createApp().listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    if (server) { server.closeAllConnections(); await new Promise<void>(done => server?.close(() => done())); }
    if (TEST_DB) await (await import('../src/db/index.ts')).close();
  });

  it('sends anonymous visitors to sign in for staff pages', async () => {
    const r = await fetch(`${base}/admin`, { redirect: 'manual' });
    expect(r.status).toBe(302); expect(r.headers.get('location')).toBe('/auth/login');
  });
  it('enforces roles per endpoint: member, reviewer and admin', async () => {
    const [user, rev, admin] = await Promise.all([sessionFor('user1'), sessionFor('rev1'), sessionFor('admin1')]);
    const get = (path: string, cookie: string) => fetch(`${base}${path}`, { headers: { cookie }, redirect: 'manual' });
    expect((await get('/admin', user.cookie)).status).toBe(403);
    expect((await get('/admin', rev.cookie)).status).toBe(200);
    expect((await get('/admin/members', rev.cookie)).status).toBe(403);
    expect((await get('/admin/audit', rev.cookie)).status).toBe(403);
    expect((await get('/admin/members', admin.cookie)).status).toBe(200);
    const remove = await fetch(`${base}/admin/members/user1/remove`, { method: 'POST', headers: { cookie: rev.cookie, origin: ORIGIN, ...form }, redirect: 'manual' });
    expect(remove.status).toBe(403);
  });
  it('lets reviewers add an alumnus as a regular directory entry, and nobody below reviewer', async () => {
    const [user, rev] = await Promise.all([sessionFor('user1'), sessionFor('rev1')]);
    const post = (cookie: string, fields: Record<string, string>) => fetch(`${base}/admin/add`, { method: 'POST', headers: { cookie, origin: ORIGIN, ...form }, body: new URLSearchParams(fields).toString(), redirect: 'manual' });
    const name = `Grace ${randomUUID().slice(0, 8)}`;
    expect((await fetch(`${base}/admin/add`, { headers: { cookie: user.cookie }, redirect: 'manual' })).status).toBe(403);
    expect((await fetch(`${base}/admin/add`, { headers: { cookie: rev.cookie }, redirect: 'manual' })).status).toBe(200);
    expect((await post(user.cookie, { name })).status).toBe(403);
    expect((await post(rev.cookie, { name: '  ' })).status).toBe(422);
    expect((await post(rev.cookie, { name, grad_year: '1850' })).status).toBe(422);
    expect((await post(rev.cookie, { name, grad_year: '2019', skills: 'Rust', github: 'gracem' })).status).toBe(302);
    const row = await db.execute<{ status: string; listed: boolean; show_email: boolean; email: string | null; skills: string[]; github: string | null }>(sql`select status, listed, show_email, email, skills, github from members where name = ${name}`);
    expect(row.rows).toEqual([{ status: 'alumni', listed: true, show_email: false, email: null, skills: ['rust'], github: 'https://github.com/gracem' }]);
    expect(await (await fetch(`${base}/directory?${new URLSearchParams({ q: name })}`)).text()).toContain(name);
    const log = await db.execute<{ action: string }>(sql`select a.action from audit a join members m on m.id = a.member_id where m.name = ${name}`);
    expect(log.rows.map(r => r.action)).toEqual(['added']);
  });
  it('applies every migration to a fresh, empty database', async () => {
    const { default: pg } = await import('pg');
    const { drizzle } = await import('drizzle-orm/node-postgres');
    const { migrate } = await import('drizzle-orm/node-postgres/migrator');
    const scratch = `migrate_${randomUUID().replaceAll('-', '')}_test`;
    const admin = new pg.Pool({ connectionString: TEST_DB, max: 1 });
    const url = new URL(TEST_DB); url.pathname = `/${scratch}`;
    await admin.query(`create database ${scratch}`);
    const fresh = new pg.Pool({ connectionString: url.toString(), max: 1 });
    try {
      await migrate(drizzle(fresh), { migrationsFolder: 'drizzle' });
      const tables = await fresh.query<{ n: number }>(`select count(*)::int n from information_schema.tables where table_schema = 'public'`);
      expect(tables.rows[0]?.n).toBe(7);
      await fresh.query(`insert into audit (action) values ('added')`); // the enum value from migration 0001
      await migrate(drizzle(fresh), { migrationsFolder: 'drizzle' });     // re-running is a no-op
    } finally { await fresh.end(); await admin.query(`drop database ${scratch}`); await admin.end(); }
  });
  it('rolls a failed transaction back completely', async () => {
    const id = `rollback-${randomUUID()}`;
    await expect(db.transaction(async tx => {
      await tx.execute(sql`insert into members (id, name, status) values (${id}, 'Rolled Back', 'alumni')`);
      throw new Error('boom');
    })).rejects.toThrow('boom');
    expect((await db.execute<{ n: number }>(sql`select count(*)::int n from members where id = ${id}`)).rows[0]?.n).toBe(0);
  });
  it('rejects cookie-authenticated writes with missing or mismatched origin/referer', async () => {
    const { cookie } = await sessionFor('user1');
    const post = (headers: Record<string, string>) => fetch(`${base}/profile`, { method: 'POST', headers: { cookie, ...form, ...headers }, body: 'bio=hi', redirect: 'manual' });
    expect((await post({})).status).toBe(403);
    expect((await post({ origin: 'https://evil.example' })).status).toBe(403);
    expect((await post({ origin: ORIGIN, referer: 'https://evil.example/x' })).status).toBe(403);
    expect((await post({ origin: ORIGIN, referer: `${ORIGIN}/profile` })).status).toBe(302);
  });
  it('rejects bad signatures, tampered bodies and stale timestamps; deduplicates replays', async () => {
    const body = { submission: { submissionId: randomUUID(), questions: [{ name: 'Project', value: 'https://github.com/hackclub/sprig' }], urlParameters: [{ name: 'hca_id', value: 'm-hook' }] } };
    expect((await fetch(`${base}/hooks/fillout`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).status).toBe(401);
    expect((await hook(body, undefined, true)).status).toBe(401);
    expect((await hook(body, String(Math.floor(Date.now() / 1000) - 600))).status).toBe(401);
    const first = await hook(body); expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ ok: true, duplicate: false, repos: 1 });
    expect(await (await hook(body)).json()).toMatchObject({ ok: true, duplicate: true });
  });
  it('enforces workflow transitions in the database', async () => {
    await db.execute(sql`update applications set status = 'approved' where member_id = 'm-hook'`);
    await expect(db.execute(sql`update applications set status = 'rejected' where member_id = 'm-hook'`)).rejects.toThrow();
    await db.execute(sql`update applications set status = 'pending' where member_id = 'm-hook'`);
    await expect(db.execute(sql`update applications set score = 9 where member_id = 'm-hook'`)).rejects.toThrow();
  });
  it('clamps out-of-range pages instead of scanning a huge OFFSET', async () => {
    const r = await fetch(`${base}/directory?page=99999`);
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('Showing');
  });
  it('clamps staff pagination too', async () => {
    const [rev, admin] = await Promise.all([sessionFor('rev1'), sessionFor('admin1')]);
    expect((await fetch(`${base}/admin?page=100000`, { headers: { cookie: rev.cookie } })).status).toBe(200);
    expect((await fetch(`${base}/admin/members?page=100000`, { headers: { cookie: admin.cookie } })).status).toBe(200);
  });
  it('no longer exposes an icon proxy', async () => { expect((await fetch(`${base}/icons/not-vendored-xyz.svg`)).status).toBe(404); });
  it('deletes the session row on logout', async () => {
    const { sid, cookie } = await sessionFor('user1');
    const r = await fetch(`${base}/auth/logout`, { method: 'POST', headers: { cookie, origin: ORIGIN, ...form }, redirect: 'manual' });
    expect(r.status).toBe(302);
    const left = await db.execute<{ n: number }>(sql`select count(*)::int n from session where sid = ${sid}`);
    expect(left.rows[0]?.n).toBe(0);
  });
  it('counts concurrent rate-limit hits atomically', async () => {
    const { PgRateLimitStore } = await import('../src/lib/rate-limit.ts');
    const store = new PgRateLimitStore(`t-${randomUUID()}`, 60_000);
    const hits = await Promise.all(Array.from({ length: 25 }, () => store.increment('k')));
    expect(hits.map(h => h.totalHits).sort((a, b) => a - b)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
  });
});
