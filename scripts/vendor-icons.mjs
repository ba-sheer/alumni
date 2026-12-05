import { mkdirSync, writeFileSync } from 'node:fs';
const GLYPHS = ['slack', 'github', 'link', 'email', 'search', 'back', 'forward', 'view-close-small', 'twitterx', 'linkedin', 'instagram',
  'youtube', 'bluesky', 'tiktok', 'twitch', 'medium', 'discord', 'facebook', 'gitlab', 'bitbucket'];
mkdirSync('public/icons', { recursive: true });
let ok = 0;
for (const g of GLYPHS) {
  try {
    const r = await fetch(`https://icons.hackclub.com/api/icons/0xfff5e6/${g}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    writeFileSync(`public/icons/${g}.svg`, await r.text()); ok++;
  } catch (e) { console.warn(`icon ${g} skipped: ${e.message}`); }
}
console.log(`icons: ${ok}/${GLYPHS.length} downloaded`);
if (ok !== GLYPHS.length) process.exit(1); // fail the build rather than ship broken icons
