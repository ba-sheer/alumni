import { assetTags } from "./assets.ts";
import { esc } from "./html.ts";
import { footer } from "./footer.ts";

export type NavUser = { staff: boolean } | null;

const FONTS = ["Zarathustra", "PhantomSans-Regular", "PhantomSans-Bold"];

export const head = (
  title: string,
  cls = "",
): string => `<!doctype html><html lang="en"><head><meta charset = "utf-8">
<meta name="viewport" content="width=device-width,intial-scale=1,viewport-fit=cover">
<title> ${esc(title)}- Hack Club Alumni</title>
${FONTS.map((f) => `<link rel="preload" href="/fonts/${f}.woff2" as="font" type="font/woff2" crossorigin>`).join("\n")}
${assetTags}</head><body class="${cls}">
`;
export const signOutForm =
  '<form class="inline" method="post" action="/auth/logout"><button class="navbtn">Sign out</button></form>';

export const page = (
  title: string,
  body: string,
  user: NavUser,
  cls = "",
): string => {
  const current = `${title.toLowerCase()}`;
  const link = (href: string, label: string) =>
    `<a href ="${href}"${href === current ? 'aria-current="page"' : ""}>${label}</a>`;
  return `${head(title, cls)}<header class="bar"><a class="mark" href="/"><img src="/img/logo.svg" alt="hackclub" height="36"></a><nav aria-label="Main">
    ${link("/directory", "Directory")}${user ? `${link("/apply", "Apply")}${link("/profile", "Profile")}${user.staff ? '<a href="/admin">Staff console</a>' : ""}${signOutForm}` : '<a class="btn solid" href="/auth/login">Sign in with Hack Club</a>'}</nav></header>
    <main>${body}</main>${cls === "home" ? footer : ""}</body></html>`;
};
