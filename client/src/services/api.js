import axios from 'axios';

// API base URL comes from the environment so the same build works against any
// backend. On the host (Vercel) set VITE_API_URL to the deployed API, e.g.
//   VITE_API_URL=https://khataai-api.onrender.com/api
// Locally it falls back to the dev backend.
const rawApiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').trim().replace(/\/+$/, '');
const API_BASE_URL = rawApiUrl.endsWith('/api') ? rawApiUrl : `${rawApiUrl}/api`;

if (import.meta.env.PROD && !import.meta.env.VITE_API_URL) {
  // Loud, actionable signal instead of a silent failure against localhost.
  console.error(
    '[KhataAI] VITE_API_URL is not set for this production build. API requests ' +
    'will fall back to http://localhost:5000/api and fail. Set VITE_API_URL in ' +
    'the frontend project settings before deploying.'
  );
}

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 60000, // Issue 1: survive Render free-tier cold starts (30-60 s)
});

// Issue 1: fire custom events so useColdStart can detect slow requests
api.interceptors.request.use((config) => {
  window.dispatchEvent(new CustomEvent('api:request:start'));
  return config;
});

// Attach JWT token + active business to every request if available.
// The `x-business-id` header lets the backend scope each request to the
// currently selected business, so shop and tractor data can never mix.
api.interceptors.request.use(async (config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  // CRITICAL: Only attach businessId if it belongs to the current user.
  // We cannot verify ownership here (no API call), so we only attach
  // it if it looks like a valid MongoDB ObjectId format. The backend
  // 403 handler will clear invalid/foreign business IDs.
  const businessId = localStorage.getItem('activeBizId');
  if (businessId && /^[0-9a-fA-F]{24}$/.test(businessId)) {
    config.headers['x-business-id'] = businessId;
  } else {
    // Clear invalid business ID from localStorage
    localStorage.removeItem('activeBizId');
  }
  return config;
});

// Global response error handler
api.interceptors.response.use(
  (response) => {
    window.dispatchEvent(new CustomEvent('api:request:end')); // Issue 1
    // Safe 304 Not Modified handling: ensure response.data is always an object
    // so consumers (e.g. authService.getMe().data.user) never crash on empty bodies.
    if (response.status === 304 && response.data == null) {
      response.data = {};
    }
    return response;
  },
  (error) => {
    window.dispatchEvent(new CustomEvent('api:request:end')); // Issue 1
    if (error.response?.status === 401) {
      // Clear stale token; AuthContext will redirect to /login
      localStorage.removeItem('token');
    }
    return Promise.reject(error);
  }
);

export default api;

// ── Business API helpers ──────────────────────────────────────────────
export async function renameBusiness(id, name) {
  const res = await api.put(`/businesses/${id}`, { name });
  return res.data;
}

export async function deleteBusiness(id, confirmName) {
  const res = await api.delete(`/businesses/${id}`, { data: { confirmName } });
  return res.data;
}

export async function restoreBusiness(id) {
  const res = await api.patch(`/businesses/${id}/restore`);
  return res.data;
}

export async function fetchDeletedBusinesses() {
  const res = await api.get('/businesses/deleted');
  return res.data;
}

// ── In-flight GET deduplication ───────────────────────────────────────

// ── In-flight GET deduplication ──────────────────────────────────────────────
// When the same GET URL+params is requested while a previous identical request
// is still in-flight (e.g. React StrictMode double-invoke, or the same endpoint
// called from multiple components on the same render cycle) we return the
// already-pending promise instead of issuing a second network request.
//
// Only GET requests are deduplicated — mutations (POST/PUT/PATCH/DELETE) are
// never coalesced because they have side effects.
//
// The map entry is removed as soon as the request settles (success or error) so
// subsequent independent calls always issue a fresh request.
const _inflight = new Map();

export function getDeduped(url, config = {}) {
  const key = url + JSON.stringify(config.params || {});
  if (_inflight.has(key)) return _inflight.get(key);
  const p = api.get(url, config).finally(() => _inflight.delete(key));
  _inflight.set(key, p);
  return p;
}
