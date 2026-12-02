import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Tauri expects a fixed dev port and leaves the terminal output alone.
export default defineConfig({
  plugins: [react()],
  // one copy of React / three / fiber for every package (postprocessing, drei …)
  resolve: { dedupe: ['react', 'react-dom', 'three', '@react-three/fiber'] },
  // Rapier's WASM bindings must not be pre-bundled (duplicate class instances → "expected instance of …")
  optimizeDeps: { include: ['@react-three/postprocessing', 'postprocessing'], exclude: ['@dimforge/rapier3d-compat', 'manifold-3d'] },
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  build: { target: 'safari16', chunkSizeWarningLimit: 2000 },
  test: { include: ['src/**/*.test.ts'], setupFiles: ['src/test-setup.ts'] },
});
