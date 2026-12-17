/**
 * Phase 3 — financial utility unit tests.
 *
 * These tests guard the three functions that touch real money values:
 *   - formatINR      : number → ₹ string with Indian grouping
 *   - getBalanceBadge: balance → { status, label, bg, color, border }
 *   - validateTransactionForm: form object → { field: message } errors
 *
 * No mocks, no React rendering — pure logic tests that run in < 50 ms.
 */
import { describe, it, expect } from 'vitest';
import { formatINR, getBalanceBadge } from '../utils/transactions';
import { validateTransactionForm } from '../utils/validators';

// ─── formatINR ──────────────────────────────────────────────────────────────

describe('formatINR', () => {
  it('formats zero as ₹0', () => {
    expect(formatINR(0)).toBe('₹0');
  });

  it('formats integers without decimals', () => {
    expect(formatINR(1000)).toBe('₹1,000');
  });

  it('uses Indian lakh grouping for large amounts', () => {
    expect(formatINR(100000)).toBe('₹1,00,000');
  });

  it('formats decimal amounts with 2 decimal places', () => {
    expect(formatINR(1234.5)).toBe('₹1,234.50');
  });

  it('formats negative amounts with leading minus', () => {
    expect(formatINR(-500)).toBe('-₹500');
  });

  it('handles null/undefined gracefully (returns ₹0)', () => {
    expect(formatINR(null)).toBe('₹0');
    expect(formatINR(undefined)).toBe('₹0');
  });

  it('handles string numbers', () => {
    expect(formatINR('2500')).toBe('₹2,500');
  });
});

// ─── getBalanceBadge ────────────────────────────────────────────────────────

describe('getBalanceBadge', () => {
  it('returns "owes" status for positive balance', () => {
    const badge = getBalanceBadge(1500);
    expect(badge.status).toBe('owes');
    expect(badge.label).toContain('₹1,500');
    expect(badge.label).toContain('Owes');
  });

  it('returns "advance" status for negative balance', () => {
    const badge = getBalanceBadge(-300);
    expect(badge.status).toBe('advance');
    expect(badge.label).toContain('Advance');
    expect(badge.label).toContain('₹300');
  });

  it('returns "settled" status for zero', () => {
    const badge = getBalanceBadge(0);
    expect(badge.status).toBe('settled');
    expect(badge.label).toBe('Settled (₹0)');
  });

  it('returns CSS variable references, not raw hex', () => {
    const owes    = getBalanceBadge(100);
    const advance = getBalanceBadge(-100);
    // Ensures the token migration in Phase 4 stays intact
    expect(owes.bg).toContain('var(--');
    expect(advance.bg).toContain('var(--');
  });

  it('handles string balance input', () => {
    expect(getBalanceBadge('500').status).toBe('owes');
    expect(getBalanceBadge('-200').status).toBe('advance');
  });
});

// ─── validateTransactionForm ────────────────────────────────────────────────

describe('validateTransactionForm', () => {
  const validForm = {
    customerId: 'cust_123',
    type: 'credit',
    amount: '1000',
    transactionDate: '2024-01-15',
    description: '',
    notes: '',
  };

  it('returns no errors for a valid form', () => {
    expect(validateTransactionForm(validForm)).toEqual({});
  });

  it('requires customerId', () => {
    const errors = validateTransactionForm({ ...validForm, customerId: '' });
    expect(errors.customerId).toBeTruthy();
  });

  it('rejects an invalid transaction type', () => {
    const errors = validateTransactionForm({ ...validForm, type: 'unknown_type' });
    expect(errors.type).toBeTruthy();
  });

  it('requires amount > 0', () => {
    const zeroErrors = validateTransactionForm({ ...validForm, amount: '0' });
    expect(zeroErrors.amount).toBeTruthy();

    const negativeErrors = validateTransactionForm({ ...validForm, amount: '-50' });
    expect(negativeErrors.amount).toBeTruthy();
  });

  it('requires a transaction date', () => {
    const errors = validateTransactionForm({ ...validForm, transactionDate: '' });
    expect(errors.transactionDate).toBeTruthy();
  });

  it('allows all four valid transaction types', () => {
    for (const type of ['credit', 'payment', 'purchase', 'adjustment']) {
      const errors = validateTransactionForm({ ...validForm, type });
      expect(errors.type).toBeUndefined();
    }
  });

  it('rejects description over 300 characters', () => {
    const errors = validateTransactionForm({
      ...validForm,
      description: 'x'.repeat(301),
    });
    expect(errors.description).toBeTruthy();
  });

  it('allows description exactly at 300 characters', () => {
    const errors = validateTransactionForm({
      ...validForm,
      description: 'x'.repeat(300),
    });
    expect(errors.description).toBeUndefined();
  });
});
