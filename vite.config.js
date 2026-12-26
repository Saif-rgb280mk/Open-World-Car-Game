import { defineConfig } from 'vite';
export default defineConfig({ base: './', build: { target: 'es2020', chunkSizeWarningLimit: 4000, assetsInlineLimit: 200000, rolldownOptions: { output: { entryFileNames: 'assets/game.js', assetFileNames: 'assets/game[extname]' } } }, server: { port: 5199 } });
