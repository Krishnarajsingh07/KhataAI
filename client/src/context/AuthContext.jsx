import { useCallback, useEffect, useRef, useState } from 'react';
import authService from '../services/authService';
import { getDeduped } from '../services/api';
import { AuthContext } from './auth-context';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState(null);
  // null = not yet checked, false = checked and not logged in
  // Only start in the loading state when there is a stored token to verify
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('token')));

  // ─── Business state ──────────────────────────────────────────────
  const [businesses, setBusinesses] = useState([]);   // user's business list
  const [activeBusinessId, setActiveBusinessId] = useState(''); // currently selected
  const [loadingBusinesses, setLoadingBusinesses] = useState(false);

  // StrictMode (and dev remounts) re-run mount effects. This ref guarantees the
  // session bootstrap runs once per provider instance so /auth/me, /businesses
  // and /settings/me are each requested exactly once per login, never twice.
  const bootstrappedRef = useRef(false);

  // Fetch settings from /settings/me (shared by every consumer via context)
  const fetchSettings = useCallback(async () => {
    try {
      const res = await getDeduped('/settings/me');
      if (res.data?.success) {
        setSettings(res.data.settings);
      }
    } catch (err) {
      console.error('Failed to fetch settings:', err);
    }
  }, []);

  // Fetch the current user's businesses from the backend and resolve the
  // active business from the user's own list (never a stale localStorage ID).
  const fetchBusinesses = useCallback(async () => {
    setLoadingBusinesses(true);
    try {
      const res = await getDeduped('/businesses');
      const userBizs = res.data?.businesses || [];
      setBusinesses(userBizs);

      // Resolve active business:
      // - If stored activeBizId is in this user's list, use it
      // - Otherwise, use the first business in the list (or '' if none)
      const storedBizId = localStorage.getItem('activeBizId');
      const validId = userBizs.find((b) => b._id === storedBizId);
      if (validId) {
        setActiveBusinessId(validId._id);
        localStorage.setItem('activeBizId', validId._id);
      } else if (userBizs.length > 0) {
        // No valid stored ID; use the first business
        setActiveBusinessId(userBizs[0]._id);
        localStorage.setItem('activeBizId', userBizs[0]._id);
      } else {
        // No businesses at all — will show "create business" step
        setActiveBusinessId('');
        localStorage.removeItem('activeBizId');
      }
    } catch (err) {
      console.error('Failed to fetch businesses:', err);
    } finally {
      setLoadingBusinesses(false);
    }
  }, []);

  // Single session bootstrap: verify the token, load the user, then load
  // businesses + settings in parallel. Callers that already know the user
  // (login / OTP / register) pass it in to avoid a redundant /auth/me call.
  const bootstrap = useCallback(async (knownUser = null) => {
    if (bootstrappedRef.current) return;
    bootstrappedRef.current = true;

    const token = localStorage.getItem('token');
    if (!token) {
      setLoading(false);
      return;
    }

    try {
      const me = knownUser || (await authService.getMe()).data.user;
      setUser(me);
      // Clear stale business ID; we'll resolve the correct one below
      localStorage.removeItem('activeBizId');

      // Parallel fetch for businesses and settings
      await Promise.all([fetchBusinesses(), fetchSettings()]);
    } catch {
      // Invalid/expired token: fall through to the logout path
      localStorage.removeItem('token');
      setUser(null);
      setSettings(null);
    } finally {
      setLoading(false);
    }
  }, [fetchBusinesses, fetchSettings]);

  // On mount, verify stored token is still valid (once, not per StrictMode pass).
  // bootstrap() performs network I/O plus session state updates; it is guarded by
  // bootstrappedRef, so the effect does not cause a synchronous render cascade.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    bootstrap();
  }, [bootstrap]);

  // Clear all business state on logout
  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('activeBizId');
    localStorage.removeItem('selectedBusiness');
    setUser(null);
    setSettings(null);
    setBusinesses([]);
    setActiveBusinessId('');
    bootstrappedRef.current = false;
  }, []);

  // Login: set token, fetch businesses & settings (no /auth/me re-check)
  const login = useCallback(async (email, password) => {
    const res = await authService.login({ email, password });
    localStorage.setItem('token', res.data.token);
    // Reset bootstrap guard so the stored session can be re-validated with the
    // new token (the mount effect ran bootstrap() before a token existed).
    bootstrappedRef.current = false;
    await bootstrap(res.data.user);
    return res.data;
  }, [bootstrap]);

  const verifyOtp = useCallback(async (phone, otp) => {
    const res = await authService.verifyOtp(phone, otp);
    if (res.data?.token && res.data?.user) {
      localStorage.setItem('token', res.data.token);
      bootstrappedRef.current = false;
      await bootstrap(res.data.user);
    }
    return res.data;
  }, [bootstrap]);

  const register = useCallback(async (name, email, phone, password) => {
    const res = await authService.register({ name, email, phone, password });
    localStorage.setItem('token', res.data.token);
    bootstrappedRef.current = false;
    await bootstrap(res.data.user);
    return res.data;
  }, [bootstrap]);

  return (
    <AuthContext.Provider value={{ 
      user, 
      settings,
      loading, 
      businesses, 
      activeBusinessId, 
      loadingBusinesses, 
      login, 
      verifyOtp, 
      register, 
      googleLogin: async (credential) => {
        const res = await authService.googleLogin(credential);
        if (res.data?.token && res.data?.user) {
          localStorage.setItem('token', res.data.token);
          bootstrappedRef.current = false;
          await bootstrap(res.data.user);
        }
        return res.data;
      },
      logout,
      refreshSettings: fetchSettings,
      refreshBusinesses: fetchBusinesses
    }}>
      {children}
    </AuthContext.Provider>
  );
}