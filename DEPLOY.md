# Deploying Whole Self with AI

This site is an [Astro](https://astro.build) project built with the
`@astrojs/vercel` adapter and hosted on Vercel. Deployment is **push-to-deploy**:
every push to `main` triggers a production build.

- **Repo:** https://github.com/RayanBVasse/Whole_Self
- **Live:** https://wsai.living-literature.org
- **Stack:** Astro 6 (`output: 'static'`) · `@astrojs/vercel` adapter · Node ≥ 22.12

---

## Push-to-deploy (normal flow)

```bash
npm run build        # optional: verify the build locally first
git add -A
git commit -m "…"
git push origin main # Vercel auto-builds and deploys to production
```

That's it. Vercel runs `npm install` then `npm run build`, picks up the
adapter's output from `.vercel/output`, and publishes to
`wsai.living-literature.org`. Pull requests / non-`main` branches get their own
preview URLs automatically.

---

## One-time Vercel project setup (already done — recorded for reference)

The project was connected via the Vercel dashboard, not the CLI.

1. **Import** — [vercel.com/new](https://vercel.com/new) → *Import Git Repository*
   → `RayanBVasse/Whole_Self` → **Import**. (Repo is private; grant the Vercel
   GitHub app access if it isn't listed.)
2. **Build settings** — Vercel auto-detects almost everything:

   | Setting | Value |
   |---|---|
   | Framework Preset | `Astro` (auto-detected) |
   | Root Directory | `./` (`package.json` is at the repo root) |
   | Build Command | `npm run build` (default) |
   | **Output Directory** | **leave blank** — the `@astrojs/vercel` adapter writes to `.vercel/output`; do *not* set `dist` |
   | Install Command | `npm install` (default) |
   | Node.js Version | `22.x` (matches `engines.node` ≥ 22.12) |
   | Environment Variables | none — the landing page is fully static |

3. **Domain** — Project → **Settings → Domains → Add** → `wsai.living-literature.org`.
   The apex `living-literature.org` is already managed on Vercel (it also serves
   `gna.living-literature.org`), so the subdomain is assigned instantly. If a DNS
   record is ever requested, it's a `CNAME` for `wsai` → `cname.vercel-dns.com`.

---

## Environment variables (future)

The marketing page needs none. When the intake engine / Supabase auth lands
(see the D-e project plan, Phases 2–6), copy `.env.example` to `.env.local` for
local dev, and set the same keys in **Vercel → Settings → Environment Variables**:

| Variable | Scope | Notes |
|---|---|---|
| `PUBLIC_SUPABASE_URL` | client + server | safe to expose |
| `PUBLIC_SUPABASE_ANON_KEY` | client + server | safe to expose; RLS enforces access |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | bypasses RLS — never expose, never commit |

Routes that need server execution opt out of static prerendering individually
with `export const prerender = false;`.

---

## Verifying a deploy

```bash
curl -sS -I https://wsai.living-literature.org            # expect 200, Server: Vercel
curl -sS -o /dev/null -w "%{http_code}\n" http://wsai.living-literature.org   # expect 308 → https
```

Security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`,
`Permissions-Policy`) and asset cache rules are defined in
[`vercel.json`](./vercel.json).

---

## Local development

```bash
npm install
npm run dev        # dev server (note: Astro's HMR can skip page-scoped styles;
                   #   hard-reload, or run `npm run build && npm run preview`)
npm run build      # production build
npm run preview    # serve the production build locally
```

> **Note:** the Astro dev server occasionally fails to inject page-scoped
> `<style>` blocks after hot updates. If styles look wrong in `npm run dev`,
> verify against `npm run build` / `npm run preview` — that output is what ships.
