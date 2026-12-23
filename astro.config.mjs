import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';

// https://astro.build/config
export default defineConfig({
  // Landing estática; solo las rutas API se ejecutan on-demand en Vercel
  output: 'static',
  adapter: vercel(),
});