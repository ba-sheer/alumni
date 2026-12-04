import { and, asc, desc, eq, ilike, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Router } from "express";
import { z } from "zod";
import { config } from "../../config/env.ts";
import { limits } from "../../config/limits.ts";
import { db } from "../../db/index.ts";
import {
  applications,
  audit,
  contributions,
  members as memberTable,
} from "../../db/schema.ts";
import { HttpError } from "../../lib/errors.ts";
import { send } from "../../lib/mailer.ts";
import { paginate } from "../../lib/paginate.ts";
import { pageParam, ProfileFields, searchParam } from "../../lib/schemas.ts";
import { revokeSessions } from "../../lib/session.ts";
import { like } from "../../lib/sql.ts";
import { notice } from "../../ui/components.ts";
import { currentUser, requireAdmin, requireStaff } from "../auth/api.ts";
import * as roster from "../members/api.ts";
import {
  addPage,
  applicationPage,
  auditPage,
  MEMBER_STATUSES,
  membersPage,
  queuePage,
  QUEUE_SORTS,
  STATUSES,
} from "./views.ts";
export const router = Router();
const PER = limits.adminPageSize;
const Id = z.object({ id: z.coerce.number().int().positive() });
const Score = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v === undefined || v === "" ? null : Number(v)))
  .pipe(z.number().int().min(0).max(5).nullable());
const Decision = z.object({
  verdict: z.enum(["approved", "rejected"]),
  score: Score,
  note: z.string().max(2000).default(""),
});
const Bulk = z.object({
  verdict: z.enum(["approved", "rejected"]),
  ids: z.union([z.string(), z.array(z.string())]).optional(),
});
const QueueQuery = z.object({
  status: z.enum(STATUSES).catch("pending"),
  sort: z.enum(QUEUE_SORTS).catch("new"),
  q: searchParam,
  page: pageParam,
});
const MembersQuery = z.object({
  status: z.enum(MEMBER_STATUSES).catch("alumni"),
  q: searchParam,
  page: pageParam,
});
const AddForm = ProfileFields.extend({ name: z.string().max(100).default("") });
const Answers = z
  .array(z.object({ name: z.string(), value: z.unknown() }))
  .catch([]);
const note = (n: string) => (n ? `\n\nNote from the reviewer: ${n}` : "");
const MAIL = {
  approved: (n: string) => ({
    subject: "You are on the Hack Club alumni list",
    text: `Your application was approved.${note(n)}\n\nEdit your listing: ${config.baseUrl}/profile`,
  }),
  rejected: (n: string) => ({
    subject: "Update on your Hack Club alumni application",
    text: `Your application was not approved this time.${note(n)}\n\nYou can update your answers and resubmit: ${config.baseUrl}/apply`,
  }),
};
/** Decides a pending application. Non-pending ones must be reopened first (also enforced by a database trigger). */
async function decide(
  id: number,
  actor: string,
  verdict: "approved" | "rejected",
  score: number | null,
  text: string,
): Promise<void> {
  const memberId = await db.transaction(async (tx) => {
    const [a] = await tx
      .update(applications)
      .set({
        status: verdict,
        score: sql`coalesce(${score}, ${applications.score})`,
        note: text || null,
        reviewedBy: actor,
      })
      .where(and(eq(applications.id, id), eq(applications.status, "pending")))
      .returning({ memberId: applications.memberId });
    if (!a) return null;
    await tx
      .insert(audit)
      .values({
        applicationId: id,
        memberId: a.memberId,
        actor,
        action: verdict,
        score,
        note: text || null,
      });
    await roster.setStatus(
      a.memberId,
      verdict === "approved" ? "alumni" : "visitor",
      tx,
    );
    return a.memberId;
  });
  if (!memberId) return;
  const m = await roster.get(memberId);
  void send({ to: m?.email, ...MAIL[verdict](text) });
}
const ids = (v: string | string[] | undefined): number[] =>
  [v ?? []]
    .flat()
    .slice(0, PER)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);

