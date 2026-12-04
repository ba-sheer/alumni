import { randomBytes, timingSafeEqual } from "crypto";
import { Router } from "express";
import { z } from "zod";
import { config } from "../../config/env.ts";
import { HttpError } from "../../lib/errors.ts";
import { fetchProfile } from "../../lib/slack.ts";
import * as members from "../members/api.ts";
import { signIn, signOut } from "./api.ts";

const { issuer, clientId, clientSecret } = config.hca;
const redirectUri = `${config.baseUrl}/auth/callback`;
const Callback = z.object({
  code: z.string().min(1).max(2048),
  state: z.string().min(1).max(128),
});
const Token = z.object({ access_token: z.string().min(1) });
const Me = z.object({
  identity: z.object({
    id: z.string().min(1),
    first_name: z.string().nullish(),
    last_name: z.string().nullish(),
    primary_email: z.string().nullish(),
    slack_id: z.string().nullish(),
  }),
});

const same = (a: string, b: string): boolean =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

const call = async <S extends z.ZodTypeAny>(
  schema: S,
  url: string,
  init: RequestInit,
): Promise<z.infer<S>> => {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(8000) });
  const parsed = schema.safeParse(await res.json().catch(() => null));
  if (!res.ok || !parsed.success)
    throw new HttpError(502, "Sign-in failed. Try again.");
  return parsed.data;
};
export const router = Router();
router.get("/login", (req, res) => {
  const state = randomBytes(16).toString("hex");
  req.session.state = state;
  const p = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid profile email name slack_id",
    state,
  });
  res.redirect(`${issuer}/oauth/authorize?${p}`);
});
router.get("/callback", async (req, res) => {
  const q = Callback.parse(req.query),
    expected = req.session.state;
  if (!expected || !same(q.state, expected))
    throw new HttpError(400, "Sign-in expired. Try again.");
  const token = await call(Token, `${issuer}/oauth/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      code: q.code,
      grant_type: "authorization_code",
    }),
  });
  const { identity: i } = await call(Me, `${issuer}/api/v1/me`, {
    headers: { authorization: `Bearer ${token.access_token}` },
  });
  const m = await members.upsert({
    id: i.id,
    name: [i.first_name, i.last_name].filter(Boolean).join(" "),
    email: i.primary_email ?? null,
    slackId: i.slack_id ?? null,
  });
  const slack = await fetchProfile(m.slackId);
  if (slack) await members.applySlackDefaults(m.id, slack);
  await signIn(req, m.id);
  res.redirect("/apply");
});
router.post("/logout", async (req, res) => {
  await signOut(req);
  res.clearCookie("hca");
  res.redirect("/");
});
