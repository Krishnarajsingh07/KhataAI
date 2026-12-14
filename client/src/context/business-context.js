import { createContext, useContext } from 'react';

export const BusinessContext = createContext(null);

/**
 * Access the active business + derived module/terminology config.
 * Returns { businesses, activeBusiness, activeBusinessId, businessType, modules,
 * terminology, isTractor, billType, version, loading, switching, switchBusiness,
 * addAndSwitch, refresh }.
 */
export function useBusiness() {
  const ctx = useContext(BusinessContext);
  if (!ctx) throw new Error('useBusiness must be used inside BusinessProvider');
  return ctx;
}