router.get("/", requireStaff, async (req, res) => {
  const user = currentUser(req),
    q = QueueQuery.parse(req.query);
  const where = and(
    ilike(memberTable.name, like(q.q)),
    q.status === "all" ? undefined : eq(applications.status, q.status),
  );
  const repos = sql<number>`(select count(*)::int from ${contributions} where ${contributions.applicationId} = ${applications.id})`;
  const ORDER: Record<(typeof QUEUE_SORTS)[number], SQL> = {
    new: desc(applications.createdAt),
    old: asc(applications.createdAt),
    score: sql`${applications.score} desc nulls last`,
    repos: desc(repos),
  };
  const [count, summary] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(applications)
      .innerJoin(memberTable, eq(memberTable.id, applications.memberId))
      .where(where),
    db.execute<{
      pending: number;
      approved30: number;
      median: number | null;
    }>(sql`select
      (select count(*)::int from applications where status = 'pending') pending,
      (select count(*)::int from audit where action = 'approved' and at > now() - interval '30 days') approved30,
      (select percentile_cont(0.5) within group (order by extract(epoch from d.at - a.created_at) / 86400)::float8
         from applications a join lateral (select min(at) at from audit where application_id = a.id and action in ('approved', 'rejected')) d on d.at is not null) median`),
  ]);
  const total = count[0]?.n ?? 0,
    s = summary.rows[0];
  const { page, pages, offset } = paginate(total, q.page, PER);
  const rows = await db
    .select({
      id: applications.id,
      status: applications.status,
      score: applications.score,
      name: memberTable.name,
      email: memberTable.email,
      repos,
    })
    .from(applications)
    .innerJoin(memberTable, eq(memberTable.id, applications.memberId))
    .where(where)
    .orderBy(ORDER[q.sort])
    .limit(PER)
    .offset(offset);
  res.send(
    queuePage({
      user,
      ...q,
      rows,
      total,
      page,
      pages,
      summary: {
        pending: s?.pending ?? 0,
        approved30: s?.approved30 ?? 0,
        median: s?.median ?? null,
      },
      href: (n) =>
        `/admin?${new URLSearchParams({ status: q.status, sort: q.sort, q: q.q, page: String(n) })}`,
    }),
  );
});
router.post("/bulk", requireStaff, async (req, res) => {
  const user = currentUser(req),
    b = Bulk.parse(req.body);
  for (const id of ids(b.ids)) await decide(id, user.id, b.verdict, null, "");
  res.redirect("/admin");
});
// Reviewers add alumni directly. Registered before '/:id' so 'add' is never read as an application id.
router.get("/add", requireStaff, (req, res) => {
  const user = currentUser(req),
    q = z.object({ added: z.string().optional() }).parse(req.query);
  res.send(
    addPage(user, AddForm.parse({}), {
      notice: q.added ? notice("success", "Added to the directory.") : "",
    }),
  );
});
router.post("/add", requireStaff, async (req, res) => {
  const user = currentUser(req),
    form = AddForm.parse(req.body);
  const added = await db.transaction(async (tx) => {
    const r = await roster.addAlumnus(form, tx);
    if (r.id)
      await tx
        .insert(audit)
        .values({ memberId: r.id, actor: user.id, action: "added" });
    return r;
  });
  if (added.id) return void res.redirect("/admin/add?added=1");
  res
    .status(422)
    .send(
      addPage(user, form, {
        errors: added.errors,
        notice: notice("error", "Fix the highlighted fields and add again."),
      }),
    );
});
router.get("/members", requireAdmin, async (req, res) => {
  const user = currentUser(req),
    q = MembersQuery.parse(req.query);
  const { rows, total, page, pages } = await roster.adminMembers({
    ...q,
    per: PER,
  });
  res.send(
    membersPage({
      user,
      ...q,
      rows,
      total,
      page,
      pages,
      href: (n) =>
        `/admin/members?${new URLSearchParams({ status: q.status, q: q.q, page: String(n) })}`,
    }),
  );
});
router.post("/members/:id/remove", requireAdmin, async (req, res) => {
  const user = currentUser(req),
    id = z.string().min(1).max(200).parse(req.params.id);
  await db.transaction(async (tx) => {
    await roster.setStatus(id, "visitor", tx);
    await tx
      .insert(audit)
      .values({ memberId: id, actor: user.id, action: "removed" });
  });
  await revokeSessions(id);
  res.redirect("/admin/members");
});
router.get("/audit", requireAdmin, async (req, res) => {
  const actor = alias(memberTable, "actor"),
    target = alias(memberTable, "target");
  const rows = await db
    .select({
      at: audit.at,
      action: audit.action,
      score: audit.score,
      actor: actor.name,
      target: target.name,
    })
    .from(audit)
    .leftJoin(actor, eq(actor.id, audit.actor))
    .leftJoin(target, eq(target.id, audit.memberId))
    .orderBy(desc(audit.at))
    .limit(100);
  res.send(auditPage(currentUser(req), rows));
});
router.get("/:id", requireStaff, async (req, res) => {
  const user = currentUser(req),
    { id } = Id.parse(req.params);
  const [app] = await db
    .select({
      id: applications.id,
      status: applications.status,
      score: applications.score,
      note: applications.note,
      answers: applications.answers,
      name: memberTable.name,
    })
    .from(applications)
    .innerJoin(memberTable, eq(memberTable.id, applications.memberId))
    .where(eq(applications.id, id));
  if (!app) throw new HttpError(404, "Application not found.");
  const actor = alias(memberTable, "actor");
  const [repos, history] = await Promise.all([
    db
      .select({ url: contributions.repoUrl })
      .from(contributions)
      .where(eq(contributions.applicationId, id)),
    db
      .select({
        at: audit.at,
        action: audit.action,
        score: audit.score,
        note: audit.note,
        actor: actor.name,
      })
      .from(audit)
      .leftJoin(actor, eq(actor.id, audit.actor))
      .where(eq(audit.applicationId, id))
      .orderBy(desc(audit.at)),
  ]);
  res.send(
    applicationPage({
      user,
      app,
      repos: repos.map((r) => r.url),
      answers: Answers.parse(app.answers).filter((x) => x.value),
      history,
    }),
  );
});
router.post("/:id", requireStaff, async (req, res) => {
  const user = currentUser(req),
    { id } = Id.parse(req.params),
    b = Decision.parse(req.body);
  await decide(id, user.id, b.verdict, b.score, b.note);
  res.redirect("/admin");
});
router.post("/:id/reopen", requireStaff, async (req, res) => {
  const user = currentUser(req),
    { id } = Id.parse(req.params);
  await db.transaction(async (tx) => {
    const [a] = await tx
      .update(applications)
      .set({ status: "pending" })
      .where(
        and(
          eq(applications.id, id),
          sql`${applications.status} in ('approved', 'rejected')`,
        ),
      )
      .returning({ memberId: applications.memberId });
    if (!a) return;
    await tx
      .insert(audit)
      .values({
        applicationId: id,
        memberId: a.memberId,
        actor: user.id,
        action: "reopened",
      });
    await roster.setStatus(a.memberId, "visitor", tx);
  });
  res.redirect(`/admin/${id}`);
});
