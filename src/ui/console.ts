import { head, signOutForm } from "./layout.ts";
const ITEMS = [
  ["queue", "/admin", "Applications", "false"],
  ["add", "/admin/add", "Add alumni", "false"],
  ["members", "/admin/members", "Members", true],
  ["audit", "/admin/audit", "Audit log", true],
] as const;

export const consolePage = (
  title: string,
  body: string,
  user: { admin: boolean },
  active: string,
): string => `${head(`${title}-Staff`, "console")}
<header class="console-bar"><a class="mark" href="/admin"><img src="/img/logo.svg"alt="Hack Club" height="36"></a>
<span class="role">${user.admin ? "Admin" : "Reviewer"}</span><a href="/directory">View site</a>
${signOutForm}</header>
<div class="console-body"><nav class="side" aria-label="Staff console">${ITEMS.filter(
  (i) => !i[3] || user.admin,
)
  .map(
    ([k, href, label]) =>
      `<a href="${href}"${k === active ? 'aria-current="page"' : ""}>${label}</a>`,
  )
  .join("")}</nav>
<main>${body}</main></div></html>`;
