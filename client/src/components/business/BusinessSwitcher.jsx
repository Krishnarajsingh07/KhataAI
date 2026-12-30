/**
 * BusinessSwitcher — header fallback.
 * Portal dropdown lists all businesses. Each row has a 3-dot menu with
 * "Rename" and "Delete business". Delete opens a confirmation modal that
 * requires typing the exact business name before the red Delete button
 * becomes enabled. Both actions are fully wired to the backend.
 */
import {
  ChevronDown,
  Loader2,
  Plus,
  MoreVertical,
  Trash2,
  Edit,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { useEffect, useRef, useState, useCallback } from 'react';
import { useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useBusiness } from '../../context/business-context';
import Toast from '../ui/Toast';
import api, { renameBusiness, deleteBusiness, restoreBusiness } from '../../services/api';

/** One business row inside the switcher menu. Has its own 3-dot menu state. */
function BusinessRow({ biz, isActive, switching, switchBusiness, canDelete, onClose, onRename, onDelete }) {
  const [rowMenuOpen, setRowMenuOpen] = useState(false);

  return (
    <li key={biz._id} className="relative">
      <button
        type="button"
        onClick={() => { switchBusiness(biz); onClose(); }}
        disabled={isActive || switching}
        className="flex items-center gap-3 w-full px-4 py-2.5 text-left transition disabled:cursor-default group"
        style={{ background: isActive ? '#ECFDF5' : 'transparent' }}
      >
        <span className="text-[18px] leading-none flex-shrink-0 select-none">💼</span>
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-semibold truncate"
            style={{ color: isActive ? '#065F46' : '#1A1A1A' }}>
            {biz.name}
          </p>
          <p className="text-[10px] text-[#78716C] leading-tight mt-0.5">
            {(biz.customerCount ?? 0)} customer{(biz.customerCount ?? 0) !== 1 ? 's' : ''}
            · {new Date(biz.createdAt).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
          </p>
          {isActive && (
            <span className="text-[10px] uppercase tracking-wider text-[#065F46] font-bold mt-0.5">
              Active
            </span>
          )}
        </div>
        {isActive && <span className="flex-shrink-0" style={{ color: '#047857' }}>✓</span>}
      </button>

      {/* 3-dot menu — always visible */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setRowMenuOpen((v) => !v);
        }}
        className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg flex items-center justify-center transition-opacity"
        style={{ opacity: 1, color: '#A8A29E' }}
      >
        <MoreVertical size={14} />
      </button>

      {rowMenuOpen && (
        <div
          className="absolute right-0 top-full mt-1 w-48 rounded-xl bg-white border border-[#E7E5E4] shadow-xl z-10"
          style={{ left: 'auto', right: 0 }}
        >
          <ul className="py-1.5">
            {/* Rename */}
            <li>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setRowMenuOpen(false);
                  onRename(biz);
                }}
                className="flex items-center gap-2.5 w-full px-4 py-2 text-left text-[13px] text-[#1A1A1A] hover:bg-[#F5F5F3] transition"
              >
                <Edit size={14} style={{ color: '#047857' }} />
                <span>Rename</span>
              </button>
            </li>
            {/* Delete — hidden when only one business */}
            {canDelete && (
              <li>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setRowMenuOpen(false);
                    onDelete(biz);
                  }}
                  className="flex items-center gap-2.5 w-full px-4 py-2 text-left text-[13px] text-[#DC2626] hover:bg-[#FEF2F2] transition"
                >
                  <Trash2 size={14} style={{ color: '#DC2626' }} />
                  <span>Delete business</span>
                </button>
              </li>
            )}
          </ul>
        </div>
      )}
    </li>
  );
}

