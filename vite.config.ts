import { defineConfig } from 'vite';
// Vite bundles the vanilla TS + CSS. Express serves the output and injects hashed asset tags from the manifest.
export default defineConfig({
  publicDir: 'public',
  server: { port: 5173, strictPort: true, origin: 'http://localhost:5173' },
  build: { outDir: 'dist/client', emptyOutDir: true, manifest: true, rollupOptions: { input: 'web/main.ts' } },
});
