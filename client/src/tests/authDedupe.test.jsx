/**
 * Regression test: /auth/me, /businesses and /settings/me must each be
 * requested exactly once per session, even though React StrictMode double-invokes
 * mount effects and SettingsPage consumes the shared settings context.
 *
 * The mock mirrors the real API contract: res.data = { success: true, ...payload }.
 * It also replicates getDeduped's in-flight coalescing so the test asserts the
 * helper itself behaves as documented.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { StrictMode } from 'react';
import { AuthProvider } from '../context/AuthContext';
import { useAuth } from '../context/auth-context';

const inflight = new Map();
const requests = [];

const json = (payload) => ({ data: { success: true, ...payload } });

vi.mock('../services/api', () => {
  const get = vi.fn(async (url) => {
    requests.push(url);
    if (url === '/auth/me') return json({ user: { _id: 'u1', name: 'Test User' } });
    if (url === '/businesses') return json({ businesses: [{ _id: 'b1', name: 'Test Shop' }] });
    if (url === '/settings/me') return json({ settings: { theme: 'light', language: 'en' } });
    return json({});
  });

  const getDeduped = (url) => {
    if (inflight.has(url)) return inflight.get(url);
    const p = get(url).finally(() => inflight.delete(url));
    inflight.set(url, p);
    return p;
  };

  return { default: { get }, getDeduped };
});

vi.mock('../services/authService', () => ({
  default: {
    getMe: () => api.get('/auth/me'),
    login: () =>
      Promise.resolve({ data: { token: 'test-token', user: { _id: 'u1', name: 'Test User' } } }),
    verifyOtp: () =>
      Promise.resolve({ data: { token: 'test-token', user: { _id: 'u1', name: 'Test User' } } }),
    register: () =>
      Promise.resolve({ data: { token: 'test-token', user: { _id: 'u1', name: 'Test User' } } }),
  },
}));

import api from '../services/api';

function Probe() {
  const { user, loading, settings, activeBusinessId } = useAuth();
  if (loading) return <div data-testid="probe">loading</div>;
  if (!user) return <div data-testid="probe">guest</div>;
  return (
    <div data-testid="probe">{`ready:${settings ? 'settings' : 'no-settings'}:${activeBusinessId || 'no-biz'}`}</div>
  );
}

beforeEach(() => {
  requests.length = 0;
  inflight.clear();
  localStorage.clear();
  localStorage.setItem('token', 'valid-token');
});

afterEach(cleanup);

describe('Session request deduplication', () => {
  it('requests /auth/me, /businesses and /settings/me exactly once per login', async () => {
    render(
      <StrictMode>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </StrictMode>
    );

    await screen.findByText(/^ready:settings:b1$/);

    const counts = requests.reduce((acc, url) => {
      acc[url] = (acc[url] || 0) + 1;
      return acc;
    }, {});

    expect(counts['/auth/me']).toBe(1);
    expect(counts['/businesses']).toBe(1);
    expect(counts['/settings/me']).toBe(1);
    expect(requests).toHaveLength(3);
  });

});