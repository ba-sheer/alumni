import { readdirSync, readFileSync } from 'node:fs';
let bad = 0;
for (const mod of readdirSync('src/modules'))
  for (const file of readdirSync(`src/modules/${mod}`)) {
    const src = readFileSync(`src/modules/${mod}/${file}`, 'utf8');
    for (const [, spec] of src.matchAll(/from '(\.\.\/[^']+)'/g)) {
      const m = spec.match(/^\.\.\/([\w-]+)\/(.+)$/);
      if (m && m[1] !== mod && m[2] !== 'api.ts') { console.error(`${mod}/${file} reaches into ${spec}; only api.ts is public`); bad = 1; }
    }
  }
console.log(bad ? 'boundary check failed' : 'boundaries ok');
process.exit(bad);
