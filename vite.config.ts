import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Static "demo" builds (GitHub Pages) use relative paths and never call /api.
export default defineConfig(({ mode }) => ({
  base: mode === 'demo' ? './' : '/',
  plugins: [react()],
  define: { __DEMO_ONLY__: JSON.stringify(mode === 'demo') },
  build: {
    chunkSizeWarningLimit: 1600,
  },
}));
