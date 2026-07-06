/**
 * Deterministic HTML report generator — Phase A.
 *
 * Consumes a FindingsPacket and produces a self-contained HTML file (inline CSS,
 * print-to-PDF ready). Structure follows Giselle_WholeSelf_FULL_Report_TEST_v0.3.md:
 *   fixed sections (framing, how-made, limitations, ecosystem, Selene note) +
 *   data-driven sections (five lenses with education, cross-checks, synthesis, table).
 *
 * Hard rule enforced throughout: normalise against the construct/world; never rank
 * the person — no percentiles, no "above/below average."
 */

import { educationMap } from './educationMap';
import type { FindingsPacket, Quote } from './packetBuilder';

// ── Escape ────────────────────────────────────────────────────────────────────

export function esc(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function pct(v: number): string {
  return `${Math.round(v * 100)}%`;
}

// ── Band label helpers ────────────────────────────────────────────────────────

export function bandLabel(band: string): string {
  return band.replace(/_/g, ' ');
}

export function priReading(p: FindingsPacket['modules']['pri']): string {
  const parts: string[] = [];
  if (p.curiosity_band) parts.push(`${bandLabel(p.curiosity_band)} curiosity`);
  if (p.richness_band) parts.push(`${bandLabel(p.richness_band)} psychological richness`);
  if (p.reflection_band) parts.push(`${bandLabel(p.reflection_band)} self-reflection`);
  if (p.narrative_band) parts.push(`${bandLabel(p.narrative_band)} narrative coherence`);
  return parts.join(' · ') || 'see table below';
}

export function pfiReading(pfi: FindingsPacket['modules']['pfi']): string {
  const f = pfi.facets;
  const entries = Object.entries(f).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return 'see table below';
  const top = entries.slice(0, 2).map(([k, v]) => `${bandLabel(k)} (${pct(v)})`);
  const low = entries.slice(-1).map(([k, v]) => `lower ${bandLabel(k)} (${pct(v)})`);
  return [...top, ...low].join(', ');
}

export function cciReading(cci: FindingsPacket['modules']['cci']): string {
  const s1 = cci.section1;
  const ind = s1['independent'] ?? 0;
  const int = s1['interdependent'] ?? 0;
  const diff = Math.abs(ind - int);
  let base: string;
  if (diff < 0.1) {
    base = `balanced independent/interdependent self-construal (${pct(ind)} / ${pct(int)})`;
  } else if (ind > int) {
    base = `stronger independent self-construal (${pct(ind)} vs ${pct(int)} interdependent)`;
  } else {
    base = `stronger interdependent self-construal (${pct(int)} vs ${pct(ind)} independent)`;
  }
  if (cci.gate === 'yes' && cci.section2) {
    const bi = cci.section2['bicultural_integration'] ?? 0;
    const fs = cci.section2['frame_switching'] ?? 0;
    base += `; bicultural integration ${pct(bi)}, frame-switching ${pct(fs)}`;
  }
  return base;
}

export function btiReading(bti: FindingsPacket['modules']['bti']): string {
  const { dominant_motif, dominant_ratio } = bti;
  const level =
    dominant_ratio >= 0.8
      ? 'strongly'
      : dominant_ratio >= 0.6
        ? 'leans toward'
        : 'leans slightly toward';
  return `${level} ${dominant_motif} belonging (${pct(dominant_ratio)})`;
}

// ── Quote helpers ─────────────────────────────────────────────────────────────

function firstQuote(quotes: Quote[]): Quote | null {
  return quotes.find((q) => q.text.length > 20) ?? null;
}

function renderQuote(q: Quote | null): string {
  if (!q) return '';
  return `<blockquote>"${esc(q.text)}"</blockquote>`;
}

function bestQuote(all: Quote[]): Quote | null {
  // Prefer longer quotes (more personal) from STI or PRI
  const priority = all
    .filter((q) => q.module === 'STI' || q.module === 'PRI')
    .sort((a, b) => b.text.length - a.text.length);
  return priority[0] ?? all.sort((a, b) => b.text.length - a.text.length)[0] ?? null;
}

// ── Synthesis sentence ────────────────────────────────────────────────────────

function synthesisText(packet: FindingsPacket): string {
  const { sti, pri, pfi, cci, bti } = packet.modules;
  const parts: string[] = [];

  parts.push(`relationship to solitude in the <em>${bandLabel(sti.band)}</em> range`);
  parts.push(
    `an inner life that reads as ${bandLabel(pri.curiosity_band || 'moderate')} in curiosity` +
    (pri.richness_band ? ` and ${bandLabel(pri.richness_band)} in psychological richness` : ''),
  );

  const smv = pfi.facets['self_monitoring'] ?? 0;
  if (smv >= 0.65) {
    parts.push(`a careful reader of rooms who adapts readily`);
  } else if (smv <= 0.35) {
    parts.push(`someone who tends to stay consistent across contexts`);
  } else {
    parts.push(`a situational balance between adapting and staying consistent`);
  }

  parts.push(`${bti.dominant_motif.toLowerCase()} belonging as the clearest mode`);

  if (cci.gate === 'yes') {
    parts.push(`navigating cultural frames with ${pct(cci.section2?.['frame_switching'] ?? 0)} frame-switching capacity`);
  }

  return `Across five lenses: ${parts.join('; ')}.`;
}

// ── Cross-check section ───────────────────────────────────────────────────────

function renderCrossChecks(packet: FindingsPacket): string {
  const checks = packet.cross_checks;
  if (!checks.length && !packet.wall3.fired) {
    return `<p>No notable divergences between your readings — the five lenses point in a consistent direction.</p>`;
  }

  let html = `<p>The most useful reading here isn't any single lens; it's where two of your own signals point different ways. Each item below is a <strong>question</strong>, never a correction.</p>`;

  // Wall-3 first (formal label)
  if (packet.wall3.fired) {
    html += `
      <div class="cross-item">
        <p><strong>On reflection and insight (Inner Life):</strong> Your self-reflection reading is notably higher than your insight reading. Turning things over a great deal without as much settling is a recognised pattern — closer to rumination than to understanding, and worth noticing. If it feels heavy, speaking with someone you trust is a reasonable next step.</p>
      </div>`;
  }

  for (const cc of checks) {
    html += `
      <div class="cross-item">
        <p><em>${esc(cc.question)}</em></p>
      </div>`;
  }

  return html;
}

// ── "Under the hood" table ────────────────────────────────────────────────────

function renderTable(packet: FindingsPacket): string {
  const { sti, pri, pfi, cci, bti } = packet.modules;
  const rows: string[] = [];

  rows.push(
    `<tr><td>Solitude</td><td>Composite ${sti.composite}/50 — <em>${esc(bandLabel(sti.band))}</em></td></tr>`,
  );

  rows.push(
    `<tr><td>Inner Life</td><td>Curiosity ${pct(pri.curiosity)} · Richness ${pct(pri.richness)} · Self-reflection ${pct(pri.reflection)} · Narrative identity ${pct(pri.narrative_identity)} · Composite ${pct(pri.composite)}</td></tr>`,
  );

  if (packet.wall3.self_reflection || packet.wall3.insight) {
    rows.push(
      `<tr><td>Rumination check</td><td>Self-reflection ${pct(packet.wall3.self_reflection)} / Insight ${pct(packet.wall3.insight)} — ${packet.wall3.fired ? '<strong>flagged</strong>' : 'not triggered'}</td></tr>`,
    );
  }

  const pfiEntries = Object.entries(pfi.facets)
    .map(([k, v]) => `${bandLabel(k)} ${pct(v)}`)
    .join(' · ');
  rows.push(`<tr><td>Persona</td><td>${esc(pfiEntries || '—')}</td></tr>`);

  const s1entries = Object.entries(cci.section1)
    .map(([k, v]) => `${bandLabel(k)} ${pct(v)}`)
    .join(' · ');
  rows.push(`<tr><td>Culture (Sec. 1)</td><td>${esc(s1entries || '—')}</td></tr>`);
  if (cci.section2) {
    const s2entries = Object.entries(cci.section2)
      .map(([k, v]) => `${bandLabel(k)} ${pct(v)}`)
      .join(' · ');
    rows.push(`<tr><td>Culture (Sec. 2)</td><td>${esc(s2entries || '—')}</td></tr>`);
  }

  const btiEntries = Object.entries(bti.dimension_ratios)
    .map(([k, v]) => `${bandLabel(k)} ${pct(v)}`)
    .join(' · ');
  rows.push(`<tr><td>Belonging</td><td>${esc(btiEntries)} — dominant: <em>${esc(bti.dominant_motif)}</em></td></tr>`);

  return `
    <table>
      <thead><tr><th>Lens</th><th>Reading</th></tr></thead>
      <tbody>${rows.join('\n')}</tbody>
    </table>`;
}

// ── Fixed copy blocks ─────────────────────────────────────────────────────────

const WHAT_THIS_IS = `
<p>This is a <strong>reflection assembled from your own answers</strong>, drawn together to help you see them in one place. It is <strong>not a personality test.</strong> It does not sort you into a type, it does not score you against other people, and it makes no diagnosis. Where it says something about you, it's because you said it first — in a rating or in your own words. High and low here describe <strong>different ways of being, not better or worse ones.</strong> The report is the point; the numbers behind it are only scaffolding.</p>`;

const HOW_MADE = `
<p>Your readings were produced by <strong>fixed, transparent rules</strong>, not by an AI deciding what you're like. Every number is just your own answers, counted and organised by a published method — you could check the arithmetic. The AI here — <strong>Selene</strong> — did only two things: she <strong>asked</strong> the questions and drew out your words, and she <strong>phrased</strong> this report. She never judged you, scored you, or decided what is true about you. Two safety checks bracket everything she says: one screens what you write for signs of crisis before anything else happens, and one screens everything Selene writes to make sure it never diagnoses, ranks, predicts, prescribes, or tells you who you are. If anything ever crossed those lines, it was replaced with plain, careful text.</p>
<p><strong>Selene's style, briefly:</strong> she's a guide, not a friend or a therapist — a <em>lamp, not an audience</em>. She asks more than she tells, she stays on the topic of <em>you</em>, she keeps no memory of this between sessions, and she never gives advice or flattery. The point was a quiet room to think in, with someone holding the questions.</p>`;

const LIMITATIONS = `
<p>These five lenses are <strong>exploratory reflective tools, not validated tests.</strong> They organise <em>your own answers</em>; they are not standardised measures, and the readings are <strong>about you — not a ranking against other people</strong> (there are no percentiles here, on purpose). This is <strong>one snapshot</strong> of a moving person, in English, through a particular set of questions; a different week or different wording could read differently. The lenses describe <em>markers</em> of how you relate to solitude, groups, culture and your inner life — not the whole of who you are — and <strong>nothing here should be used to make a decision about you</strong>, by you or anyone else. Where your self-report and your conversation diverged, we showed it as a question, not a truth.</p>`;

const ECOSYSTEM = `
<p>Whole Self is a free, privacy-first part of <strong>Living Literature</strong>. It doesn't sell your data, doesn't train AI on it, and shows no ads. It's deliberately <strong>single-use</strong> for now — one full reflection — so it never quietly accumulates a long record of your inner life. After this you can <strong>download and keep</strong> the report, then either <strong>delete all your Whole Self data</strong> (your Living-Literature login stays, for anything else there) or have it <strong>frozen until you ask to reset</strong> for another go later.</p>`;

const SELENE_NOTE = `
<p>Thank you for the time and the honesty — especially the parts that were hard to put into words. I didn't decide anything about you here; I held the questions and handed your own words back. What you make of them is yours.</p>`;

// ── CSS ───────────────────────────────────────────────────────────────────────

export const CSS = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: Georgia, 'Times New Roman', serif;
    font-size: 16px;
    line-height: 1.75;
    color: #1a1a1a;
    background: #fff;
    max-width: 720px;
    margin: 0 auto;
    padding: 3rem 2rem 6rem;
  }
  h1 {
    font-size: 2rem;
    font-weight: 400;
    line-height: 1.2;
    margin-bottom: 0.4rem;
  }
  .notice {
    font-family: 'Courier New', monospace;
    font-size: 0.75rem;
    color: #777;
    margin-bottom: 2.5rem;
  }
  h2 {
    font-size: 1.25rem;
    font-weight: 600;
    margin: 2.5rem 0 0.75rem;
    padding-top: 1.5rem;
    border-top: 1px solid #ddd;
  }
  h3 {
    font-size: 1rem;
    font-weight: 600;
    margin: 1.8rem 0 0.5rem;
  }
  p { margin-bottom: 1rem; }
  em { font-style: italic; }
  strong { font-weight: 700; }
  blockquote {
    margin: 1.2rem 0;
    padding: 0.8rem 1.2rem;
    border-left: 3px solid #c8a96e;
    background: #faf8f4;
    font-style: italic;
    color: #3a3a3a;
  }
  .cross-item {
    margin: 1rem 0;
    padding: 0.8rem 1rem;
    border-left: 2px solid #bbb;
    background: #f9f9f9;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.88rem;
    margin-top: 1rem;
  }
  th, td {
    text-align: left;
    padding: 0.45rem 0.65rem;
    border-bottom: 1px solid #eee;
    vertical-align: top;
  }
  th { font-weight: 700; background: #f5f5f5; }
  details { margin-top: 2.5rem; }
  summary {
    font-family: 'Courier New', monospace;
    font-size: 0.8rem;
    color: #555;
    cursor: pointer;
    padding: 0.5rem 0;
    border-top: 1px solid #ddd;
  }
  summary:hover { color: #1a1a1a; }
  .lens-idea { color: #555; margin-bottom: 0.5rem; }
  .lens-what { color: #555; font-style: italic; margin-top: 0.5rem; }
  @media print {
    body { max-width: 100%; padding: 1.5cm 2cm; font-size: 11pt; }
    h1 { font-size: 18pt; }
    h2 { font-size: 13pt; page-break-before: auto; }
    details { display: block; }
    details summary { display: none; }
  }
`;

// ── Main generator ────────────────────────────────────────────────────────────

export function generateReportHtml(packet: FindingsPacket, email?: string): string {
  const { sti, pri, pfi, cci, bti } = packet.modules;
  const date = new Date(packet.generated_at).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric',
  });

  // ── Five lenses ────────────────────────────────────────────────────────────

  // STI
  const stiEdu = educationMap['sti.solitude'];
  const stiQ = firstQuote(sti.quotes);
  const stiSection = `
    <h3>Solitude — your relationship with being alone</h3>
    <p class="lens-idea"><em>The idea:</em> ${esc(stiEdu.general_pattern)} (${esc(stiEdu.reference).replace(/;/g, ' ·')})</p>
    <p><em>Your reading:</em> ${bandLabel(sti.band)} — composite ${sti.composite}/50.</p>
    ${renderQuote(stiQ)}
    <p class="lens-what"><em>What it does and doesn't mean:</em> Not a loneliness score — a relationship with time alone that shifts with context and intention.</p>`;

  // PRI
  const priEdu = educationMap['pri.psychological_richness'];
  const priQ = firstQuote(pri.quotes);
  const priSection = `
    <h3>Inner Life — richness, curiosity, reflection</h3>
    <p class="lens-idea"><em>The idea:</em> ${esc(priEdu.general_pattern)} ${esc(educationMap['pri.curiosity'].general_pattern)} ${esc(educationMap['pri.self_reflection_insight'].general_pattern)}</p>
    <p><em>Your reading:</em> ${esc(priReading(pri))}.</p>
    ${renderQuote(priQ)}
    <p class="lens-what"><em>What it does and doesn't mean:</em> Lower narrative coherence is common when a life is actively unfolding — the lens reads it as in progress, not as a deficit.</p>`;

  // PFI
  const pfiEdu = educationMap['pfi.self_monitoring'];
  const pfiQ = firstQuote(pfi.quotes);
  const pfiSection = `
    <h3>Persona — the selves you present</h3>
    <p class="lens-idea"><em>The idea:</em> ${esc(pfiEdu.general_pattern)} ${esc(educationMap['pfi.presentation_effort'].general_pattern)}</p>
    <p><em>Your reading:</em> ${esc(pfiReading(pfi))}.</p>
    ${renderQuote(pfiQ)}
    <p class="lens-what"><em>What it does and doesn't mean:</em> Varying across contexts is ordinary social skill — the meaningful question is what it costs you, not whether you do it.</p>`;

  // BTI
  const btiEdu = educationMap[`bti.${Object.entries(bti.dimension_ratios).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'exchange'}`];
  const btiQ = firstQuote(bti.quotes);
  const btiSection = `
    <h3>Belonging — how you bond with groups</h3>
    <p class="lens-idea"><em>The idea:</em> ${esc(educationMap['bti.category'].general_pattern)} ${esc(educationMap['bti.relational'].general_pattern)} ${esc(educationMap['bti.exchange'].general_pattern)}</p>
    <p><em>Your reading:</em> ${esc(btiReading(bti))}${btiEdu ? ` — ${esc(btiEdu.general_pattern)}` : ''}.</p>
    ${renderQuote(btiQ)}
    <p class="lens-what"><em>What it does and doesn't mean:</em> Any belonging pattern is a style, not a verdict — and most people mix them.</p>`;

  // CCI
  const cciEdu = educationMap['cci.self_construal'];
  const cciQ = firstQuote(cci.quotes);
  const cciMult = cci.gate === 'yes' && cci.section2
    ? ` ${esc(educationMap['cci.acculturation'].general_pattern)} ${esc(educationMap['cci.bicultural_integration'].general_pattern)}`
    : '';
  const cciSection = `
    <h3>Culture — the self across cultural frames</h3>
    <p class="lens-idea"><em>The idea:</em> ${esc(cciEdu.general_pattern)}${cciMult}</p>
    <p><em>Your reading:</em> ${esc(cciReading(cci))}.</p>
    ${renderQuote(cciQ)}
    <p class="lens-what"><em>What it does and doesn't mean:</em> Not a measure of how 'authentically' you belong anywhere — a description of how cultural frames sit relative to each other.</p>`;

  // ── Synthesis ──────────────────────────────────────────────────────────────
  const best = bestQuote(packet.all_quotes);
  const synthText = synthesisText(packet);

  const synthesisSection = `
    <p>${synthText}</p>
    ${renderQuote(best)}
    <p>That is the description, not the story. The reflection only set your own patterns next to each other.</p>`;

  // ── Selene note with best STI quote (most personal) ───────────────────────
  const stiNarrQ = sti.quotes[0] ?? null;
  const seleneNote = stiNarrQ
    ? `${SELENE_NOTE}<p>If one thing is worth carrying out: <em>"${esc(stiNarrQ.text)}"</em> — your words, not mine.</p>`
    : SELENE_NOTE;

  // ── Assemble ───────────────────────────────────────────────────────────────
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Your Whole Self reflection</title>
  <style>${CSS}</style>
</head>
<body>
  <main>
    <h1>Your Whole Self reflection</h1>
    <p class="notice">Generated ${esc(date)}${email ? ` · ${esc(email)}` : ''} · For personal use — do not share.</p>

    <h2>First, what this is — and what it is not</h2>
    ${WHAT_THIS_IS}

    <h2>How this was made (and where the AI was — and wasn't)</h2>
    ${HOW_MADE}

    <h2>The five lenses</h2>
    <p>Each lens pairs a little of the science with your own reading. The science is there to give the words meaning — not to measure you against anyone.</p>
    ${stiSection}
    ${priSection}
    ${pfiSection}
    ${btiSection}
    ${cciSection}

    <h2>The cross-check — your own answers, side by side</h2>
    ${renderCrossChecks(packet)}

    <h2>Drawing it together</h2>
    ${synthesisSection}

    <h2>What this can't do (limitations, honestly)</h2>
    ${LIMITATIONS}

    <h2>The wider room (the ecosystem)</h2>
    ${ECOSYSTEM}

    <h2>A note from Selene</h2>
    ${seleneNote}

    <details>
      <summary>Under the hood (optional — the scaffolding, not the point)</summary>
      <p><em>Exploratory indices over your own answers; not validated scores, not comparisons to other people.</em></p>
      ${renderTable(packet)}
      <p style="margin-top:1rem; font-size:0.8rem; color:#777">References: Long &amp; Averill (2003); Nguyen, Ryan &amp; Deci (2018); Oishi &amp; Westgate (2022); Kashdan et al. (2018); Grant et al. (2002); Trapnell &amp; Campbell (1999); McAdams (1993); McLean et al. (2020); Barrett et al. (2001); Snyder (1974); Goffman (1959); Fenigstein, Scheier &amp; Buss (1975); Linville (1985); Donahue et al. (1993); Baumeister &amp; Leary (1995); Swann et al. (2012); Prentice, Miller &amp; Lightdale (1994); Clark &amp; Mills (1979); Blau (1964); Fiske (1992); Nguyen, Weinstein &amp; Ryan (2022); Brewer (1991); Markus &amp; Kitayama (1991); Singelis (1994); Berry (1997); Benet-Martínez &amp; Haritatos (2005); Hong et al. (2000); Triandis &amp; Gelfand (1998); Hall (1976); Ting-Toomey (1988). All to be verified before launch.</p>
    </details>
  </main>
</body>
</html>`;
}
