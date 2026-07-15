/**
 * POST /api/report/build — generate (or re-serve) the Whole Self HTML report.
 *
 * Gate: all five modules must be status='reflected'.
 * Generate-once model: if a stored report exists for the user, return it immediately.
 * If not: build the FindingsPacket, generate HTML, store in wsai.whole_self_reports, return.
 *
 * Requires migration 008_whole_self_reports.sql to be run first.
 *
 * Auth: Bearer token (same as other /api/* routes).
 * Response: { html: string, cached: boolean } or { error: string }.
 */
export const prerender = false;

import type { APIRoute } from 'astro';
import { authenticate, json } from '../../../lib/server/stiApi';
import { createAnthropicLlm } from '../../../lib/server/llm';
import { buildPacket, NotReflectedError } from '../../../lib/report/packetBuilder';
import { generateReportV2 } from '../../../lib/report/reportV2';

/** Single launch/R3 gate. Until this is on, the report is not open — enforced
 *  here (server) and on the dashboard button, which read the same build-time
 *  PUBLIC flag so they always agree. NOT tied to LLM availability: when open,
 *  the report always ships (facts-only if the model is down). */
function reportOpen(): boolean {
  return import.meta.env.PUBLIC_WSAI_REPORT_OPEN === '1';
}

export const POST: APIRoute = async ({ request }) => {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  const { userId, db } = auth;

  // Check for a cached report first (generate-once model)
  const { data: existing } = await db
    .from('whole_self_reports')
    .select('report_html')
    .eq('user_id', userId)
    .maybeSingle();

  if (existing?.report_html) {
    return json(200, { html: existing.report_html, cached: true });
  }

  // R3 launch gate — reports don't open until the safety red-team has cleared.
  if (!reportOpen()) return json(403, { error: 'report_not_open' });

  // Build the deterministic findings packet
  let packet;
  try {
    packet = await buildPacket(db, userId);
  } catch (err) {
    if (err instanceof NotReflectedError) {
      return json(409, { error: 'not_all_reflected', modules: err.modules });
    }
    console.error('[wsai/report/build] packet error:', err);
    return json(500, { error: 'packet_failed' });
  }

  // Fetch user email for the report header (best-effort only)
  let email: string | undefined;
  try {
    const { data: userData } = await db.auth.getUser();
    email = userData?.user?.email ?? undefined;
  } catch {
    /* non-blocking */
  }

  // Selene phrases the connective prose; each block is Wall-2 screened and
  // falls back to a deterministic template if she is unavailable or blocked.
  // llm may be null (model disabled) — the report still ships, facts-only.
  const llm = createAnthropicLlm();
  const result = await generateReportV2(packet, email, llm);
  if (result.fallbacks.length) {
    console.warn(`[wsai/report/build] ${result.fallbacks.length} block(s) templated:`, result.fallbacks.join(', '));
  }

  // Store (UNIQUE on user_id so upsert is safe; conflict = regenerate replaces old)
  const { error: storeErr } = await db.from('whole_self_reports').upsert(
    {
      user_id: userId,
      engine_version: packet.engine_version,
      findings_packet: packet as unknown as Record<string, unknown>,
      report_html: result.html,
    },
    { onConflict: 'user_id' },
  );
  if (storeErr) {
    // Non-fatal: still return the HTML even if storage fails
    console.warn('[wsai/report/build] store failed:', storeErr.message);
  }

  return json(200, { html: result.html, cached: false });
};
