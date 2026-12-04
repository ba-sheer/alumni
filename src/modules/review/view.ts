import {
  fieldError,
  invalid,
  options,
  profileFields,
} from "../../ui/components.ts";
import type { FieldKey } from "../../ui/components.ts";
import { consolePage } from "../../ui/console.ts";
import { esc } from "../../ui/html.ts";
import { pager } from "../../ui/pager.ts";
export const STATUSES = ["pending", "approved", "rejected", "all"] as const;
export const QUEUE_SORTS = ["new", "old", "score", "repos"] as const;
export const MEMBER_STATUSES = ["alumni", "visitor", "all"] as const;
type Viewer = { admin: boolean };
type Paging = {
  total: number;
  page: number;
  pages: number;
  href: (n: number) => string;
};
const when = (t: Date): string =>
  esc(t.toISOString().slice(0, 16).replace("T", " "));
const days = (d: number | null): string =>
  d === null
    ? "not available yet"
    : d < 1
      ? `${Math.max(1, Math.round(d * 24))} hours`
      : `${d.toFixed(1)} days`;
const plural = (n: number, word: string): string =>
  `${n} ${word}${n === 1 ? "" : "s"}`;

export const queuePage = (
  d: Paging & {
    user: Viewer;
    status: string;
    sort: string;
    q: string;
    summary: { pending: number; approved30: number; median: number | null };
    rows: {
      id: number;
      status: string;
      score: number | null;
      name: string;
      email: string | null;
      repos: number;
    }[];
  },
): string =>
  consolePage(
    "Applications",
    `<section><h1>Applications</h1>
  <p class="facts">${d.summary.pending} pending. ${d.summary.approved30} approved in the last 30 days. Median time to a decision: ${days(d.summary.median)}.</p>
  <form class="filters toolbar" method="get"><label>Status<select name="status">${options(STATUSES, d.status)}</select></label>
  <label>Sort by<select name="sort">${options(QUEUE_SORTS, d.sort)}</select></label>
  <label>Applicant<input type="search" name="q" value="${esc(d.q)}" placeholder="Search by name"></label>
  <div class="actions"><button class="btn solid small">Filter</button><a class="btn ghost small" href="/admin">Reset</a></div></form>
  <p class="filter-meta">${plural(d.total, "application")}</p>
  <form method="post" action="/admin/bulk"><table class="ledger"><thead><tr><th><span class="sr">Select</span></th><th>Applicant</th><th>Repositories</th><th>Score</th><th>Status</th></tr></thead><tbody>
  ${
    d.rows
      .map(
        (
          r,
        ) => `<tr><td data-label="Select"><input type="checkbox" name="ids" value="${r.id}" aria-label="Select ${esc(r.name)}"></td>
  <td><a href="/admin/${r.id}">${esc(r.name)}</a><span class="sub">${esc(r.email)}</span></td><td data-label="Repositories">${r.repos}</td><td data-label="Score">${r.score ?? "none"}</td>
  <td data-label="Status" class="state ${r.status}">${r.status}</td></tr>`,
      )
      .join("") || '<tr><td colspan="5">No applications match.</td></tr>'
  }</tbody></table>
  <div class="actions"><button class="btn solid" name="verdict" value="approved">Approve selected</button><button class="btn ghost" name="verdict" value="rejected">Reject selected</button></div></form>
  ${pager(d.page, d.pages, d.href)}</section>`,
    d.user,
    "queue",
  );

export const membersPage = (
  d: Paging & {
    user: Viewer;
    status: string;
    q: string;
    rows: {
      id: string;
      name: string;
      email: string | null;
      status: string;
      gradYear: number | null;
    }[];
  },
): string =>
  consolePage(
    "Members",
    `<section><h1>Members</h1>
  <form class="filters toolbar" method="get"><label>Show<select name="status">${options(MEMBER_STATUSES, d.status)}</select></label>
  <label>Name<input type="search" name="q" value="${esc(d.q)}" placeholder="Search by name"></label>
  <div class="actions"><button class="btn solid small">Filter</button><a class="btn ghost small" href="/admin/members">Reset</a></div></form>
  <p class="filter-meta">${plural(d.total, "member")}</p>
  <table class="ledger"><thead><tr><th>Member</th><th>Batch</th><th>Status</th><th><span class="sr">Actions</span></th></tr></thead><tbody>
  ${
    d.rows
      .map(
        (
          r,
        ) => `<tr><td><strong>${esc(r.name)}</strong><span class="sub">${esc(r.email)}</span></td><td data-label="Batch">${r.gradYear ?? "none"}</td><td data-label="Status">${r.status}</td>
  <td>${r.status === "alumni" ? `<form method="post" action="/admin/members/${encodeURIComponent(r.id)}/remove"><button class="btn ghost small">Remove from directory</button></form>` : ""}</td></tr>`,
      )
      .join("") || '<tr><td colspan="4">No members match.</td></tr>'
  }</tbody></table>
  ${pager(d.page, d.pages, d.href)}</section>`,
    d.user,
    "members",
  );

