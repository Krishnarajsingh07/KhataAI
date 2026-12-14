import { useCallback, useEffect, useMemo, useState } from 'react';
import documentService from '../../services/documentService';

const PAGE_SIZE = 12;

const toId = (value) => {
  if (!value) return null;
  if (typeof value === 'string') return value;
  return value._id || null;
};

/**
 * Loads the documents attached to a given context (customer / transaction /
 * bill / reminder). `loading` is derived from the last fetched key so no state
 * is set synchronously inside the effect.
 */
export default function useDocuments(context, active = true, documentType = '') {
  const customerId = toId(context?.customer);
  const transactionId = toId(context?.transaction);
  const billId = toId(context?.bill);
  const reminderId = toId(context?.reminder);

  const params = useMemo(() => {
    const next = {};
    if (customerId) next.customer = customerId;
    if (transactionId) next.transaction = transactionId;
    if (billId) next.bill = billId;
    if (reminderId) next.reminder = reminderId;
    if (documentType) next.documentType = documentType;
    return next;
  }, [billId, customerId, documentType, reminderId, transactionId]);

  const [documents, setDocuments] = useState([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [tick, setTick] = useState(0);
  const [fetchedKey, setFetchedKey] = useState(null);

  const requestKey = useMemo(() => `${JSON.stringify(params)}::${tick}`, [params, tick]);
  const loading = active && fetchedKey !== requestKey;

  useEffect(() => {
    if (!active) return undefined;
    let cancelled = false;

    documentService
      .getAll({ ...params, page: 1, limit: PAGE_SIZE })
      .then((res) => {
        if (cancelled) return;
        setDocuments(res.data.documents || []);
        setTotal(res.data.total || 0);
        setHasMore(Boolean(res.data.hasMore));
        setPage(1);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.response?.data?.message || 'load_failed');
      })
      .finally(() => {
        if (!cancelled) setFetchedKey(requestKey);
      });

    return () => { cancelled = true; };
  }, [active, params, requestKey]);

  const refresh = useCallback(() => {
    setTick((value) => value + 1);
  }, []);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const res = await documentService.getAll({ ...params, page: nextPage, limit: PAGE_SIZE });
      setDocuments((prev) => [...prev, ...(res.data.documents || [])]);
      setHasMore(Boolean(res.data.hasMore));
      setPage(nextPage);
    } catch (err) {
      setError(err.response?.data?.message || 'load_failed');
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, loadingMore, page, params]);

  const dropLocal = useCallback((id) => {
    setDocuments((prev) => prev.filter((doc) => (doc.id || doc._id) !== id));
    setTotal((value) => Math.max(0, value - 1));
  }, []);

  const addLocal = useCallback((doc) => {
    setDocuments((prev) => [doc, ...prev]);
    setTotal((value) => value + 1);
  }, []);

  return {
    documents,
    total,
    hasMore,
    loading,
    loadingMore,
    error,
    refresh,
    loadMore,
    dropLocal,
    addLocal,
  };
}

/**
 * Fetches a single document's bytes as an object URL (images only, used for
 * gallery thumbnails). Authenticated — there is no public document URL.
 */
export function useDocumentObjectUrl(id, enabled) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!id || !enabled) return undefined;
    let cancelled = false;
    let objectUrl = '';

    documentService
      .getBlob(id)
      .then((res) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(res.data);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id, enabled]);

  return { url, failed };
}
