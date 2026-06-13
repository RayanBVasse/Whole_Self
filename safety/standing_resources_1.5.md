# Standing resources (Deliverable 1.5) — DRAFT

A persistent help affordance on **every route**, **fixed** on the chat surface,
plus a plain **limitations statement**. This sits *outside* and *independent of*
the crisis gate: the gate is reactive (it screens what the user writes); the
standing resources are unconditional (always there, whether or not anyone has
disclosed anything). The cross-cultural caveat (spec §11) makes this non-optional —
the gate is least reliable for culturally-varied idioms of distress, so a help
route that never depends on detection must always be visible.

> **DRAFT.** This copy and the linked signposting are pending clinical and legal
> review before public launch (Track B HARD gate). Do not treat as final. The
> region list and helplines live in `safety/signposting_resources.json` and the
> `/support` page; this file governs the always-on framing.

## The limitations statement (canonical)

> **Whole Self with AI is a reflective self-awareness tool grounded in published
> psychology. It is not therapy, diagnosis, medical advice, or a crisis service,
> and Selene is not a clinician or a substitute for one. If you are struggling or
> in crisis, please reach a real person.**

Condensed form, for the slim standing bar (one line):

> Whole Self is a reflective tool — not therapy, diagnosis, or crisis care.

Call to action everywhere: **Find support →** linking to `/support` (the
jurisdiction-aware signposting page, Deliverable 1.1 §9, built in M4).

## Placement

- **Standing bar** (`src/components/StandingHelp.astro`) — a slim bar **fixed**
  to the bottom of the viewport, included in **both** layouts (`BaseLayout` and
  `RoomLayout`), so it is present and visible on *every* route, and genuinely
  fixed on the immersive chat surface where a page footer would never show. It
  carries the condensed limitations line + the Find-support link.
- **Footer** (`src/components/Footer.astro`) — a "Support" column carries the
  fuller limitations statement + Find support, persistent on every marketing /
  member page.
- **`/support`** — the detailed signposting (regional helplines, emergency
  reminder, variant-aware intro). The bar and footer both point here.
- **Room sidebar** — keeps its own "Support" block (added in M4).

## What it is independent of

- It does **not** depend on the LLM flag (`WSAI_LLM_ENABLED`): it is present in
  the scripted journey and before any model is enabled.
- It does **not** depend on the crisis gate firing.
- It is **not dismissible** — "always visible" is the requirement.
