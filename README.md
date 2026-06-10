# Whole Self with AI

A collection of AI-driven, scientifically-grounded methods for self-awareness.
A platform of [Living Literature](https://www.living-literature.org/).

- **Live:** https://wsai.living-literature.org (Vercel subdomain: `wsai`)
- **Stack:** Astro 6 (static) · `@astrojs/vercel` adapter · Supabase-ready · Node ≥ 22.12

This mirrors the [Global Narrative Atlas](https://gna.living-literature.org) platform
stack so the Living Literature sites stay consistent.

## Develop

```bash
npm install
npm run dev        # local dev server
npm run build      # production build → dist/
npm run preview    # preview the production build
```

Copy `.env.example` to `.env.local` and fill in Supabase values when auth/data
features are added. For Vercel, set the same variables in
**Project → Settings → Environment Variables**.

## Status

Scaffold in place; the homepage is a placeholder pending the WSAI overview.
Information architecture (nav, footer, pages) will be built from that overview.
