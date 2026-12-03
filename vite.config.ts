import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/gobernanza-rubik-presentacion/' : '/',
  plugins: [react()],
  server: {
    port: 5174,
    open: false,
  },
});
