import { z } from "zod";
import { limits } from "../config/limits.ts";

export const pageParam = z.coerce
  .number()
  .int()
  .min(1)
  .max(limits.maxPage)
  .catch(1);
export const searchParam = z.string().max(80).catch("");
export const ProfileFields = z.object({
  bio: z.string().max(2000).default(""),
  grad_year: z.string().max(8).default(""),
  currently: z.string().max(300).default(""),
  location: z.string().max(300).default(""),
  skills: z.string().max(500).default(""),
  github: z.string().max(300).default(""),
  socials: z.string().max(3000).default(""),
});
