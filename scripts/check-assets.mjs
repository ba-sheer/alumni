import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
const files = dir => readdirSync(dir).flatMap(f => { const p = `${dir}/${f}`; return statSync(p).isDirectory() ? files(p) : [p]; });
const refs = new Set(files('src').concat(files('web')).flatMap(f => [...readFileSync(f, 'utf8').matchAll(/\/img\/[\w.-]+/g)].map(m => m[0])));
const missingImg = [...refs].filter(r => !existsSync(`public${r}`));
if (missingImg.length) { console.error(`missing files in public/: ${missingImg.join(', ')}`); process.exit(1); }
const miss = ['Zarathustra.woff2', 'PhantomSans-Regular.woff2', 'PhantomSans-Bold.woff2'].filter(f => !existsSync(`public/fonts/${f}`));
console.log(`images ok (${refs.size} referenced)`);
console.log(miss.length ? `WARNING: missing in public/fonts: ${miss.join(', ')}. Pages fall back to Georgia and system sans.` : 'fonts ok');
