'use client';

// ElitePro — Elite's subscription surface.
//
// ── The Elite Certificate buy button was removed, and this is why ───────────────
//
// It charged 5π for `elite-certificate` and delivered NOTHING. Not a degraded
// product — there is no issuance, no record, no download, no backend, nowhere in
// this repo or in tec-core-backend. The buyer paid and received a status line
// saying the payment succeeded.
//
// `tec-commerce-service` ignoring the payment was CORRECT: a certificate is not a
// subscription, and C-127 forbids selling recognition. So this was never a parser
// bug to patch. It was a buy button in front of an unbuilt product.
//
// Two honest paths existed — stop the button, or build the issuance. Stopping it is
// what shipped, for three reasons:
//
//   · Selling something that does not exist is not revenue, it is a liability.
//   · Nothing is lost on compliance. The Pi Portal "Process a Transaction" gate was
//     passed long ago; it is not re-checked.
//   · A certificate certifies a recognition the holder has ALREADY EARNED (C-127).
//     Building the issuance before knowing how many recognitions exist would be
//     building a product whose addressable buyers might be zero.
//
// What replaces it is a sentence that is true, including the part users most need
// to hear: recognition itself is free and can never be bought.
//
// ── If the issuance is built later ─────────────────────────────────────────────
//
// The materials already exist: `EliteRecognition` in tec-identity-service carries
// owner, program, tier, granted_at, slug and the frozen criteria snapshot — every
// field a certificate would print. The missing pieces are a record of the purchase,
// a rendered artefact, and a route to fetch it. And the purchase must be gated on
// actually HOLDING the recognition being certified, or this comes straight back.
//
// ── Pro (owner, 2026-12-20) ────────────────────────────────────────────────────
//
// Elite now sells ONE thing: Pro, the monthly subscription every TEC app has,
// bought as `elite_pro_monthly` (10π) and activated by commerce for THIS app
// (`source: elite`). It is support for TEC, not recognition: it grants, raises or
// speeds up no recognition, and the page says so. The buy keeps the ADR-007 guard
// (Hub -> Mode 1 redirect; only a ready standalone Pi Browser pays here).

import { useEffect, useRef, useState } from 'react';
import { TEC_COLORS } from '@yasser172/tec-ui';
import {
  isHubNavigation,
  redirectToHubPayment,
  createPaymentRecord,
  createU2APayment,
} from '@/lib/pi-payment';
import { CancelProButton } from '@/components/pro/CancelProButton';
import { readProState } from '@/lib/subscription/read-pro-state';

const ELITE_PRO = { id: 'elite_pro_monthly', name: 'Elite Pro (monthly)', price: 10 };

