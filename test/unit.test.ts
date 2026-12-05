import { describe, expect, it } from 'vitest';
import { HttpError, classify } from '../src/lib/errors.ts';
import { glyphForUrl } from '../src/ui/icons.ts';
import { originAllowed } from '../src/lib/origin.ts';
import { paginate } from '../src/lib/paginate.ts';
import { like } from '../src/lib/sql.ts';
import { profileFields } from '../src/ui/components.ts';
import { pager } from '../src/ui/pager.ts';
import { verifyWebhook } from '../src/lib/webhook.ts';
import { signWebhook } from './helpers.ts';
import { normalizeProfile } from '../src/modules/members/rules.ts';
import type { ProfileInput } from '../src/modules/members/rules.ts';
const form = (p: Partial<ProfileInput> = {}): ProfileInput => ({ bio: '', grad_year: '', currently: '', location: '', skills: '', github: '', socials: '', ...p });

describe('profile rules', () => {
  it('turns a github username into a profile url', () => expect(normalizeProfile(form({ github: '@octocat' })).github).toBe('https://github.com/octocat'));
  it('rejects github urls on other hosts', () => {
    expect(normalizeProfile(form({ github: 'https://github.com.evil.io/x' })).github).toBeNull();
    expect(normalizeProfile(form({ github: 'https://github.com/hackclub' })).github).toBe('https://github.com/hackclub');
  });
  it('drops non-http links and caps at six', () => {
    expect(normalizeProfile(form({ socials: 'javascript:alert(1)\nhttps://x.com/a' })).socials).toBe('https://x.com/a');
    const many = Array.from({ length: 9 }, (_, i) => `https://example.com/${i}`).join('\n');
    expect(normalizeProfile(form({ socials: many })).socials?.split('\n')).toHaveLength(6);
  });
  it('reports invalid class year and github', () => {
    expect(normalizeProfile(form({ grad_year: '1850', github: 'not a user!' })).errors).toEqual(['grad_year', 'github']);
    expect(normalizeProfile(form({ grad_year: '2021', github: 'octocat' })).errors).toEqual([]);
  });
  it('lowercases, de-duplicates and caps skills', () => {
    const s = normalizeProfile(form({ skills: 'Rust, rust, PCB, ' + Array.from({ length: 12 }, (_, i) => `s${i}`).join(',') })).skills;
    expect(s[0]).toBe('rust'); expect(s).toHaveLength(8);
  });
  it('privacy checkboxes are off unless posted', () => {
    const off = normalizeProfile(form()); const on = normalizeProfile(form({ listed: 'on', show_slack: 'on', show_email: 'on' }));
    expect([off.listed, off.showSlack, off.showEmail]).toEqual([false, false, false]);
    expect([on.listed, on.showSlack, on.showEmail]).toEqual([true, true, true]);
  });
});

describe('csrf origin rule', () => {
  const allowed = ['https://alumni.example.org'];
  it('rejects when both headers are missing', () => expect(originAllowed(undefined, undefined, allowed)).toBe(false));
  it('accepts a matching origin or matching referer', () => {
    expect(originAllowed('https://alumni.example.org', undefined, allowed)).toBe(true);
    expect(originAllowed(undefined, 'https://alumni.example.org/profile', allowed)).toBe(true);
  });
  it('rejects when either present header fails, even if the other is good', () => {
    expect(originAllowed('https://evil.example', 'https://alumni.example.org/', allowed)).toBe(false);
    expect(originAllowed('https://alumni.example.org', 'https://evil.example/', allowed)).toBe(false);
    expect(originAllowed('null', undefined, allowed)).toBe(false);
    expect(originAllowed(undefined, 'not a url', allowed)).toBe(false);
  });
});

