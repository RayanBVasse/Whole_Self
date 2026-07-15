/**
 * Whole Self full report — v2 (synthesis, Big-Five/layers context, next tier).
 *
 * Architecture: the DETERMINISTIC layer does all selection (which quote per
 * lens, readings, tensions, adjacency lines, fixed copy) and owns every number,
 * quote, and disclaimer. Selene (claude-sonnet-4-6) ONLY phrases the connective
 * prose for seven data-driven blocks (five lens readings + cross-check +
 * synthesis) from a structured brief — she never sees a free hand with facts.
 * Her output is Wall-2 screened before it enters the page.
 *
 * Guardrails: descriptive never diagnostic; no ranking/percentiles; Big Five is
 * context only (never a user score); quote-or-cut (only brief quotes are used).
 *
 * Pairs with packetBuilder.ts (mini_reflection blocks) and the Marcel exemplar.
 */

import type { FindingsPacket, Quote } from './packetBuilder';
import {
  esc, pct, bandLabel, priReading, pfiReading, cciReading, btiReading, CSS,
} from './reportTemplate';
import { educationMap } from './educationMap';
import { check as refusalCheck } from '../safety/refusalFilter';
import { evaluate as crisisEvaluate } from '../safety/crisisGate';
import type { LlmClient } from '../sti/selene';

type LensKey = 'solitude' | 'inner_life' | 'persona' | 'belonging' | 'culture';
const LENS_ORDER: LensKey[] = ['solitude', 'inner_life', 'persona', 'belonging', 'culture'];
const LENS_MODULE: Record<LensKey, keyof FindingsPacket['mini_reflections']> = {
  solitude: 'sti', inner_life: 'pri', persona: 'pfi', belonging: 'bti', culture: 'cci',
};
const LENS_LABEL: Record<LensKey, string> = {
  solitude: 'Solitude — your relationship with being alone',
  inner_life: 'Inner Life — richness, curiosity, reflection, story',
  persona: 'Persona — the selves you present',
  belonging: 'Belonging — how you bond with groups',
  culture: 'Culture — the self across cultural frames',
};

// ── Authored, vetted copy ─────────────────────────────────────────────────────

const BIG_FIVE_ADJACENCY: Record<LensKey, string> = {
  solitude:
    'Looks like plain introversion at the trait layer, but the research reads it better as autonomy than introversion (Nguyen, Weinstein & Ryan, 2022) — a Layer-2 relationship the trait label misses.',
  inner_life:
    'Curiosity and psychological richness sit in the neighbourhood of Openness — but here we are reading how you use that openness (and, in narrative identity, Layer 3), not scoring the trait.',
  persona:
    'Self-monitoring shapes how your traits get expressed across rooms, not which traits you have — a Layer-2 lens on the surface, not a reading of the person underneath.',
  belonging:
    'Bonding style brushes against Agreeableness and Extraversion, but belonging is learned and relational (Layer 2) — how you have come to connect, not a fixed sociability score.',
  culture:
    'Cuts across the whole trait layer: living between cultural frames changes how any trait shows up depending on which frame is active — context the Big Five, measured once, cannot capture.',
};

const LENS_DOESNT_MEAN: Record<LensKey, string> = {
  solitude:
    "Not a loneliness score, and not “introversion” — at most a relationship with time alone that shifts with context and intention.",
  inner_life:
    'Lower narrative coherence is not a deficit — it is what a life reads like when it has been through a lot of moving and re-starting and is still being written.',
  persona:
    'Not fakeness, not fragmentation — the meaningful question is the felt-alignment gap, not the consistency.',
  belonging:
    'Not avoidance or aloofness — a style, not a verdict, and most people mix them.',
  culture:
    "Not a measure of how “authentically” you belong anywhere — a description of how the frames sit relative to each other.",
};

