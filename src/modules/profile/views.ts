import { icon } from "../../ui/icons.ts";
import { avatar, ProfileFields } from "../../ui/components.ts";
import type { FieldKey } from "../../ui/components.ts";
import { page } from "../../ui/layout.ts";
import type { NavUser } from "../../ui/layout.ts";

export type ProfileView = {
  name: string;
  avatar: string | null;
  bio: string;
  grad_year: string;
  currently: string;
  location: string;
  skills: string;
  github: string;
  socials: string;
  listed: boolean;
  show_slack: boolean;
  show_email: boolean;
};

export const profilePage = (
  user: NavUser,
  v: ProfileView,
  o: { errors?: readonly FieldKey[]; notice?: string } = {},
): string => {
  const errors = o.errors ?? [];
  return page(
    "Profile",
    `<section class="narrow"><div class="who">${avatar(v, "big")}<h1>Your listing</h1></div>${o.notice ?? ""}
  <p>Every field is optional. Your Slack photo and title fill in the defaults; change anything you like.</p>
  <form method="post" action="/profile/slack" class="actions"><button class="btn ghost">${icon("slack")}Import from Slack</button></form>
  <form method="post" action="/profile" class="stack">${ProfileFields(v, errors)}
  <label class="check"><input type="checkbox" name="listed" ${v.listed ? "checked" : ""}>List me in the directory</label>
  <label class="check"><input type="checkbox" name="show_email" ${v.show_email ? "checked" : ""}>Show my email on my card</label>
  <label class="check"><input type="checkbox" name="show_slack" ${v.show_slack ? "checked" : ""}>Show my Slack button on my card</label>
  <div class="actions"><button class="btn solid">Save profile</button></div></form></section>`,
    user,
  );
};
