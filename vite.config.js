import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative paths so the same build works at a site's root, under a
// sub-path (GitHub Pages) and in the container image.
export default defineConfig({
    base: './',
    plugins: [react()],
    build: {
        target: 'es2022',
        sourcemap: false,
        chunkSizeWarningLimit: 800,
    },
});
