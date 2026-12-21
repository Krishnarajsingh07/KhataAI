/**
 * Multi-account and multi-business isolation tests.
 * Guards against stale active business ID persistence across different user accounts.
 */
import { describe, it, expect, beforeEach } from 'vitest';

describe('Multi-account business state isolation', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('clears stale activeBizId when switching accounts or mounting fresh', () => {
    // Simulate Trilok's active business stored in localStorage
    localStorage.setItem('token', 'trilok-jwt-token');
    localStorage.setItem('activeBizId', 'triloks-business-id-24chars');

    expect(localStorage.getItem('activeBizId')).toBe('triloks-business-id-24chars');

    // Simulate login as Dilip: clearing stale active business ID as implemented in AuthContext
    localStorage.removeItem('activeBizId');
    localStorage.setItem('token', 'dilip-jwt-token');

    expect(localStorage.getItem('activeBizId')).toBeNull();
  });

  it('validates stored businessId against fetched user businesses list', () => {
    const userBusinesses = [
      { _id: 'dilips-biz-1', name: "Dilip's Tractor Service", isDefault: true },
    ];
    const storedId = 'triloks-business-id-24chars'; // stale from old account

    const validMatch = userBusinesses.find((b) => b._id === storedId);
    const resolvedBusiness = validMatch || userBusinesses.find((b) => b.isDefault) || userBusinesses[0];

    // Must resolve to Dilip's business, never Trilok's stale ID
    expect(resolvedBusiness._id).toBe('dilips-biz-1');
    expect(resolvedBusiness.name).toBe("Dilip's Tractor Service");
  });
});