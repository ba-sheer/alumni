import { readFileSync } from "node:fs";
import { z } from "zod";
import { config } from "../config/env.ts";
const ENTRY = "web/main.ts";

const Manifest = z.record(
  z.object({ file: z.string(), css: z.array(z.string()).optional() }),
);

const build = (): string => {
  if (!config.isProd)
    return `<script type="module" src="${config.viteDevUrl}/@vite/client"></script><script type="module" src="${config.viteDevUrl}/${ENTRY}"></script>`;
  const entry = Manifest.parse(
    JSON.parse(readFileSync("dist/client/.vite/manifest.json", "utf8")),
  )[ENTRY];
  if (!entry) throw new Error(`Vite manifest has no entry for ${ENTRY}`);
  return `${(entry.css ?? []).map((c) => `<link rel="stylesheet" href="/${c}">`).join("")}<script type="module" src="/${entry.file}"></script>`;
};

export const assetTags: string = build();
