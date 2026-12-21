import { useCallback, useEffect, useState } from 'react';
import authService from '../services/authService';
import { AuthContext } from './auth-context';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // null = not yet checked, false = checked and not logged in
  // Only start in the loading state when there is a stored token to verify
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('token')));

  // ─── Business state ──────────────────────────────────────────────
  const [businesses, setBusinesses] = useState([]);   // user's business list
  const [activeBusinessId, setActiveBusinessId] = useState(''); // currently selected
  const [loadingBusinesses, setLoadingBusinesses] = useState(false);

  // On mount, verify stored token is still valid
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;
    
    // Clear ALL state when starting fresh on mount
    setUser(null);
    setActiveBusinessId('');
    setBusinesses([]);
    
    authService
      .getMe()
      .then((res) => {
        setUser(res.data.user);
        // Clear stale business ID; we'll fetch the correct one below
        localStorage.removeItem('activeBizId');
        // Fetch user's businesses after getting user info
        fetchBusinesses();
      })
      .catch(() => localStorage.removeItem('token'))
      .finally(() => setLoading(false));
  }, []);

  // Fetch the current user's businesses from the backend
  const fetchBusinesses = async () => {
    if (!user || user.loading) return;
    setLoadingBusinesses(true);
    try {
      const res = await api.get('/businesses');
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
  };

  // Clear all business state on logout
  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('activeBizId');
    localStorage.removeItem('selectedBusiness');
    setUser(null);
    setBusinesses([]);
    setActiveBusinessId('');
  }, []);

  // Login: set token, fetch businesses
  const login = useCallback(async (email, password) => {
    const res = await authService.login({ email, password });
    localStorage.setItem('token', res.data.token);
    setUser(res.data.user);
    await fetchBusinesses(); // <-- fetch and resolve active business
    return res.data;
  }, [fetchBusinesses]);

  const verifyOtp = useCallback(async (phone, otp) => {
    const res = await authService.verifyOtp(phone, otp);
    if (res.data?.token && res.data?.user) {
      localStorage.setItem('token', res.data.token);
      setUser(res.data.user);
      await fetchBusinesses();
    }
    return res.data;
  }, [fetchBusinesses]);

  const register = useCallback(async (name, email, phone, password) => {
    const res = await authService.register({ name, email, phone, password });
    localStorage.setItem('token', res.data.token);
    setUser(res.data.user);
    await fetchBusinesses();
    return res.data;
  }, [fetchBusinesses]);

  return (
    <AuthContext.Provider value={{ user, loading, businesses, activeBusinessId, businesses, loadingBusinesses, login, verifyOtp, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
