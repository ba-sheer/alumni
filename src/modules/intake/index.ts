import express, { Router } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { config } from "../../config/env.ts";
import { db } from "../../db/index.ts";
import { applications, contributions, webhookEvents } from "../../db/schema.ts";
import { verifyWebhook } from "../../lib/webhook.ts";
import { currentUser, requireUser } from "../auth/api.ts";
import * as members from "../members/api.ts";
import { applyPage } from "./views.ts";

const REPO = /https?:\/\/(?:www\.)?(?:github|gitlab)\.com\/[w.-]+/gi;
const SigHeaders = z.object({
  ts: z.string().regex(/^\d{10}$/),
  sig: z.string().regex(/^[0-9a-f]{64}$/i),
});
const Payload = z.object({
  submission: z.object({
    submissionId: z.string().min(1).max(200),
    questions: z
      .array(z.object({ name: z.string(), value: z.unknown() }))
      .default([]),
    urlParameters: z
      .array(z.object({ name: z.string(), value: z.string().nullish() }))
      .default([]),
  }),
});

export const hooks = Router();
hooks.post(
  "/fillout",
  express.raw({ type: "*/*", limit: "1mb" }),
  async (req, res) => {
    const h = SigHeaders.safeParse({
      ts: req.get("x-fillout-timestamp"),
      sig: req.get("x-fillout-signature"),
    });
    const raw: unknown = req.body;
    if (!h.success || !Buffer.isBuffer(raw))
      return void res.status(401).json({ error: "unauthorized" });
    if (
      verifyWebhook({
        secret: config.fillout.secret,
        timestamp: h.data.ts,
        signature: h.data.sig,
        raw,
      }) !== "ok"
    )
      return void res.status(401).json({ error: "unauthorized" });
    let json: unknown;
    try {
      json = JSON.parse(raw.toString("utf8"));
    } catch {
      return void res.status(400).json({ error: "invalid json" });
    }
    const p = Payload.safeParse(json);
    if (!p.success)
      return void res.status(400).json({ error: "invalid payload" });
    const { submissionId, questions, urlParameters } = p.data.submission;
    const memberId = urlParameters.find((u) => u.name === "hca_id")?.value;
    if (!memberId || !(await members.get(memberId)))
      return void res.status(422).json({ error: "unknown member" });
    const repos = [
      ...new Set(
        (JSON.stringify(questions).match(REPO) ?? []).map((u) =>
          u.replace(/\.git$/, ""),
        ),
      ),
    ];
    const outcome = await db.transaction(async (tx) => {
      const fresh = await tx
        .insert(webhookEvents)
        .values({ eventId: `fillout:${submissionId}`, source: "fillout" })
        .onConflictDoNothing()
        .returning({ id: webhookEvents.eventId });
      if (fresh.length === 0) return "duplicate" as const;
      const [app] = await tx
        .insert(applications)
        .values({ memberId, answers: questions })
        .onConflictDoUpdate({
          target: applications.memberId,
          set: { answers: questions, status: "pending" },
        })
        .returning({ id: applications.id });
      if (!app) throw new Error("application upsert returned no row");
      await tx
        .delete(contributions)
        .where(eq(contributions.applicationId, app.id));
      if (repos.length)
        await tx
          .insert(contributions)
          .values(repos.map((repoUrl) => ({ applicationId: app.id, repoUrl })));
      return "stored" as const;
    });
    res.json({
      ok: true,
      duplicate: outcome === "duplicate",
      repos: repos.length,
    });
  },
);

export const router = Router();
router.get("/apply", requireUser, async (req, res) => {
  const user = currentUser(req);
  const [app] = await db
    .select({ status: applications.status, note: applications.note })
    .from(applications)
    .where(eq(applications.memberId, user.id));
  res.send(
    applyPage(
      user,
      app,
      `${config.fillout.formUrl}?${new URLSearchParams({ hca_id: user.id, name: user.name })}`,
    ),
  );
});
