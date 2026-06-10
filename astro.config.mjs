// @ts-check
import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';

// https://astro.build/config
export default defineConfig({
  site: 'https://wsai.living-literature.org',
  output: 'static',
  trailingSlash: 'ignore',
  build: {
    assets: '_astro',
  },
  // Vercel adapter — required for any future server-rendered routes.
  // The marketing site stays fully static (output: 'static' above).
  // Routes that need server execution will opt out of pre-rendering
  // individually via `export const prerender = false`.
  adapter: vercel({
    webAnalytics: { enabled: false },
  }),
});
