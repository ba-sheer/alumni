
import { spawn } from 'node:child_process';
const run = args => spawn(process.execPath, args, { stdio: 'inherit' });
const procs = [run(['--env-file-if-exists=.env', '--watch', 'src/server.ts']), run(['node_modules/vite/bin/vite.js'])];
let stopping = false, code = 0, alive = procs.length;
const stop = () => { stopping = true; for (const p of procs) p.kill(); };
for (const p of procs) p.on('exit', c => { if (!stopping && c) code = c; stop(); if (--alive === 0) process.exit(code); });
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
console.log('App: http://localhost:3000   (Vite assets/HMR: http://localhost:5173)');