describe('webhook verification', () => {
  const secret = 'unit-test-secret-123456', raw = Buffer.from('{"a":1}'), now = 1_800_000_000_000, ts = String(now / 1000);
  const good = signWebhook(secret, ts, raw);
  it('accepts a fresh, correctly signed body', () => expect(verifyWebhook({ secret, timestamp: ts, signature: good, raw, nowMs: now })).toBe('ok'));
  it('rejects a tampered body, wrong key, wrong length and non-hex signatures', () => {
    expect(verifyWebhook({ secret, timestamp: ts, signature: good, raw: Buffer.from('{"a":2}'), nowMs: now })).toBe('bad_signature');
    expect(verifyWebhook({ secret: 'other-secret-1234567', timestamp: ts, signature: good, raw, nowMs: now })).toBe('bad_signature');
    expect(verifyWebhook({ secret, timestamp: ts, signature: good.slice(2), raw, nowMs: now })).toBe('bad_signature');
    expect(verifyWebhook({ secret, timestamp: ts, signature: 'zz'.repeat(32), raw, nowMs: now })).toBe('bad_signature');
  });
  it('rejects a validly signed but stale timestamp (older than 5 minutes)', () => {
    const old = String(now / 1000 - 301);
    expect(verifyWebhook({ secret, timestamp: old, signature: signWebhook(secret, old, raw), raw, nowMs: now })).toBe('stale');
    const edge = String(now / 1000 - 299);
    expect(verifyWebhook({ secret, timestamp: edge, signature: signWebhook(secret, edge, raw), raw, nowMs: now })).toBe('ok');
  });
});

describe('pager and icons', () => {
  it('shows first, last and neighbours with gaps', () => {
    const h = pager(5, 12, n => `/p?${n}`);
    expect(h).toContain('aria-current="page">5<'); expect(h).toContain('>12<'); expect(h).toContain('&hellip;'); expect(h).not.toContain('>8<');
    expect(pager(1, 1, () => '')).toBe('');
  });
  it('maps hosts to glyphs', () => { expect(glyphForUrl('https://www.linkedin.com/in/x')).toBe('linkedin'); expect(glyphForUrl('https://me.dev')).toBe('link'); });
});

describe('shared helpers', () => {
  it('paginate clamps hostile page numbers', () => {
    expect(paginate(142, 100000, 12)).toEqual({ page: 12, pages: 12, offset: 132 });
    expect(paginate(0, 5, 12)).toEqual({ page: 1, pages: 1, offset: 0 });
    expect(paginate(30, -3, 12)).toEqual({ page: 1, pages: 3, offset: 0 });
  });
  it('like escapes wildcards', () => expect(like('50%_a\\b')).toBe('%50\\%\\_a\\\\b%'));
});
describe('error classification', () => {
  it('passes expected errors through with their own message', () => expect(classify(new HttpError(404, 'Nope.'))).toEqual({ status: 404, message: 'Nope.', expected: true }));
  it('maps validation errors to 400', () => { const e = new Error('x'); e.name = 'ZodError'; expect(classify(e).status).toBe(400); });
  it('maps database constraint violations, including wrapped causes, to 409', () => {
    expect(classify(Object.assign(new Error('db'), { code: '23514' })).status).toBe(409);
    expect(classify(Object.assign(new Error('wrapped'), { cause: { code: '23505' } })).status).toBe(409);
  });
  it('never leaks details of unexpected errors', () => {
    const r = classify(new Error('password=hunter2 at /srv/app/secret.ts'));
    expect(r.status).toBe(500); expect(r.expected).toBe(false); expect(r.message).not.toContain('hunter2');
  });
});

describe('shared listing fields', () => {
  it('escapes values and flags only the fields in error', () => {
    const html = profileFields({ bio: '<b>x</b>', grad_year: '1850', currently: '', location: '', skills: '', github: '', socials: '' }, ['grad_year']);
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;'); expect(html).not.toContain('<b>');
    expect(html).toContain('id="err-grad_year"'); expect(html).not.toContain('id="err-github"');
  });
});