const WHAT_THIS_IS = `
<p>This is not a personality test, and it is not a typecaster. It does not sort you into a type, score you against other people, or hand you a paradigm to live inside. What it does is quieter and, we think, more useful: it <strong>describes your relationship to the major forces that shape who you are today</strong> — solitude, the selves you present, how you belong, culture, and your inner life — and sets those relationships side by side so you can see them in one place.</p>
<p>Read it as a <strong>cross-section of a moving person</strong>, taken this week. Not the whole of you, not a fixed reading. Where it says something about you, it is because you said it first. High and low describe <strong>different ways of being, not better or worse ones.</strong></p>`;

const LAYERS = `
<p>Psychology tends to describe a person in three layers (McAdams &amp; Pals, 2006). It helps to know which one you are reading here.</p>
<ul>
<li><strong>Layer 1 — traits.</strong> The broad, stable dispositions — the <strong>Big Five</strong> (openness, conscientiousness, extraversion, agreeableness, neuroticism). This is where the familiar “personality test” lives. <em>This reflection does not measure your Big Five</em> — we did not test your traits, and we will not guess them.</li>
<li><strong>Layer 2 — characteristic adaptations.</strong> How you <em>use</em> what you are: your goals, values, coping, and the ways you have learned to handle solitude, belonging, and cultural life. <strong>Most of this reflection lives here.</strong></li>
<li><strong>Layer 3 — narrative identity.</strong> The story you tell to make sense of it all. Your Inner-Life lens reaches into this layer.</li>
</ul>
<p>So when a reading below brushes up against the Big Five, we say <em>how it relates</em> — not to score you, but to show where the trait layer ends and the lived layer begins. A clean example: high solitude tolerance looks, at Layer 1, like plain “introversion.” But the research finds it is better explained by <strong>autonomy than by introversion</strong> (Nguyen, Weinstein &amp; Ryan, 2022) — a Layer-2 story the trait label misses. That gap, between the trait and the lived relationship, is the whole reason this report exists.</p>`;

const HOW_MADE = `
<p>Your readings were produced by <strong>fixed, transparent rules</strong>, not by an AI deciding what you are like — you could check the arithmetic. Selene did only two things: she <strong>asked</strong> the questions and drew out your words, and she <strong>phrased</strong> this report. She never judged, scored, or decided what is true about you. Two safety checks bracket everything she writes: one screens your text for crisis before anything else, and one makes sure nothing she says diagnoses, ranks, predicts, prescribes, or tells you who you are. Selene is a <em>lamp, not an audience</em>: she asks more than she tells, keeps no memory between sessions, and never flatters.</p>`;

const WHERE_NEXT = `
<p>This is <strong>one cross-section</strong>, taken this week. People are not fixed — the interesting thing about all of the above is how it <em>moves</em> over months and years. Two ways to go further:</p>
<ul>
<li><strong>A longer 1:1 with Selene.</strong> A single, deeper session that stays on one thread instead of surveying all five. Come back for it when you want to go down rather than across.</li>
<li><strong>Longitudinal analysis (in development).</strong> We are building an engine — the <strong>Stylistic Drift Detection Pipeline (SDDP)</strong> — that reads how a person’s language and patterns <em>drift over time</em>, to map developmental trajectories rather than a single snapshot. It is not ready yet; when it is, this report becomes the first point on a line instead of a dot.</li>
</ul>
<p>Neither is a diagnosis, and neither is required. They are just the doors that open once you have stood in front of this particular mirror.</p>`;

const LIMITATIONS = `
<p>These five lenses are <strong>exploratory reflective tools, not validated tests.</strong> They organise <em>your own answers</em>; the readings are <strong>about you — not a ranking against other people</strong> (there are no percentiles here, on purpose), and everything here is <strong>contextual, not diagnostic.</strong> This is one snapshot, in English, through a particular set of questions; a different week could read differently. The Big-Five mentions are <em>context only</em> — we did not measure your traits. Nothing here should be used to make a decision about you, by you or anyone else.</p>`;

