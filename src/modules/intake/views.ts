import { esc } from "../../ui/html.ts";
import { page } from "../../ui/layout.ts";
import type { NavUser } from "../../ui/layout.ts";

export const applyPage = (
  user: NavUser,
  app: { status: string; note: string | null } | undefined,
  formUrl: string,
): string =>
  page(
    "Apply",
    `<section class="narrow"><h1>Apply for alumni status</h1>
        <p>Link the projects you built or contributed to.Reviewers read the repositories,not resume.</p>
        ${app ? `<p class="state ${esc(app.status)}">Application ${esc(app.status)}.</p>${app.note ? `<p>${esc(app.note)}</p>` : ""}` : ""}
        ${app?.status === "approved" ? "" : `<div class="action"><a class="btn solid" href="${esc(formUrl)}" target="_blank" rel="noopener">Open application form</a></div>`}<section>`,
    user,
  );
