/**
 * BusinessSwitcher — simple header fallback.
 * Renders a portal dropdown under the button with getBoundingClientRect(),
 * lists all businesses, marks the active one, and ends with "+ Add Business".
 * Closes on outside click using a mousedown handler that ignores clicks
 * inside the button and the menu.
 */
import { ChevronDown, Loader2, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useBusiness } from '../../context/business-context';

export default function BusinessSwitcher() {
  const { businesses, activeBusiness, switching, switchBusiness, loading } = useBusiness();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const navigate = useNavigate();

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

  const icon = switching ? (
    <Loader2 size={16} className="animate-spin flex-shrink-0" style={{ color: '#047857' }} />
  ) : (
    <span className="text-[16px] leading-none flex-shrink-0 select-none">💼</span>
  );

  // Position the menu under the trigger button using getBoundingClientRect().
  let menuStyle = {
    top: 'auto',
    left: 0,
    zIndex: 9999,
  };
  if (triggerRef.current) {
    const rect = triggerRef.current.getBoundingClientRect();
    menuStyle.top = `${rect.bottom + 6}px`;
    menuStyle.left = `${Math.max(0, rect.left)}px`;
  }

  return (
    <div className="relative">
      {/* Trigger: active business name + "+ Add Business" next to it */}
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
        <span className="text-[13px] font-semibold truncate whitespace-nowrap" style={{ color: '#1A1A1A', maxWidth: 130, overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>
          {activeBusiness?.name || '—'}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigate('/businesses/new');
          }}
          className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[12px] font-semibold text-[#047857] hover:bg-[#ECFDF5] transition whitespace-nowrap"
          style={{ marginLeft: -4 }}
        >
          <Plus size={12} />
          <span style={{ marginLeft: 2 }}>Add</span>
        </button>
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
            className="fixed rounded-2xl bg-white border border-[#E7E5E4] shadow-2xl overflow-hidden w-72"
            style={menuStyle}
          >
            <ul className="max-h-[300px] overflow-y-auto py-1.5">
              {businesses.map((biz) => {
                const isActive = activeBusiness?._id === biz._id;
                return (
                  <li key={biz._id}>
                    <button
                      type="button"
                      onClick={() => { switchBusiness(biz); setOpen(false); }}
                      disabled={isActive || switching}
                      className="flex items-center gap-3 w-full px-4 py-2.5 text-left transition disabled:cursor-default"
                      style={{ background: isActive ? '#ECFDF5' : 'transparent' }}
                    >
                      <span className="text-[18px] leading-none flex-shrink-0 select-none">💼</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-semibold truncate"
                          style={{ color: isActive ? '#065F46' : '#1A1A1A' }}>
                          {biz.name}
                        </p>
                        <p className="text-[10px] text-[#78716C] leading-tight mt-0.5">
                          {biz.customerCount} customer{biz.customerCount !== 1 ? 's' : ''}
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
                  </li>
                );
              })}
              <li className="px-4 py-1.5">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setOpen(false); navigate('/businesses/new'); }}
                  className="flex items-center gap-2 w-full px-4 py-3 text-left text-[13px] font-semibold text-[#047857] hover:bg-[#ECFDF5] transition"
                >
                  <Plus size={13} style={{ color: '#047857' }} />
                  <span>+ Add Business</span>
                </button>
              </li>
            </ul>
          </div>,
          document.body
        )
      )}
    </div>
  );
}