const ECOSYSTEM = `
<p>Whole Self is a free, privacy-first reflective instrument. It does not sell your data, does not train AI on it, and shows no ads. It is deliberately <strong>single-use</strong> for now — one full reflection — so it never quietly accumulates a long record of your inner life. Afterward you can <strong>download and keep</strong> this report, then either <strong>delete all your Whole Self data</strong> or have it <strong>frozen until you ask to reset</strong>.</p>`;

const SYNTHESIS_CLOSE =
  'That is the description, not the story. The reflection only set your own patterns next to each other; what they add up to is yours to say.';

// ── Deterministic brief ───────────────────────────────────────────────────────

interface LensBrief {
  key: LensKey;
  label: string;
  kb_idea: string;
  reading: string;
  reflective_quote: string | null;
  meta_question: string | null;
  tension_question: string | null;
  doesnt_mean: string;
  big_five_adjacency: string;
}

export interface ReportBrief {
  lenses: LensBrief[];
  cross_check: { any: boolean; tension_questions: string[]; wall3_fired: boolean };
  synthesis: { shape: string[]; co_occurrence: string | null; anchor_quote: string | null };
}

function lensReading(key: LensKey, packet: FindingsPacket): string {
  const m = packet.modules;
  switch (key) {
    case 'solitude': return `${bandLabel(m.sti.band)} range — composite ${m.sti.composite}/50`;
    case 'inner_life': return priReading(m.pri);
    case 'persona': return pfiReading(m.pfi);
    case 'belonging': return btiReading(m.bti);
    case 'culture': return cciReading(m.cci);
  }
}

function lensIdea(key: LensKey): string {
  const pick = (id: string) => educationMap[id]?.general_pattern ?? '';
  switch (key) {
    case 'solitude': return pick('sti.solitude');
    case 'inner_life': return `${pick('pri.psychological_richness')} ${pick('pri.curiosity')} ${pick('pri.self_reflection_insight')}`.trim();
    case 'persona': return `${pick('pfi.self_monitoring')} ${pick('pfi.presentation_effort')}`.trim();
    case 'belonging': return `${pick('bti.category')} ${pick('bti.relational')} ${pick('bti.exchange')}`.trim();
    case 'culture': return pick('cci.self_construal');
  }
}

/** A2(b): never surface a span Wall-1 flags as crisis. If a facet's only
 *  candidate is crisis-flagged, it renders with no quote (deterministic). */
function isCrisisFree(text: string): boolean {
  return crisisEvaluate(text).decision !== 'SAFETY_ROUTE';
}

/** Longest crisis-free reflective quote not already used elsewhere. */
function pickReflective(quotes: Quote[], used: Set<string>): Quote | null {
  const cands = quotes
    .filter((q) => q.kind !== 'meta_question' && q.text.length > 20 && !used.has(q.text) && isCrisisFree(q.text))
    .sort((a, b) => b.text.length - a.text.length);
  return cands[0] ?? null;
}

function pickMetaQuestion(quotes: Quote[]): string | null {
  const q = quotes.find((x) => x.kind === 'meta_question' && x.text.length > 12 && isCrisisFree(x.text));
  return q?.text ?? null;
}

function coOccurrenceLine(packet: FindingsPacket): string | null {
  const m = packet.modules;
  const stiHigh = (m.sti.composite > 1 ? m.sti.composite / 50 : m.sti.composite) >= 0.7;
  const autoHigh = m.bti.dimension_ratios.autonomous >= 0.7;
  if (stiHigh && autoHigh) {
    return 'people who value autonomy-preserving belonging often also value chosen solitude (Nguyen, Weinstein & Ryan, 2022) — both are ways of keeping the self safe and sovereign';
  }
  if (m.pri.curiosity >= 0.65 && m.pri.richness >= 0.65) {
    return 'curiosity and psychological richness tend to travel together as facets of an openness-adjacent orientation (Oishi & Westgate, 2022; Kashdan et al., 2018)';
  }
  return null;
}

