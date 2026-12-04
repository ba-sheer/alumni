import { Router } from "express";
import { z } from "zod";
import { HttpError } from "../../lib/errors.ts";
import { ProfileFields } from "../../lib/schemas.ts";
import { fetchProfile } from "../../lib/slack.ts";
import { notice } from "../../ui/components.ts";
import { currentUser, requireUser } from "../auth/api.ts";
import * as members from "../members/api.ts";
import type { ProfileInput } from "../members/api.ts";
import { profilePage } from "./views.ts";
import type { ProfileView } from "./views.ts";

export const router = Router();
const ProfileForm = ProfileFields.extend({
  listed: z.string().optional(),
  show_slack: z.string().optional(),
  show_email: z.string().optional(),
});
const Flash = z.object({
  saved: z.string().optional(),
  slack: z.string().optional(),
});
type Row = NonNullable<Awaited<ReturnType<typeof members.get>>>;
const fromRow = (m: Row): ProfileView => ({
  name: m.name,
  avatar: m.avatar,
  bio: m.bio ?? "",
  grad_year: m.gradYear?.toString() ?? "",
  currently: m.currently ?? "",
  location: m.location ?? "",
  skills: m.skills.join(", "),
  github: (m.github ?? "").replace("https://github.com/", ""),
  socials: m.socials ?? "",
  listed: m.listed,
  show_slack: m.showSlack,
  show_email: m.showEmail,
});
const fromBody = (b: ProfileInput, m: Row): ProfileView => ({
  name: m.name,
  avatar: m.avatar,
  bio: b.bio,
  grad_year: b.grad_year,
  currently: b.currently,
  location: b.location,
  skills: b.skills,
  github: b.github,
  socials: b.socials,
  listed: b.listed === "on",
  show_slack: b.show_slack === "on",
  show_email: b.show_email === "on",
});
const member = async (id: string): Promise<Row> => {
  const m = await members.get(id);
  if (!m) throw new HttpError(404, "Member not found.");
  return m;
};
router.get("/profile", requireUser, async (req, res) => {
  const user = currentUser(req),
    q = Flash.parse(req.query),
    m = await member(user.id);
  const flash = q.saved
    ? notice("success", "Profile saved.")
    : q.slack === "none"
      ? notice(
          "error",
          "Slack profile unavailable. Fill the fields in by hand.",
        )
      : "";
  res.send(profilePage(user, fromRow(m), { notice: flash }));
});
router.post("/profile", requireUser, async (req, res) => {
  const user = currentUser(req),
    form = ProfileForm.parse(req.body),
    { errors } = await members.setProfile(user.id, form);
  if (errors.length === 0) return void res.redirect("/profile?saved=1");
  res
    .status(422)
    .send(
      profilePage(user, fromBody(form, await member(user.id)), {
        errors,
        notice: notice("error", "Fix the highlighted fields and save again."),
      }),
    );
});
router.post("/profile/slack", requireUser, async (req, res) => {
  const m = await member(currentUser(req).id),
    slack = await fetchProfile(m.slackId);
  if (!slack) return void res.redirect("/profile?slack=none");
  await members.applySlackDefaults(m.id, slack, { overwrite: true });
  res.redirect("/profile");
});
