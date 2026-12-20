/**
 * Elite sells one thing: Pro, a monthly subscription that is this app's own (commerce
 * activates it from `source: elite`). Recognition itself is never sold (C-127), and the
 * page still says so. The buy follows ADR-007: in the Hub, or without Pi ready, the
 * payment goes to the Hub (Mode 1); only a ready standalone Pi Browser pays here (Mode 2).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { createElement } from 'react';

const pay = vi.hoisted(() => ({
  isHubNavigation:      vi.fn(() => false),
  redirectToHubPayment: vi.fn(),
  createPaymentRecord:  vi.fn(async () => 'pay-1'),
  createU2APayment:     vi.fn(async () => ({ success: true, txid: 'tx-1' })),
}));
vi.mock('@/lib/pi-payment', () => pay);

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

const subscription = (body: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })));

beforeEach(() => {
  vi.clearAllMocks();
  pay.isHubNavigation.mockReturnValue(false);
  (window as { Pi?: unknown }).Pi = {};
  (window as { __TEC_PI_READY?: boolean }).__TEC_PI_READY = true;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  delete (window as { Pi?: unknown }).Pi;
  delete (window as { __TEC_PI_READY?: boolean }).__TEC_PI_READY;
});

async function mount() {
  const { default: ElitePro } = await import('@/app/app/components/ElitePro');
  render(createElement(ElitePro));
  await flush();
}

describe('Elite Pro', () => {
  it('a Free user sees the Pro offer, and that recognition stays free', async () => {
    subscription({ success: true, data: { subscription: { plan: 'FREE' } } });
    await mount();
    expect(screen.getByRole('button', { name: 'Subscribe with Pi' })).toBeTruthy();
    expect(screen.getByText(/recognition stays free/i)).toBeTruthy();
  });

  it('in a ready standalone Pi Browser it pays here, as elite_pro_monthly with plan PRO', async () => {
    subscription({ success: true, data: { subscription: { plan: 'FREE' } } });
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Subscribe with Pi' }));
    await flush();
    expect(pay.createPaymentRecord).toHaveBeenCalledWith(10, 'elite_pro_monthly', 'Elite Pro (monthly)');
    expect(pay.createU2APayment).toHaveBeenCalledWith(
      10, 'Elite Pro (monthly)', { item_id: 'elite_pro_monthly', plan: 'PRO' }, 'pay-1',
    );
    expect(pay.redirectToHubPayment).not.toHaveBeenCalled();
    expect(screen.getByText(/Subscribed/)).toBeTruthy();
  });

  it('inside the Hub it never touches window.Pi — the Hub takes the payment (ADR-007)', async () => {
    subscription({ success: true, data: { subscription: { plan: 'FREE' } } });
    pay.isHubNavigation.mockReturnValue(true);
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Subscribe with Pi' }));
    await flush();
    expect(pay.redirectToHubPayment).toHaveBeenCalledWith({ amount: 10, itemId: 'elite_pro_monthly', memo: 'Elite Pro (monthly)' });
    expect(pay.createU2APayment).not.toHaveBeenCalled();
  });

  it('a live Pro shows "You\'re on Pro" and no second buy button', async () => {
    subscription({ success: true, data: { subscription: {
      plan: 'PRO', isActive: true, isExpired: false,
      current_period_end: new Date(Date.now() + 20 * 86_400_000).toISOString(),
    } } });
    await mount();
    expect(screen.getByText(/on Pro/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Subscribe with Pi' })).toBeNull();
  });
});