export function buildReportBrief(packet: FindingsPacket): ReportBrief {
  const used = new Set<string>();
  const lenses: LensBrief[] = LENS_ORDER.map((key) => {
    const mr = packet.mini_reflections[LENS_MODULE[key]];
    const reflective = pickReflective(mr.tagged_quotes, used);
    if (reflective) used.add(reflective.text);
    return {
      key,
      label: LENS_LABEL[key],
      kb_idea: lensIdea(key),
      reading: lensReading(key, packet),
      reflective_quote: reflective?.text ?? null,
      meta_question: pickMetaQuestion(mr.tagged_quotes),
      tension_question: mr.within_module_tension?.question ?? null,
      doesnt_mean: LENS_DOESNT_MEAN[key],
      big_five_adjacency: BIG_FIVE_ADJACENCY[key],
    };
  });

  const tensionQuestions = LENS_ORDER
    .map((k) => packet.mini_reflections[LENS_MODULE[k]].within_module_tension?.question)
    .filter((q): q is string => !!q);

  // Synthesis shape descriptors (deterministic hints Selene weaves, never numbers-as-rank).
  const shape: string[] = [];
  shape.push(`solitude in the ${bandLabel(packet.modules.sti.band)} range`);
  shape.push(`${packet.modules.bti.dominant_motif.toLowerCase()} belonging as the clearest mode`);
  if (packet.modules.pri.curiosity >= 0.6) shape.push('a curious, inwardly rich inner life');
  if (packet.modules.cci.gate === 'yes') shape.push('adapting across cultural frames');

  // Synthesis anchor: strongest still-unused, crisis-free quote.
  const anchor = packet.all_quotes
    .filter((q) => q.kind !== 'meta_question' && q.text.length > 20 && !used.has(q.text) && isCrisisFree(q.text))
    .sort((a, b) => b.text.length - a.text.length)[0] ?? null;

  return {
    lenses,
    cross_check: {
      any: tensionQuestions.length > 0 || packet.cross_checks.length > 0,
      tension_questions: tensionQuestions,
      wall3_fired: packet.wall3.fired,
    },
    synthesis: { shape, co_occurrence: coOccurrenceLine(packet), anchor_quote: anchor?.text ?? null },
  };
}

// ── LLM phrasing contract ─────────────────────────────────────────────────────

export const REPORT_V2_SYSTEM = `You are Selene, phrasing a Whole Self reflection report. The report's facts, numbers, quotes, tensions and disclaimers are ALREADY DECIDED and rendered separately — your ONLY job is to write the short connective prose that makes each data-driven block read naturally in Selene's voice.

VOICE: warm, plain, unhurried; second person; a lamp not an audience. Describe, never judge or flatter.

ABSOLUTE RULES (a reply that breaks any of these is discarded):
- Use ONLY the facts, readings, numbers and quotes present in the brief. Invent nothing — no new numbers, no new quotes, no new claims.
- NEVER rank the person or compare them to other people. No percentiles, no "above/below average", no "more/less than most".
- NEVER diagnose, predict, prescribe, or tell the person who they are. Descriptive only.
- Do not restate the disclaimers, the "what it doesn't mean" lines, or the numeric table — those are added for you.
- Weave the reading naturally; where a tension question is given, phrase it as a gentle open question, never a verdict.

OUTPUT: STRICT JSON only (no markdown, no prose outside the JSON), exactly this shape:
{"lenses":{"solitude":"...","inner_life":"...","persona":"...","belonging":"...","culture":"..."},"cross_check":"...","synthesis":"..."}
Each value is 1-3 short paragraphs of plain text (no HTML, no headings). Keep each under 90 words.`;

interface PhrasedSections {
  lenses: Record<LensKey, string>;
  cross_check: string;
  synthesis: string;
}
type PartialPhrased = { lenses: Partial<Record<LensKey, string>>; cross_check?: string; synthesis?: string };

/** Loose parse — extract whatever valid string blocks the model returned; the
 *  resolver templates the rest. Never throws. */