export default function ElitePro() {
  const [piReady, setPiReady] = useState(false);
  const [status, setStatus]   = useState<string>('');
  // One payment at a time. The ref is set synchronously, so a second tap in the same
  // tick is refused before any record exists (each record gets its own idempotency
  // key at the BFF, so two taps would otherwise be two payments). `busy` disables the
  // button for as long as this payment's own request runs.
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);

  // Reflect the real subscription (activated by commerce-service when a Pro payment
  // completes). Pro ONLY while the period is live — no auto-renewal / no downgrade job.
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [daysRemaining, setDaysRemaining] = useState<number | null>(null);
  useEffect(() => {
    fetch('/api/bff/subscription', { credentials: 'include', cache: 'no-store' })
      .then((r) => r.json()).catch(() => ({}))
      .then((j: Record<string, unknown>) => {
        // One reading, fail-closed — the same as the server's (TEC-AUDIT-0044).
        const st = readProState(j);
        setIsSubscribed(st.pro);
        // Renewal signal (Pi Pro is one-time, no auto-renewal) — commerce sends
        // daysRemaining; fall back to the period end. Drives a re-subscribe nudge.
        const days = st.daysRemaining;
        setDaysRemaining(days);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ((window as { __TEC_PI_READY?: boolean }).__TEC_PI_READY) setPiReady(true);
    const onReady = () => setPiReady(true);
    window.addEventListener('tec-pi-ready', onReady);
    return () => window.removeEventListener('tec-pi-ready', onReady);
  }, []);

  const handleSubscribe = async () => {
    if (inFlight.current) return;
    const { id, name, price } = ELITE_PRO;

    // ── ADR-007 guard — ALWAYS before touching window.Pi ──
    if (isHubNavigation() || !(window as { Pi?: unknown }).Pi || !piReady) {
      redirectToHubPayment({ amount: price, itemId: id, memo: name });   // Mode 1
      return;
    }

    // ── Mode 2: standalone Pi Browser payment ──
    inFlight.current = true;
    setBusy(true);
    try {
      setStatus('Creating payment…');
      const internalId = await createPaymentRecord(price, id, name);
      if (!internalId) { setStatus('Could not start payment.'); return; }

      setStatus('Awaiting Pi approval…');
      const result = await createU2APayment(price, name, { item_id: id, plan: 'PRO' }, internalId);
      setStatus(
        result.success ? `✅ Subscribed — txid ${result.txid}` :
        result.status === 'cancelled' ? 'Payment cancelled.' :
        `❌ ${result.message ?? 'Payment failed.'}`,
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  if (isSubscribed) {
    return (
      <div style={{ background: TEC_COLORS.surface, border: `1px solid ${TEC_COLORS.gold}55`, borderRadius: 16, padding: 20, marginTop: 24 }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: TEC_COLORS.gold }}>★ You&rsquo;re on Pro</div>
        <div style={{ fontSize: 12, color: TEC_COLORS.subtext, marginTop: 6 }}>
          Your subscription is active. Thanks for supporting TEC.
        </div>
        {typeof daysRemaining === 'number' && (
          <div style={{ fontSize: 12, fontWeight: daysRemaining <= 7 ? 700 : 600, color: daysRemaining <= 7 ? TEC_COLORS.gold : TEC_COLORS.subtext, marginTop: 8 }}>
            {daysRemaining <= 7 ? '⏳ ' : ''}Expires in {daysRemaining} day{daysRemaining === 1 ? '' : 's'}{daysRemaining <= 7 ? ' — re-subscribe to keep Pro (one-time monthly, no auto-renewal).' : '.'}
          </div>
        )}
        <CancelProButton />
      </div>
    );
  }

  return (
    <div style={{
      padding: 20, background: TEC_COLORS.surface, borderRadius: 14,
      border: `1px solid ${TEC_COLORS.gold}33`, maxWidth: 440,
    }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <h2 style={{ margin: 0, color: TEC_COLORS.gold, fontSize: 18 }}>Elite Pro</h2>
        <span style={{ color: TEC_COLORS.gold, fontWeight: 800 }}>π 10<span style={{ opacity: 0.6, fontSize: 12, fontWeight: 500 }}>/mo</span></span>
      </div>
      <p style={{ opacity: 0.75, fontSize: 13, margin: '8px 0 14px' }}>
        Support TEC with a monthly Pro subscription for Elite. One-time payment for 30
        days, no auto-renewal. Recognition stays free: Pro grants, raises or speeds up
        no recognition, which is earned from verified evidence only.
      </p>
      <button
        onClick={handleSubscribe}
        disabled={busy}
        aria-busy={busy}
        style={{
          background: `linear-gradient(135deg, ${TEC_COLORS.gold}, ${TEC_COLORS.goldDark})`,
          color: '#0a0800', border: 'none', borderRadius: 10,
          padding: '11px 20px', fontWeight: 700, cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.6 : 1,
        }}>
        Subscribe with Pi
      </button>
      <p style={{ opacity: 0.5, fontSize: 11, marginTop: 10 }}>Pi SDK: {piReady ? 'ready' : 'loading…'}</p>
      {status && <p style={{ marginTop: 8, fontSize: 13 }}>{status}</p>}
      <p style={{ opacity: 0.55, fontSize: 11.5, margin: '12px 0 0' }}>
        A printable certificate of a recognition you have earned is planned and not
        yet available. It will be listed here when it exists.
      </p>
    </div>
  );
}
