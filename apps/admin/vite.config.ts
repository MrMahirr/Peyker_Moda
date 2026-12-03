import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 3501,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/react-router/') ||
            id.includes('/node_modules/react-router-dom/') ||
            id.includes('/node_modules/scheduler/')
          ) {
            return 'react';
          }
          if (
            id.includes('/node_modules/recharts/') ||
            id.includes('/node_modules/d3-') ||
            id.includes('/node_modules/victory-vendor/')
          ) {
            return 'charts';
          }
          if (id.includes('/node_modules/jsbarcode/')) {
            return 'barcode';
          }
          if (id.includes('/node_modules/sweetalert2/')) {
            return 'swal';
          }
          if (id.includes('/node_modules/@tanstack/')) {
            return 'table';
          }
          if (
            id.includes('/node_modules/react-hook-form/') ||
            id.includes('/node_modules/zod/') ||
            id.includes('/node_modules/@hookform/')
          ) {
            return 'forms';
          }
          return undefined;
        },
      },
    },
  },
})