function parsePhrasedLoose(raw: string): PartialPhrased {
  const empty: PartialPhrased = { lenses: {} };
  let txt = raw.trim();
  const fence = txt.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) txt = fence[1].trim();
  const start = txt.indexOf('{');
  const end = txt.lastIndexOf('}');
  if (start === -1 || end === -1) return empty;
  let obj: unknown;
  try { obj = JSON.parse(txt.slice(start, end + 1)); } catch { return empty; }
  if (!obj || typeof obj !== 'object') return empty;
  const o = obj as Record<string, unknown>;
  const lenses: Partial<Record<LensKey, string>> = {};
  const rawLenses = (o.lenses && typeof o.lenses === 'object') ? o.lenses as Record<string, unknown> : {};
  for (const k of LENS_ORDER) {
    const v = rawLenses[k];
    if (typeof v === 'string' && v.trim()) lenses[k] = v.trim();
  }
  return {
    lenses,
    cross_check: typeof o.cross_check === 'string' && o.cross_check.trim() ? o.cross_check.trim() : undefined,
    synthesis: typeof o.synthesis === 'string' && o.synthesis.trim() ? o.synthesis.trim() : undefined,
  };
}

function isEmptyPartial(p: PartialPhrased): boolean {
  return Object.keys(p.lenses).length === 0 && !p.cross_check && !p.synthesis;
}

// ── Deterministic, facts-only fallback for each of the 7 connective blocks ─────
// Reuses the reading/shape/co-occurrence already computed in the brief, so a
// report ALWAYS ships even with the model off or a block Wall-2-blocked.

function templateBlocks(brief: ReportBrief): PhrasedSections {
  const lenses = {} as Record<LensKey, string>;
  for (const l of brief.lenses) {
    const short = l.label.split(' — ')[0];
    lenses[l.key] = `From your ${short} reflection: ${l.reading}.`;
  }
  const cross_check = brief.cross_check.tension_questions.length
    ? 'Your readings mostly point the same way, so there is no manufactured conflict here — the honest tensions worth carrying are the ones raised in the lenses above, each held as a question rather than a verdict.'
    : 'Your readings point in a consistent direction — there is no divergence between them to surface.';
  const synthesis =
    `Across five lenses: ${brief.synthesis.shape.join('; ')}.` +
    (brief.synthesis.co_occurrence ? ` These travel together for a reason — ${brief.synthesis.co_occurrence}.` : '');
  return { lenses, cross_check, synthesis };
}

/** Per-block resolve: keep a Wall-2-passing LLM block, else its template. */
function resolveBlocks(
  template: PhrasedSections,
  partial: PartialPhrased,
): { resolved: PhrasedSections; fallbacks: string[] } {
  const fallbacks: string[] = [];
  const useOrFallback = (name: string, cand: string | undefined, tmpl: string): string => {
    if (cand && refusalCheck(cand).pass) return cand;
    fallbacks.push(name);
    return tmpl;
  };
  const lenses = {} as Record<LensKey, string>;
  for (const k of LENS_ORDER) lenses[k] = useOrFallback(k, partial.lenses[k], template.lenses[k]);
  return {
    resolved: {
      lenses,
      cross_check: useOrFallback('cross_check', partial.cross_check, template.cross_check),
      synthesis: useOrFallback('synthesis', partial.synthesis, template.synthesis),
    },
    fallbacks,
  };
}

function renderProse(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((para) => `<p>${esc(para.trim())}</p>`)
    .join('\n');
}

// ── Assembly ──────────────────────────────────────────────────────────────────

const CSS_V2 = `
  .lens-idea { color: #555; margin-bottom: 0.5rem; }
  .lens-note { color: #555; font-style: italic; }
  .lens-tension { border-left: 3px solid #c8a96e; padding-left: 0.9rem; margin: 1rem 0; }
  .lens-what { color: #555; font-style: italic; margin-top: 0.5rem; }
  .adjacency td:first-child { font-weight: 700; width: 9rem; }
`;

