import { defineConfig } from 'vite';

// Relative base so GitHub Pages, branch previews and the local build
// all resolve ./assets without a server rewrite.
export default defineConfig({
  base: './',
  build: {
    outDir: '../void-foundry',
    emptyOutDir: true,
    assetsDir: 'assets',
    sourcemap: false,
    target: 'es2022',
  },
});
