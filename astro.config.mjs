import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  // Salida estática pura (sin adapter ni SSR)
  output: 'static',
});