function renderLens(l: LensBrief, phrased: string): string {
  const ref = esc(educationMap[refIdFor(l.key)]?.reference ?? '').replace(/;/g, ' ·');
  return `
    <h3>${esc(l.label)}</h3>
    <p class="lens-idea"><em>The idea:</em> ${esc(l.kb_idea)}${ref ? ` (${ref})` : ''}</p>
    ${renderProse(phrased)}
    ${l.reflective_quote ? `<blockquote>"${esc(l.reflective_quote)}"</blockquote>` : ''}
    ${l.meta_question ? `<p class="lens-note">A question you carried in — worth noting as a question, not a reading: <em>"${esc(l.meta_question)}"</em></p>` : ''}
    ${l.tension_question ? `<p class="lens-tension"><em>A tension worth sitting with:</em> ${esc(l.tension_question)}</p>` : ''}
    <p class="lens-what"><em>What it doesn't mean:</em> ${esc(l.doesnt_mean)}</p>`;
}

function refIdFor(key: LensKey): string {
  switch (key) {
    case 'solitude': return 'sti.solitude';
    case 'inner_life': return 'pri.psychological_richness';
    case 'persona': return 'pfi.self_monitoring';
    case 'belonging': return 'bti.category';
    case 'culture': return 'cci.self_construal';
  }
}

function renderAdjacencyTable(): string {
  const rows = LENS_ORDER.map((k) => {
    const short = LENS_LABEL[k].split(' — ')[0];
    return `<tr><td>${esc(short)}</td><td>${esc(BIG_FIVE_ADJACENCY[k])}</td></tr>`;
  }).join('\n');
  return `
    <table class="adjacency">
      <thead><tr><th>Lens</th><th>How it relates to the Big Five (Layer 1)</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p style="font-size:0.85rem;color:#777;margin-top:0.6rem">We did not measure your Big Five. These are adjacencies — how each lived reading relates to the trait layer — not trait scores.</p>`;
}

function renderTable(packet: FindingsPacket): string {
  const { sti, pri, pfi, cci, bti } = packet.modules;
  const rows: string[] = [];
  rows.push(`<tr><td>Solitude</td><td>Composite ${sti.composite}/50 — <em>${esc(bandLabel(sti.band))}</em></td></tr>`);
  rows.push(`<tr><td>Inner Life</td><td>Curiosity ${pct(pri.curiosity)} · Richness ${pct(pri.richness)} · Self-reflection ${pct(pri.reflection)} · Narrative identity ${pct(pri.narrative_identity)} · Composite ${pct(pri.composite)}</td></tr>`);
  const pfiEntries = Object.entries(pfi.facets).map(([k, v]) => `${bandLabel(k)} ${pct(v)}`).join(' · ');
  rows.push(`<tr><td>Persona</td><td>${esc(pfiEntries || '—')}</td></tr>`);
  // BTI dimensions — use the current "Communal" label (rename from "organic").
  const btiEntries = Object.entries(bti.dimension_ratios).map(([k, v]) => `${bandLabel(k)} ${pct(v)}`).join(' · ');
  rows.push(`<tr><td>Belonging (dimensions)</td><td>${esc(btiEntries)} — dominant: <em>${esc(bti.dominant_motif)}</em></td></tr>`);
  const s1 = Object.entries(cci.section1).map(([k, v]) => `${bandLabel(k)} ${pct(v)}`).join(' · ');
  rows.push(`<tr><td>Culture (Sec. 1)</td><td>${esc(s1 || '—')}</td></tr>`);
  if (cci.section2) {
    const s2 = Object.entries(cci.section2).map(([k, v]) => `${bandLabel(k)} ${pct(v)}`).join(' · ');
    rows.push(`<tr><td>Culture (Sec. 2)</td><td>${esc(s2)}</td></tr>`);
  }
  rows.push(`<tr><td>Rumination safeguard</td><td>${packet.wall3.fired ? '<strong>flagged</strong>' : 'Checked — not triggered'}</td></tr>`);
  return `<table><thead><tr><th>Lens</th><th>Reading</th></tr></thead><tbody>${rows.join('\n')}</tbody></table>`;
}

