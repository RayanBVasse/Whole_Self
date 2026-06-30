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
import { buildPacket, NotReflectedError } from '../../../lib/report/packetBuilder';
import { generateReportHtml } from '../../../lib/report/reportTemplate';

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

  // Build fresh
  let packet;
  try {
    packet = await buildPacket(db, userId);
  } catch (err) {
    if (err instanceof NotReflectedError) {
      return json(409, {
        error: 'not_all_reflected',
        modules: err.modules,
      });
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

  const reportHtml = generateReportHtml(packet, email);

  // Store (UNIQUE on user_id so upsert is safe; conflict = regenerate replaces old)
  const { error: storeErr } = await db.from('whole_self_reports').upsert(
    {
      user_id: userId,
      engine_version: packet.engine_version,
      findings_packet: packet as unknown as Record<string, unknown>,
      report_html: reportHtml,
    },
    { onConflict: 'user_id' },
  );
  if (storeErr) {
    // Non-fatal: still return the HTML even if storage fails
    console.warn('[wsai/report/build] store failed:', storeErr.message);
  }

  return json(200, { html: reportHtml, cached: false });
};
