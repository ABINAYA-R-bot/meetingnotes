import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    exclude: ['pdfjs-dist'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/framer-motion/')) return 'motion';
          if (id.includes('node_modules/@dnd-kit/')) return 'drag-drop';
          if (id.includes('node_modules/lucide-react/')) return 'icons';
          if (id.includes('node_modules/recharts/')) return 'charts';
        },
      },
    },
  },
});
