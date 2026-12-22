import { NextRequest, NextResponse } from 'next/server';
import { resolveOwnRecognitions } from '@/lib/elite/server';
import { verifiedSession } from '@/lib/auth/verified-session';

// GET /api/bff/elite/recognition — the caller's OWN recognitions (C-127), read-only.
// Elite grants CRITERIA-BASED recognition from verified evidence (never bought):
// evidence from Legend, criteria evaluated by Analytics, thresholds governed by
// System, GOLD/PLATINUM human-reviewed. Identity is derived from the signed
// session token server-side — NEVER a query param or body (P6). The owner is passed
// to the backend; on no session / unreachable backend the source is 'unavailable'
// with no recognitions (honest empty state, C-135 §4) — never a fabricated sample.
// Elite never computes scores or records achievements.
export async function GET(req: NextRequest) {
  const who = await verifiedSession(req.cookies);
  const { recognitions, source } = await resolveOwnRecognitions(who);
  return NextResponse.json(
    { source, recognitions },
    { headers: { 'Cache-Control': 'private, max-age=60' } },
  );
}
