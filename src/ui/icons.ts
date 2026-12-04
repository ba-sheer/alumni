export const icon = (glyph: string, size = 20): string =>
  `<img class="ico" src="/icons/${glyph}.svg" width="${size}" height="${size}" alt="" aria-hidden="true">`;
const BY_HOST: Record<string, string> = {
  "x.com": "twitterx",
  "twitter.com": "twitterx",
  "linkedin.com": "linkedin",
  "instagram.com": "instagram",
  "youtube.com": "youtube",
  "youtu.be": "youtube",
  "bsky.app": "bluesky",
  "tiktok.com": "tiktok",
  "twitch.tv": "twitch",
  "medium.com": "medium",
  "discord.gg": "discord",
  "discord.com": "discord",
  "facebook.com": "facebook",
  "gitlab.com": "gitlab",
  "bitbucket.org": "bitbucket",
};
export const hostOf = (u: string): string => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};
export const glyphForUrl = (u: string): string => {
  const h = hostOf(u);
  return BY_HOST[h] ?? BY_HOST[h.split(".").slice(-2).join(".")] ?? "link";
};
