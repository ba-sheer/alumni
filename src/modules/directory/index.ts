import { Router } from "express";
import { z } from "zod";
import { limits } from "../../config/limits.ts";
import { HttpError } from "../../lib/errors.ts";
import { paginate } from "../../lib/paginate.ts";
import { pageParam, searchParam } from "../../lib/schemas.ts";
import { page } from "../../ui/layout.ts";
import * as members from "../members/api.ts";
import { cardData, directoryPage, home } from "./views.ts";
export const router = Router();
const Query = z.object({
  q: searchParam,
  loc: searchParam,
  skill: z.string().max(24).catch(""),
  year: z.coerce.number().int().min(1990).max(2100).nullable().catch(null),
  sort: z.enum(members.SORTS).catch("name"),
  page: pageParam,
});
// Facet lists change rarely: one cached query pair per interval instead of one per request.
let cached:
  | { at: number; value: Promise<{ years: number[]; skills: string[] }> }
  | undefined;
const facets = () => {
  if (!cached || Date.now() - cached.at > limits.facetsTtlMs) {
    const value = Promise.all([members.listYears(), members.topSkills()]).then(
      ([years, skills]) => ({ years, skills }),
    );
    value.catch(() => {
      cached = undefined;
    });
    cached = { at: Date.now(), value };
  }
  return cached.value;
};
router.get(
  "/",
  (req, res) => void res.send(page("Home", home(req.user), req.user, "home")),
);
router.get("/directory", async (req, res) => {
  const f = Query.parse(req.query),
    per = limits.pageSize;
  const total = await members.countAlumni(f);
  const { page: pg, pages } = paginate(total, f.page, per);
  const [rows, { years, skills }] = await Promise.all([
    members.listAlumni({ ...f, page: pg, per }),
    facets(),
  ]);
  const keep = Object.fromEntries(
    Object.entries({
      q: f.q,
      loc: f.loc,
      skill: f.skill,
      year: f.year ? String(f.year) : "",
      sort: f.sort === "name" ? "" : f.sort,
    }).filter(([, v]) => v),
  );
  res.send(
    directoryPage(
      {
        f,
        rows,
        total,
        page: pg,
        pages,
        per,
        years,
        skills,
        filtered: Object.keys(keep).length > 0,
        href: (n) =>
          `/directory?${new URLSearchParams({ ...keep, page: String(n) })}`,
      },
      req.user,
    ),
  );
});
router.get("/directory/:id/card.json", async (req, res) => {
  const m = await members.getAlumni(
    z.string().min(1).max(200).parse(req.params.id),
  );
  if (!m) throw new HttpError(404, "Profile not found.");
  res.json(cardData(m));
});