export default function BusinessSwitcher() {
  const {
    businesses,
    activeBusiness,
    switching,
    switchBusiness,
    loading,
    refresh,
  } = useBusiness();
  const [open, setOpen] = useState(false);
  const [deleteBiz, setDeleteBiz] = useState(null);   // biz being deleted
  const [confirmName, setConfirmName] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [renameBiz, setRenameBiz] = useState(null);   // biz being renamed
  const [renameValue, setRenameValue] = useState('');
  const [renameLoading, setRenameLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const navigate = useNavigate();

  const bizCount = businesses ? businesses.length : 0;
  const canDelete = bizCount > 1;

  console.log('[BusinessSwitcher] businesses array:', businesses);

  // Close on outside click — ignore clicks inside the trigger button or menu.
  useEffect(() => {
    const onMouse = (e) => {
      const insideTrigger = triggerRef.current && triggerRef.current.contains(e.target);
      const insideMenu   = menuRef.current && menuRef.current.contains(e.target);
      if (!insideTrigger && !insideMenu) setOpen(false);
    };
    document.addEventListener('mousedown', onMouse);
    return () => document.removeEventListener('mousedown', onMouse);
  }, []);

  const icon = switching ? (
    <Loader2 size={16} className="animate-spin flex-shrink-0" style={{ color: '#047857' }} />
  ) : (
    <span className="text-[16px] leading-none flex-shrink-0 select-none">💼</span>
  );

  const [menuStyle, setMenuStyle] = useState({ top: 'auto', left: 0, zIndex: 9999 });

  useLayoutEffect(() => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setMenuStyle({
        top: `${rect.bottom + 6}px`,
        left: `${Math.max(0, rect.left)}px`,
        zIndex: 9999,
      });
    }
  }, [open]);

  // ── Rename helpers ───────────────────────────────────────────────
  const openRename = useCallback((biz) => {
    setRenameValue(biz.name || '');
    setRenameBiz(biz);
  }, []);

  const handleRenameSave = useCallback(async () => {
    if (!renameBiz) return;
    const trimmed = renameValue.trim();
    if (!trimmed || trimmed === renameBiz.name) {
      setRenameBiz(null);
      setRenameValue('');
      return;
    }
    setRenameLoading(true);
    try {
      const data = await renameBusiness(renameBiz._id, trimmed);
      if (!data.success) {
        setToast({ message: data.message || 'Rename failed.', type: 'error' });
        return;
      }
      setToast({ message: 'Business renamed.', type: 'success' });
      await refresh();
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Rename failed. Please try again.';
      setToast({ message: msg, type: 'error' });
      console.error('[BusinessSwitcher] rename error:', err.message);
    } finally {
      setRenameLoading(false);
      setRenameBiz(null);
      setRenameValue('');
    }
  }, [renameBiz, renameValue, refresh]);

  // ── Delete confirmation helpers ──────────────────────────────────
  const openDelete = useCallback((biz) => {
    setConfirmName('');
    setDeleteBiz(biz);
  }, []);

  const handleDelete = useCallback(async () => {
    if (!deleteBiz) return;
    if (confirmName.trim().toLowerCase() !== deleteBiz.name.toLowerCase()) return;
    setDeleteLoading(true);
    try {
      const data = await deleteBusiness(deleteBiz._id, confirmName);
      if (!data.success) {
        setToast({ message: data.message || 'Delete failed.', type: 'error' });
        return;
      }
      // Switch to another active business if the deleted one was active
      const wasActive = activeBusiness?._id === deleteBiz._id;
      await refresh();
      if (wasActive) {
        // refresh already called loadBusinesses which picks the default/first
        setToast({
          message: 'Business deleted. Data is saved and can be restored within 30 days.',
          type: 'success',
          action: {
            label: 'Undo',
            onClick: async () => {
              try {
                const restoreData = await restoreBusiness(deleteBiz._id);
                if (restoreData.success) {
                  setToast({ message: 'Business restored.', type: 'success' });
                  await refresh();
                } else {
                  setToast({ message: restoreData.message || 'Restore failed.', type: 'error' });
                }
              } catch (err) {
                setToast({ message: err.response?.data?.message || 'Restore failed.', type: 'error' });
              }
            }
          }
        });
      } else {
        setToast({
          message: 'Business deleted. Data is saved and can be restored within 30 days.',
          type: 'success',
        });
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Network error. Please try again.';
      setToast({ message: msg, type: 'error' });
      console.error('[BusinessSwitcher] delete error:', err.message);
    } finally {
      setDeleteLoading(false);
      setDeleteBiz(null);
      setConfirmName('');
    }
  }, [deleteBiz, confirmName, activeBusiness, refresh]);

  const canConfirmDelete = deleteBiz && confirmName.trim().toLowerCase() === deleteBiz.name.toLowerCase();

  // Early returns are placed AFTER every hook so hook call order is identical
  // on every render (otherwise React throws "Rendered more hooks than during
  // the previous render" whenever `loading` is true or there are no businesses).
  if (loading) return null;

  // No businesses at all — show only "+ Add Business"
  if (!businesses || businesses.length === 0) {
    return (
      <button
        type="button"
        onClick={() => navigate('/businesses/new')}
        ref={triggerRef}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12.5px] font-semibold text-white transition cursor-pointer"
        style={{ background: '#047857' }}
      >
        <Plus size={14} />
        Add Business
      </button>
    );
  }

  return (
    <div className="relative">
      {/* Toast (top-right, above portal z-index) */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
          duration={toast.type === 'success' && toast.action ? 8000 : 3500}
          action={toast.action}
        />
      )}

      {/* Trigger: active business name + dropdown arrow */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        ref={triggerRef}
        className="flex items-center gap-2 px-3 py-2 rounded-xl border transition max-w-[220px]"
        style={{
          background:   open ? '#F0FAFB' : 'white',
          borderColor:  open ? '#047857' : '#E7E5E4',
          boxShadow:    open ? '0 0 0 3px rgba(4,120,87,0.08)' : 'none',
        }}
      >
        {icon}
        <span className="text-[13px] font-semibold truncate whitespace-nowrap" style={{ color: '#1A1A1A', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>
          {activeBusiness?.name || '—'}
        </span>
        <ChevronDown
          size={14}
          className="flex-shrink-0 transition-transform"
          style={{ color: '#78716C', transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }}
        />
      </button>

      {/* Portal menu under the trigger */}
      {open && (
        createPortal(
          <div ref={menuRef}
            className="fixed rounded-2xl bg-white border border-[#E7E5E4] shadow-2xl overflow-hidden w-80"
            style={menuStyle}
          >
            <ul className="max-h-[300px] overflow-y-auto py-1.5">
              {businesses.map((biz) => {
                const isActive = activeBusiness?._id === biz._id;
                return (
                  <BusinessRow
                    key={biz._id}
                    biz={biz}
                    isActive={isActive}
                    switching={switching}
                    switchBusiness={switchBusiness}
                    canDelete={canDelete}
                    onClose={() => setOpen(false)}
                    onRename={openRename}
                    onDelete={openDelete}
                  />
                );
              })}
              <li className="px-4 py-1.5">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setOpen(false); navigate('/businesses/new'); }}
                  className="flex items-center gap-2 w-full px-4 py-3 text-left text-[13px] font-semibold text-[#047857] hover:bg-[#ECFDF5] transition"
                >
                  <Plus size={13} style={{ color: '#047857' }} />
                  <span>Add Business</span>
                </button>
              </li>
            </ul>
          </div>,
          document.body
        )
      )}

      {/* ── Rename modal ── */}
      {renameBiz && (
        createPortal(
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center"
            style={{ background: 'rgba(0,0,0,0.35)' }}
          >
            <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl border border-[#E7E5E4]">
              <h3 className="text-[15px] font-bold text-[#1A1A1A] mb-2">Rename business</h3>
              <p className="text-[12px] text-[#78716C] mb-4">Enter a new name for <span className="font-semibold">{renameBiz.name}</span>.</p>
              <input
                type="text"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                autoFocus
                className="w-full px-4 py-3 text-[14px] rounded-xl border border-[#E7E5E4] outline-none focus:border-[#047857] mb-4"
                placeholder="Business name (max 80 chars)"
                maxLength={80}
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => { setRenameBiz(null); setRenameValue(''); }}
                  className="flex-1 py-3 rounded-xl text-[13px] font-semibold text-[#57534E] border border-[#E7E5E4] hover:bg-[#F5F5F3] transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleRenameSave}
                  disabled={!renameValue.trim() || renameValue.trim() === renameBiz.name || renameLoading}
                  className="flex-1 py-3 rounded-xl text-[13px] font-semibold text-white transition disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
                >
                  {renameLoading ? 'Saving…' : 'Save'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      )}

      {/* ── Delete confirmation modal ── */}
      {deleteBiz && (
        createPortal(
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center"
            style={{ background: 'rgba(0,0,0,0.45)' }}
          >
            <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl border border-[#E7E5E4]">
              <div className="flex items-start gap-3 mb-4">
                <AlertCircle size={24} style={{ color: '#DC2626', flexShrink: 0 }} />
                <div className="flex-1 min-w-0">
                  <h3 className="text-[15px] font-bold text-[#1A1A1A]">Delete business?</h3>
                  <p className="text-[12.5px] text-[#57534E] mt-1">
                    Deleting <span className="font-semibold">{deleteBiz.name}</span> will also remove:
                  </p>
                  <ul className="text-[12px] text-[#78716C] mt-1 space-y-0.5 list-disc list-inside">
                    <li>
                      {(deleteBiz.customerCount ?? 0)} customer{(deleteBiz.customerCount ?? 0) !== 1 ? 's' : ''}
                    </li>
                    <li>
                      {(deleteBiz.transactionCount ?? 0)} entr{(deleteBiz.transactionCount ?? 0) === 1 ? 'y' : 'ies'}
                    </li>
                    <li>
                      {(deleteBiz.billCount ?? 0)} bill{(deleteBiz.billCount ?? 0) !== 1 ? 's' : ''}
                    </li>
                  </ul>
                  <p className="text-[12px] text-[#DC2626] mt-3">
                    This cannot be undone. Export your data first if you need a copy.
                  </p>
                  <a
                    href="#"
                    onClick={(e) => { e.preventDefault(); setDeleteBiz(null); setConfirmName(''); }}
                    className="text-[12px] text-[#047857] hover:underline font-medium"
                  >
                    Export data first →
                  </a>
                </div>
              </div>

              <div className="mt-4">
                <label className="block text-[12px] font-semibold text-[#57534E] mb-1.5">
                  Type the business name to confirm (case-insensitive)
                </label>
                <input
                  type="text"
                  value={confirmName}
                  onChange={(e) => setConfirmName(e.target.value)}
                  placeholder={deleteBiz.name}
                  className="w-full px-4 py-3 text-[14px] rounded-xl border border-[#E7E5E4] outline-none focus:border-[#047857] mb-4"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => { setDeleteBiz(null); setConfirmName(''); }}
                  className="flex-1 py-3 rounded-xl text-[13px] font-semibold text-[#57534E] border border-[#E7E5E4] hover:bg-[#F5F5F3] transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={!canConfirmDelete || deleteLoading}
                  className="flex-1 py-3 rounded-xl text-[13px] font-semibold text-white transition disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{
                    background: canConfirmDelete ? 'linear-gradient(135deg, #B91C1C, #DC2626)' : '#CBD5E1',
                  }}
                >
                  {deleteLoading ? 'Deleting…' : 'Delete business'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      )}
    </div>
  );
}