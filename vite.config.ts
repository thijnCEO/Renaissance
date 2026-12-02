import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Tauri expects a fixed dev port and leaves the terminal output alone.
export default defineConfig({
  plugins: [react()],
  // one copy of React / three / fiber for every package (postprocessing, drei …)
  resolve: { dedupe: ['react', 'react-dom', 'three', '@react-three/fiber'] },
  // WASM engines (geometry kernel, physics) load their own .wasm files: don't pre-bundle them
  optimizeDeps: { include: ['@react-three/postprocessing', 'postprocessing'], exclude: ['manifold-3d', 'jolt-physics'] },
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  worker: { format: 'es' },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  build: { target: 'safari16', chunkSizeWarningLimit: 2000 },
  // physics tests do seconds of real work; on a busy machine the default 5 s limit fails right answers
  test: { testTimeout: 60_000, include: ['src/**/*.test.ts'], setupFiles: ['src/test-setup.ts'] },
});
