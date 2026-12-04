// Same Vite config in every app (only the port differs). Do not add per-app CSS frameworks.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5105, host: true, strictPort: true },
  preview: { port: 5105, strictPort: true },
  envDir: '../..',
});
