import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';

// base './' → funktioniert unter https://<user>.github.io/<repo>/ ohne Anpassung
export default defineConfig({
  base: './',
  plugins: [preact()],
  test: { environment: 'node', setupFiles: ['src/test-setup.ts'] },
});