export const addPage = (
  user: Viewer,
  v: {
    name: string;
    bio: string;
    grad_year: string;
    currently: string;
    location: string;
    skills: string;
    github: string;
    socials: string;
  },
  o: { errors?: readonly FieldKey[]; notice?: string } = {},
): string => {
  const errors = o.errors ?? [];
  return consolePage(
    "Add alumnus",
    `<section class="narrow"><h1>Add alumnus</h1>${o.notice ?? ""}
  <p class="facts">Adds a person straight to the directory, listed like any approved alumnus. Only the name is required.</p>
  <form method="post" action="/admin/add" class="stack"><label>Name<input name="name" value="${esc(v.name)}" maxlength="100" required${invalid(errors, "name")}>${fieldError(errors, "name")}</label>
  ${profileFields(v, errors)}
  <div class="actions"><button class="btn solid">Add to directory</button></div></form></section>`,
    user,
    "add",
  );
};

export const auditPage = (
  user: Viewer,
  rows: {
    at: Date;
    action: string;
    score: number | null;
    actor: string | null;
    target: string | null;
  }[],
): string =>
  consolePage(
    "Audit log",
    `<section><h1>Audit log</h1><p class="facts">The latest 100 staff actions.</p>
  <table class="ledger"><thead><tr><th>When</th><th>Staff</th><th>Action</th><th>Member</th></tr></thead><tbody>
  ${rows.map((r) => `<tr><td data-label="When">${when(r.at)}</td><td data-label="Staff">${esc(r.actor ?? "unknown")}</td><td data-label="Action">${r.action}${r.score !== null ? `, score ${r.score}` : ""}</td><td data-label="Member">${esc(r.target ?? "unknown")}</td></tr>`).join("") || '<tr><td colspan="4">No actions yet.</td></tr>'}</tbody></table></section>`,
    user,
    "audit",
  );

export const applicationPage = (d: {
  user: Viewer;
  app: {
    id: number;
    status: string;
    score: number | null;
    note: string | null;
    name: string;
  };
  repos: string[];
  answers: { name: string; value?: unknown }[];
  history: {
    at: Date;
    action: string;
    score: number | null;
    note: string | null;
    actor: string | null;
  }[];
}): string => {
  const { app } = d;
  return consolePage(
    app.name,
    `<section class="split"><div><h1>${esc(app.name)}</h1>
  <h2>Project contributions</h2><ul class="repos">${d.repos.map((u) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(u.replace(/^https?:\/\//, ""))}</a></li>`).join("") || "<li>No repository links found in this application.</li>"}</ul>
  <h2>Answers</h2><dl>${d.answers.map((x) => `<dt>${esc(x.name)}</dt><dd>${esc(typeof x.value === "object" ? JSON.stringify(x.value) : x.value)}</dd>`).join("")}</dl>
  <h2>History</h2><ol class="history">${d.history.map((h) => `<li>${when(h.at)} ${h.action} by ${esc(h.actor ?? "unknown")}${h.score !== null ? `, score ${h.score}` : ""}${h.note ? `. ${esc(h.note)}` : ""}</li>`).join("") || "<li>No decisions yet.</li>"}</ol></div>
  <div>${
    app.status === "pending"
      ? `<form method="post" action="/admin/${app.id}" class="decide stack"><h2>Decision</h2>
  <label>Contribution score, 0 to 5<input type="number" name="score" min="0" max="5" value="${app.score ?? ""}"></label>
  <label>Note to applicant<textarea name="note" rows="5">${esc(app.note)}</textarea></label>
  <div class="actions"><button class="btn solid" name="verdict" value="approved">Approve</button><button class="btn ghost" name="verdict" value="rejected">Reject</button></div></form>`
      : `<p class="state ${app.status}">This application is ${app.status}. Reopen it to change the decision.</p><form method="post" action="/admin/${app.id}/reopen"><button class="btn ghost">Reopen for review</button></form>`
  }</div></section>`,
    d.user,
    "queue",
  );
};
