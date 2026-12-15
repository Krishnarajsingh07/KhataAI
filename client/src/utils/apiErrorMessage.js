/**
 * Turns an axios error into a message a shopkeeper can act on.
 *
 * Used wherever a failed request would otherwise leave a dropdown, list or
 * panel silently empty — the real reason (expired session, wrong business,
 * server unreachable, or the API's own message) is always shown instead.
 */
const apiErrorMessage = (err, fallback) => {
  const status = err?.response?.status;
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return 'Access denied. This record belongs to another business.';
  if (status === 400 && err?.response?.data?.message) return err.response.data.message;
  if (err?.response?.data?.message) return err.response.data.message;
  if (err?.request && !err?.response) {
    return 'Cannot reach the server. Check your internet connection (or the API URL configured for this build) and retry.';
  }
  return fallback;
};

export default apiErrorMessage;
