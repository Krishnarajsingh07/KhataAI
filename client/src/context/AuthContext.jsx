import { useCallback, useEffect, useState } from 'react';
import authService from '../services/authService';
import { AuthContext } from './auth-context';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // null = not yet checked, false = checked and not logged in
  // Only start in the loading state when there is a stored token to verify
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('token')));

  // On mount, verify stored token is still valid
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;
    authService
      .getMe()
      .then((res) => setUser(res.data.user))
      .catch(() => localStorage.removeItem('token'))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email, password) => {
    const res = await authService.login({ email, password });
    localStorage.setItem('token', res.data.token);
    setUser(res.data.user);
    return res.data;
  }, []);

  const verifyOtp = useCallback(async (phone, otp) => {
    const res = await authService.verifyOtp(phone, otp);
    if (res.data?.token && res.data?.user) {
      localStorage.setItem('token', res.data.token);
      setUser(res.data.user);
    }
    return res.data;
  }, []);

  const register = useCallback(async (name, email, phone, password) => {
    const res = await authService.register({ name, email, phone, password });
    localStorage.setItem('token', res.data.token);
    setUser(res.data.user);
    return res.data;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, verifyOtp, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
