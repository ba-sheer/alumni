import { avatar, options } from "../../ui/components.ts";
import { esc } from "../../ui/html.ts";
import { glyphForUrl, hostOf, icon } from "../../ui/icons.ts";
import { page } from "../../ui/layout.ts";
import type { NavUser } from "../../ui/layout.ts";
import { pager } from "../../ui/pager.ts";
import type { Sort } from "../members/api.ts";
const urls = (s: string | null): string[] =>
  (s ?? "").split("\n").filter(Boolean);
type Row = {
  id: string;
  name: string;
  avatar: string | null;
  gradYear: number | null;
  currently: string | null;
  location: string | null;
  socials: string | null;
  email: string | null;
};
const facts = (m: Row) =>
  (
    [
      ["Batch", m.gradYear],
      ["Currently", m.currently],
      ["Location", m.location],
    ] as const
  )
    .filter(([, v]) => v)
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`)
    .join("");
const grid = (list: Row[], filtered: boolean): string =>
  list
    .map((m) => {
      const li = urls(m.socials).find((u) => hostOf(u) === "linkedin.com");
      return `<li class="alum">${avatar(m, "big")}<h2 class="name">${esc(m.name)}</h2><dl class="facts-list">${facts(m)}</dl>
<div class="actions">${m.email ? `<a class="btn ghost small" href="mailto:${esc(m.email)}">Email</a>` : ""}${li ? `<a class="btn ghost small" href="${esc(li)}" target="_blank" rel="noopener">LinkedIn</a>` : ""}</div>
<button type="button" class="open" data-id="${esc(m.id)}">View full profile</button></li>`;
    })
    .join("") ||
  `<li class="empty"><span>${filtered ? "No alumni match these filters." : "No alumni listed yet. Approved applicants appear here."}</span>${filtered ? '<a href="/directory">Reset filters</a>' : ""}</li>`;
type CardData = {
  name: string;
  avatar: string | null;
  initials: string;
  subtitle: string;
  currently: string | null;
  bio: string | null;
  skills: string[];
  links: { href: string; label: string; glyph: string }[];
};
type Alum = {
  name: string;
  avatar: string | null;
  bio: string | null;
  github: string | null;
  socials: string | null;
  slackId: string | null;
  showSlack: boolean;
  gradYear: number | null;
  location: string | null;
  currently: string | null;
  skills: string[];
  email: string | null;
};
export const cardData = (m: Alum): CardData => {
  const links: CardData["links"] = [];
  if (m.email)
    links.push({ href: `mailto:${m.email}`, label: "Email", glyph: "email" });
  if (m.slackId && m.showSlack)
    links.push({
      href: `https://hackclub.slack.com/team/${encodeURIComponent(m.slackId)}`,
      label: "Slack",
      glyph: "slack",
    });
  if (m.github)
    links.push({ href: m.github, label: "GitHub", glyph: "github" });
  for (const u of urls(m.socials))
    links.push({ href: u, label: hostOf(u), glyph: glyphForUrl(u) });
  return {
    name: m.name,
    avatar: m.avatar,
    initials: m.name
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0] ?? "")
      .join("")
      .toUpperCase(),
    subtitle: [m.gradYear && `Class of ${m.gradYear}`, m.location]
      .filter(Boolean)
      .join(", "),
    currently: m.currently,
    bio: m.bio,
    skills: m.skills,
    links,
  };
};
export const home = (
  user: unknown,
): string => `<section class="hero"><img class="sticker" src="/img/sticker.webp" alt="Hack Club boba sticker" width="240">
<h1>Everyone who built something here, still building.</h1>
<p>The Hack Club alumni directory. Sign in with Hack Club, link your projects, and get listed once a reviewer reads your work.</p>
<div class="actions">${user ? '<a class="btn solid" href="/apply">Apply</a>' : '<a class="btn solid" href="/auth/login">Sign in with Hack Club to apply</a>'}<a class="btn ghost" href="/directory">Browse alumni</a></div></section>`;
const SORT_LABELS: Record<Sort, string> = {
  name: "Name",
  year_desc: "Newest class",
  year_asc: "Oldest class",
};
type DirectoryView = {
  f: { q: string; loc: string; skill: string; year: number | null; sort: Sort };
  rows: Row[];
  total: number;
  page: number;
  pages: number;
  per: number;
  years: number[];
  skills: string[];
  filtered: boolean;
  href: (n: number) => string;
};
export const directoryPage = (d: DirectoryView, user: NavUser): string => {
  const from = d.total ? (d.page - 1) * d.per + 1 : 0,
    to = Math.min(d.total, d.page * d.per);
  return page(
    "Directory",
    `<section><h1>Alumni network</h1>
  <form class="filters toolbar field-buttons" method="get"><label>Name<input type="search" name="q" value="${esc(d.f.q)}" placeholder="Search by name"></label>
  <label>Batch<select name="year">${options(d.years, d.f.year, "All years")}</select></label><label>Skill<select name="skill">${options(d.skills, d.f.skill, "All skills")}</select></label>
  <label>Location<input name="loc" value="${esc(d.f.loc)}" placeholder="City or country"></label>
  <label>Sort<select name="sort">${Object.entries(SORT_LABELS)
    .map(
      ([k, v]) =>
        `<option value="${k}" ${k === d.f.sort ? "selected" : ""}>${v}</option>`,
    )
    .join("")}</select></label>
  <div class="actions"><button class="btn solid small">${icon("search")}Search</button><a class="btn ghost small" href="/directory">Reset</a></div></form>
  <p class="filter-meta" aria-live="polite">Showing ${from}&ndash;${to} of ${d.total} alumni</p>
  <ul class="alumni-grid">${grid(d.rows, d.filtered)}</ul>${pager(d.page, d.pages, d.href)}
  <dialog id="card" aria-label="Alumni profile"><div class="body" aria-live="polite"></div>
  <div class="dnav"><button class="btn ghost" data-step="-1">${icon("back")}Previous</button><button class="btn ghost" data-step="1">Next${icon("forward")}</button>
  <button class="btn ghost" data-close>${icon("view-close-small")}Close</button></div></dialog></section>`,
    user,
  );
};
