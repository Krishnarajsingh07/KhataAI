/**
 * BusinessContext — manages the active business across the app.
 *
 * Active business ID is persisted in localStorage (key: 'activeBizId').
 * On load, the stored ID is validated against the backend before being used.
 * If invalid or missing, the first active business is used automatically.
 *
 * Data isolation: every consumer of this context reads `activeBusiness._id`
 * and passes it to API calls as a `businessId` query param so each module
 * loads only that business's records.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import api, { getDeduped } from '../services/api';
import {
  modulesForType,
  terminologyForType,
  billTypeForBusinessType,
  businessTypeKind,
  resolveBusinessType,
} from '../config/businessModules';
import { BusinessContext } from './business-context';

const STORAGE_KEY = 'activeBizId';

export function BusinessProvider({ children }) {
  const [businesses,      setBusinesses]      = useState([]);
  const [activeBusiness,  setActiveBusiness]  = useState(null);
  const [loading,         setLoading]         = useState(true);
  // Incremented on every switch so consumers can key their data-loading effects
  // and drop any state cached from the previous business.
  const [version,         setVersion]         = useState(0);
  // `switching` is true during the brief moment after selecting a new business
  // so all pages can clear their data before reloading
  const [switching,       setSwitching]       = useState(false);

  // ── Load businesses on mount (also called after creating a new one) ──
  const loadBusinesses = useCallback(async (signal) => {
    try {
      // Deduped: React StrictMode remounts this effect and several components
      // can request the list on the same tick — coalesce to one network call.
      const res = await getDeduped('/businesses');
      if (signal?.aborted) return;
      const list = res.data?.businesses || [];
      setBusinesses(list);

      if (list.length === 0) {
        setActiveBusiness(null);
        setLoading(false);
        return;
      }

      // Try to restore the last active business
      const storedId = localStorage.getItem(STORAGE_KEY);
      let resolved = null;

      if (storedId) {
        try {
          const vRes = await getDeduped(`/businesses/validate/${storedId}`);
          if (signal?.aborted) return;
          resolved = vRes.data?.business || null;
        } catch {
          resolved = null;
        }
      }

      // Fall back to default or first
      if (!resolved) {
        resolved = list.find((b) => b.isDefault) || list[0];
      }

      setActiveBusiness(resolved);
      if (resolved) localStorage.setItem(STORAGE_KEY, resolved._id);
      setVersion((v) => v + 1);
    } catch {
      if (signal?.aborted) return;
      setBusinesses([]);
      setActiveBusiness(null);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    loadBusinesses(ctrl.signal);
    return () => ctrl.abort();
  }, [loadBusinesses]);

  // ── Switch to a different business ──
  const switchBusiness = useCallback(async (business) => {
    if (!business?._id) return;
    if (activeBusiness?._id === business._id) return;

    setSwitching(true);
    setActiveBusiness(business);
    setVersion((v) => v + 1);
    localStorage.setItem(STORAGE_KEY, business._id);

    // Tell the backend this is the user's active/default business
    try { await api.patch(`/businesses/${business._id}/set-default`); } catch { /* non-critical */ }

    // Brief delay so consumers can clear stale data before re-fetching
    await new Promise((r) => setTimeout(r, 150));
    setSwitching(false);
  }, [activeBusiness]);

  // ── Refresh the businesses list (after edit / deactivate) ──
  const refresh = useCallback(() => loadBusinesses(), [loadBusinesses]);

  // ── After creating a new business, optionally switch to it ──
  const addAndSwitch = useCallback(async (newBusiness) => {
    setBusinesses((prev) => [...prev, newBusiness]);
    await switchBusiness(newBusiness);
    // Re-fetch from the shared backend so all devices logged into the same
    // account see a consistent business list (not stale local state).
    await refresh();
  }, [switchBusiness, refresh]);

  // ── Derived business-type config (modules + terminology) ──
  const businessType = activeBusiness ? resolveBusinessType(activeBusiness) : null;
  const modules = useMemo(
    () => (businessType ? modulesForType(businessType) : null),
    [businessType]
  );
  const terminology = useMemo(() => terminologyForType(businessType || undefined), [businessType]);
  const isTractor = businessType ? businessTypeKind(businessType) === 'tractor' : false;
  const billType = businessType ? billTypeForBusinessType(businessType) : null;

  return (
    <BusinessContext.Provider value={{
      businesses,
      activeBusiness,
      activeBusinessId: activeBusiness?._id || null,
      businessType,
      modules,
      terminology,
      isTractor,
      billType,
      version,
      loading,
      switching,
      switchBusiness,
      addAndSwitch,
      refresh,
    }}>
      {children}
    </BusinessContext.Provider>
  );
}