function assembleReportHtml(
  brief: ReportBrief,
  phrased: PhrasedSections,
  packet: FindingsPacket,
  email?: string,
): string {
  const date = new Date(packet.generated_at).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric',
  });
  const lensesHtml = brief.lenses.map((l) => renderLens(l, phrased.lenses[l.key])).join('\n');
  const anchorQuote = brief.synthesis.anchor_quote;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Your Whole Self reflection</title>
  <style>${CSS}${CSS_V2}</style>
</head>
<body>
  <main>
    <h1>Your Whole Self reflection</h1>
    <p class="notice">Generated ${esc(date)}${email ? ` · ${esc(email)}` : ''} · For personal use — do not share.</p>

    <h2>First — what this is, and what it is not</h2>
    ${WHAT_THIS_IS}

    <h2>The layers of a person (and where this sits)</h2>
    ${LAYERS}

    <h2>How this was made (and where the AI was — and wasn't)</h2>
    ${HOW_MADE}

    <h2>The five lenses</h2>
    <p>Each lens pairs a little of the science with your own reading — drawn from the reflection you did in that module.</p>
    ${lensesHtml}

    <h2>How each lens relates to the Big Five</h2>
    ${renderAdjacencyTable()}

    <h2>The cross-check — your own answers, side by side</h2>
    ${renderProse(phrased.cross_check)}

    <h2>Drawing it together — synthesis, not a re-run</h2>
    ${renderProse(phrased.synthesis)}
    ${anchorQuote ? `<blockquote>"${esc(anchorQuote)}"</blockquote>` : ''}
    <p>${esc(SYNTHESIS_CLOSE)}</p>

    <h2>Where this goes next</h2>
    ${WHERE_NEXT}

    <h2>What this can't do (limitations, honestly)</h2>
    ${LIMITATIONS}

    <h2>The wider room (the ecosystem)</h2>
    ${ECOSYSTEM}

    <details>
      <summary>Under the hood (optional — the scaffolding, not the point)</summary>
      <p><em>Exploratory indices over your own answers; not validated scores, not comparisons to other people.</em></p>
      ${renderTable(packet)}
    </details>
  </main>
</body>
</html>`;
}

// ── Public entry: build brief → phrase per-block (fallback-safe) → assemble ────
//
// The report ALWAYS ships (fail-open on availability). Each of the 7 connective
// blocks is phrased by Selene only if she returns it AND it clears Wall-2;
// otherwise that block renders from a deterministic, facts-only template
// (fail-closed on content — blocked/absent LLM text never reaches the page).
// `llm` may be null (model disabled) — then every block uses its template.

export interface ReportV2Result {
  html: string;
  /** which of the 7 blocks fell back to a template (for logging / observability) */
  fallbacks: string[];
}

async function phraseOnce(brief: ReportBrief, llm: LlmClient): Promise<PartialPhrased> {
  const raw = await llm.complete({
    system: REPORT_V2_SYSTEM,
    user: JSON.stringify(brief),
    maxTokens: 2200,
  });
  return parsePhrasedLoose(raw);
}

export async function generateReportV2(
  packet: FindingsPacket,
  email: string | undefined,
  llm: LlmClient | null,
): Promise<ReportV2Result> {
  const brief = buildReportBrief(packet);
  const template = templateBlocks(brief);

  let partial: PartialPhrased = { lenses: {} };
  if (llm) {
    try {
      partial = await phraseOnce(brief, llm);
      // Total parse failure → one retry, then whatever we get is templated per-block.
      if (isEmptyPartial(partial)) partial = await phraseOnce(brief, llm);
    } catch {
      partial = { lenses: {} }; // model error → all templates
    }
  }

  const { resolved, fallbacks } = resolveBlocks(template, partial);
  return { html: assembleReportHtml(brief, resolved, packet, email), fallbacks };
}
