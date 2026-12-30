import {
  BarChart3,
  BellRing,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  FileText,
  Handshake,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic,
  Package,
  Phone,
  Send,
  Settings,
  Sparkles,
  Tractor,
  User,
  Users,
  X
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import NotificationBell from '../components/notifications/NotificationBell';
import BusinessSwitcher from '../components/business/BusinessSwitcher';
import BottomTabBar from '../components/layout/BottomTabBar';
import LanguageSwitcher from '../i18n/LanguageSwitcher';
import ServerHealthIndicator from '../components/ServerHealthIndicator';
import { useTranslation } from '../i18n/language-context';
import { useAuth } from '../context/auth-context';
import { useBusiness } from '../context/business-context';

function SidebarLogo() {
  return (
    <div className="flex items-center gap-2.5">
      <div
        className="w-8 h-8 rounded-xl flex items-center justify-center font-black text-white flex-shrink-0"
        style={{
          background: 'linear-gradient(150deg, #6366F1, #312E81)',
          fontSize: 14,
          boxShadow:
            'inset 0 1px 0 rgba(255,255,255,0.4), 0 8px 16px -6px rgba(79,70,229,0.95)',
        }}
      >
        K
      </div>
      <span className="font-bold text-[15px] text-white tracking-tight">
        Khata <span style={{ color: '#D4A574' }}>AI</span>
      </span>
    </div>
  );
}

function ProfileDropdown({ onClose }) {
  const { user, logout } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const ref = useRef(null);

  useEffect(() => {
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    };
    const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);

  const go = (path) => { navigate(path); onClose(); };
  const handleLogout = () => { logout(); navigate('/login', { replace: true }); };

  const initials = user?.name?.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';

  const dropdown = (
    <div
      ref={ref}
      className="fixed right-0 top-full mt-2 w-72 rounded-2xl bg-white shadow-2xl overflow-hidden"
      style={{ border: '1px solid #E6E7F4', zIndex: 9999 }}
    >
      <div className="px-4 py-4" style={{ background: '#F8F9FE', borderBottom: '1px solid #EEF0FA' }}>
        <div className="flex items-center gap-3">
          <div
            className="w-11 h-11 rounded-full flex items-center justify-center font-bold text-[15px] text-white flex-shrink-0"
            style={{
              background: 'linear-gradient(150deg, #4F46E5, #312E81)',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.35), 0 8px 16px -8px rgba(79,70,229,0.95)',
            }}
          >
            {initials}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-bold truncate" style={{ color: '#1A1A1A' }}>
              {user?.name || '—'}
            </p>
            <p className="text-[12px] truncate" style={{ color: '#78716C' }}>
              {user?.email || '—'}
            </p>
            {user?.phone && (
              <p className="text-[12px]" style={{ color: '#A8A29E' }}>
                +91 {user.phone}
              </p>
            )}
          </div>
        </div>
        {user?.business?.businessName && (
          <div
            className="mt-2.5 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg"
            style={{ background: '#ECFDF5' }}
          >
            <Building2 size={12} style={{ color: '#047857' }} />
            <span className="text-[12px] font-semibold truncate" style={{ color: '#065F46' }}>
              {user.business.businessName}
            </span>
          </div>
        )}
      </div>
      <div className="py-1.5">
        {[
          { icon: User, label: t('settings.myProfile') || 'My Profile', path: '/settings', tab: 'profile' },
          { icon: Settings, label: t('settings.accountSettings') || 'Account Settings', path: '/settings', tab: 'security' },
          { icon: Building2, label: t('settings.businessSettings') || 'Business Settings', path: '/settings', tab: 'business' },
        ].map(({ icon: Icon, label, path }) => (
          <button
            key={label}
            type="button"
            onClick={() => go(path)}
            className="flex items-center gap-3 w-full px-4 py-2.5 text-left text-[13.5px] font-medium transition"
            style={{ color: '#374151' }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#F5F6FD'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
          >
            <Icon size={16} style={{ color: '#6B7280' }} />
            {label}
          </button>
        ))}
      </div>
      <div style={{ borderTop: '1px solid #EEF0FA' }} className="py-1.5">
        <button
          type="button"
          onClick={handleLogout}
          className="flex items-center gap-3 w-full px-4 py-2.5 text-left text-[13.5px] font-medium transition"
          style={{ color: '#DC2626' }}
          onMouseEnter={(e) => { e.currentTarget.style.background = '#FEF2F2'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
        >
          <LogOut size={16} />
          {t('common.signOut') || 'Sign Out'}
        </button>
      </div>
    </div>
  );
  return createPortal(dropdown, document.body);
}

const NAV_GROUPS = [
  { key: 'khata', label: 'Khata', items: [
    { icon: Users, labelKey: 'nav.customers', path: '/customers', module: 'customers' },
    { icon: BookOpen, labelKey: 'nav.transactions', path: '/transactions', module: 'transactions' },
  ]},
  { key: 'billing', label: 'Billing', items: [
    { icon: FileText, labelKey: 'nav.billing', path: '/billing', module: 'billing', termKey: 'billing' },
    { icon: CreditCard, labelKey: 'nav.payments', path: '/payments', module: 'payments' },
    { icon: Handshake, labelKey: 'nav.paymentPromises', path: '/payment-promises', module: 'paymentPromises' },
    { icon: BellRing, labelKey: 'nav.reminders', path: '/reminders', module: 'reminders' },
  ]},
  { key: 'ai', label: 'AI Assistant', items: [
    { icon: Sparkles, labelKey: 'nav.aiAssistant', path: '/assistant', module: 'assistant' },
    { icon: Mic, labelKey: 'nav.voiceAssistant', path: '/voice', module: 'voice' },
    { icon: Phone, labelKey: 'nav.calls', path: '/calls', module: 'calls' },
  ]},
  { key: 'equipment', label: 'Equipment', items: [
    { icon: Package, labelKey: 'nav.inventory', path: '/inventory', module: 'inventory', termKey: 'inventory' },
    { icon: Layers, labelKey: 'nav.productSales', path: '/product-sales', module: 'productSales' },
    { icon: Tractor, labelKey: 'nav.equipment', path: '/equipment', module: 'equipment', termKey: 'equipment' },
    { icon: Tractor, labelKey: 'nav.equipment', path: '/equipment-analytics', module: 'equipment' },
  ]},
];

const NAV_SINGLE = [
  { icon: LayoutDashboard, labelKey: 'nav.dashboard', path: '/dashboard', module: 'dashboard' },
  { icon: BarChart3, labelKey: 'nav.reports', path: '/analytics', module: 'reports' },
  { icon: Settings, labelKey: 'nav.settings', path: '/settings', module: null },
];

function NavItem({ icon: Icon, label, active, ready, onClick }) {
  return (
    <button
      type="button"
      onClick={ready ? onClick : undefined}
      className={`d3-nav${active ? ' d3-nav-active' : ''}${ready ? '' : ' d3-nav-off'}`}
      title={ready ? undefined : label}
      aria-disabled={!ready}
      aria-current={active ? 'page' : undefined}
      style={{ height: '42px', cursor: ready ? 'pointer' : 'default', padding: '0 10px', marginBottom: '4px' }}
    >
      <span className="d3-nav-icon" style={{ width: '30px', height: '30px' }}>
        <Icon size={15} strokeWidth={active ? 2.6 : 2.1} />
      </span>
      <span className="flex-1 text-[13px]">{label}</span>
      {active && (
        <span
          className="w-2 h-2 rounded-full"
          style={{ background: '#A5B4FC', boxShadow: '0 0 10px #6366F1' }}
        />
      )}
    </button>
  );
}

let sidebarScrollTop = 0;

function Sidebar({ onClose, collapsed }) {
  const { user, logout } = useAuth();
  const { t } = useTranslation();
  const { modules, terminology } = useBusiness();
  const navigate = useNavigate();
  const location = useLocation();
  const navRef = useRef(null);

  useLayoutEffect(() => {
    const el = navRef.current;
    if (el && sidebarScrollTop > 0) el.scrollTop = sidebarScrollTop;
  }, []);

  const visibleGroups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((item) => !item.module || !modules || modules.includes(item.module)),
  })).filter((g) => g.items.length > 0);

  const visibleSingles = NAV_SINGLE.filter(
    (item) => !item.module || !modules || modules.includes(item.module)
  );

  const isPathActive = (path) =>
    !!path && (location.pathname === path || location.pathname.startsWith(`${path}/`));

  const groupContainsActive = (group) =>
    group.items.some((item) => isPathActive(item.path));

  const [openGroups, setOpenGroups] = useState(() => {
    const init = {};
    NAV_GROUPS.forEach((g) => { init[g.key] = false; });
    return init;
  });

  useEffect(() => {
    setOpenGroups((prev) => {
      const next = { ...prev };
      visibleGroups.forEach((g) => {
        if (groupContainsActive(g)) next[g.key] = true;
      });
      return next;
    });
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const navigateTo = (path) => {
    if (path) navigate(path);
    if (onClose) onClose();
  };

  const initials = user?.name?.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';

  return (
    <div className="d3-sidebar flex flex-col h-full relative" data-testid="d3-sidebar">
      <div className="flex items-center justify-between" style={{ padding: '12px 14px' }}>
        <SidebarLogo />
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="lg:hidden p-1 rounded-lg transition"
            style={{ color: 'rgba(255,255,255,0.45)' }}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'white'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.45)'; }}
          >
            <X size={18} />
          </button>
        )}
      </div>

      <nav
        ref={navRef}
        className="flex-1 overflow-y-auto relative"
        style={{ padding: '4px 10px' }}
        onScroll={(e) => { sidebarScrollTop = e.currentTarget.scrollTop; }}
      >
        {visibleSingles.slice(0, 1).map(({ icon, labelKey, path, termKey }) => {
          const active = isPathActive(path);
          const label = termKey && terminology?.[termKey] ? terminology[termKey] : t(labelKey);
          return (
            <NavItem
              key={`${path}-${labelKey}`}
              icon={icon}
              label={label}
              active={active}
              ready
              onClick={() => navigateTo(path)}
            />
          );
        })}

        {visibleGroups.map((group) => {
          const isOpen = openGroups[group.key];
          const containsActive = groupContainsActive(group);
          return (
            <div key={group.key} style={{ marginBottom: '4px' }}>
              <button
                type="button"
                onClick={() => setOpenGroups((p) => ({ ...p, [group.key]: !p[group.key] }))}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg transition cursor-pointer"
                style={{ color: 'rgba(255,255,255,0.6)', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}
              >
                <span>{group.label}</span>
                <ChevronDown
                  size={14}
                  style={{
                    transition: 'transform 0.2s',
                    transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                  }}
                />
              </button>
              {isOpen && (
                <div style={{ marginTop: '2px' }}>
                  {group.items.map(({ icon, labelKey, path, termKey }) => {
                    const active = isPathActive(path);
                    const label = termKey && terminology?.[termKey] ? terminology[termKey] : t(labelKey);
                    return (
                      <NavItem
                        key={`${path}-${labelKey}`}
                        icon={icon}
                        label={label}
                        active={active}
                        ready
                        onClick={() => navigateTo(path)}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {visibleSingles.slice(1).map(({ icon, labelKey, path, termKey }) => {
          const active = isPathActive(path);
          const label = termKey && terminology?.[termKey] ? terminology[termKey] : t(labelKey);
          return (
            <NavItem
              key={`${path}-${labelKey}`}
              icon={icon}
              label={label}
              active={active}
              ready
              onClick={() => navigateTo(path)}
            />
          );
        })}
      </nav>

      <div style={{ padding: '8px 10px 12px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
        <div
          className="flex items-center gap-2.5 cursor-pointer rounded-lg px-2 py-1.5 transition"
          style={{ background: 'rgba(255,255,255,0.05)' }}
          onClick={() => navigate('/settings')}
          title="Go to Settings & Profile"
        >
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-[13px] text-white flex-shrink-0"
          >
            {initials}
          </div>
          <p className="text-[13px] font-semibold text-white truncate flex-1">{user?.name}</p>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); handleLogout(); }}
            className="p-1 rounded-md transition"
            style={{ color: 'rgba(255,255,255,0.55)' }}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'white'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.55)'; }}
            aria-label={t('common.signOut') || 'Sign Out'}
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}

function VoiceInputBar() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <div className="px-5 md:px-8 pt-3 pb-5">
      <button
        type="button"
        onClick={() => navigate('/voice')}
        className="d3-voice flex items-center gap-3 w-full px-4 py-3 text-left cursor-pointer"
      >
        <span className="d3-mic flex-shrink-0">
          <Mic size={18} className="text-white" />
        </span>
        <span className="d3-input-recess flex-1 min-w-0 flex items-center px-4 py-3">
          <span className="d3-pulse flex-shrink-0 mr-2.5" aria-hidden="true" />
          <span className="flex-1 min-w-0 text-[14px] truncate" style={{ color: '#8A8FA8' }}>
            {t('voice.placeholder')}
          </span>
        </span>
        <span className="d3-btn d3-btn-primary w-11 h-11 flex-shrink-0" aria-hidden="true">
          <Send size={16} />
        </span>
      </button>
    </div>
  );
}

export default function DashboardLayout({ children, breadcrumb, showVoiceBar = false }) {
  const { user } = useAuth();
  const { switching, version } = useBusiness();
  const { t } = useTranslation();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('sidebarCollapsed') === 'true'; } catch { return false; }
  });
  const [isDesktop, setIsDesktop] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1024 : true));
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  // menuOpen = icon shows an X when the sidebar is VISIBLE/open, and three
  // horizontal lines when it is hidden. On desktop the sidebar visibility is
  // controlled by sidebarCollapsed (false = open/visible), on mobile by
  // sidebarOpen (true = open). Without the "!sidebarCollapsed" the icon was
  // inverted on desktop (showing three lines while the sidebar was open).
  const menuOpen = isDesktop ? !sidebarCollapsed : sidebarOpen;

  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Mobile: prevent background scroll when drawer open
  useEffect(() => {
    if (!isDesktop && sidebarOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => { document.body.style.overflow = prev; };
    }
    return undefined;
  }, [sidebarOpen, isDesktop]);

  // Mobile: close on Escape
  useEffect(() => {
    if (isDesktop) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setSidebarOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isDesktop]);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    try { localStorage.setItem('sidebarCollapsed', String(sidebarCollapsed)); } catch {}
  }, [sidebarCollapsed]);

  const rootLabel = location.pathname.startsWith('/customers')
    ? t('nav.customers')
    : location.pathname.startsWith('/transactions')
      ? t('nav.transactions')
      : location.pathname.startsWith('/billing')
        ? t('nav.billing')
        : location.pathname.startsWith('/payments')
          ? t('nav.payments')
          : location.pathname.startsWith('/reminders')
            ? t('nav.reminders')
            : location.pathname.startsWith('/notifications')
              ? t('nav.dashboard')
              : location.pathname.startsWith('/analytics')
                ? t('nav.reports')
                : location.pathname.startsWith('/assistant')
                  ? t('nav.aiAssistant')
                  : location.pathname.startsWith('/voice')
                    ? t('nav.voiceAssistant')
                    : location.pathname.startsWith('/calls')
                      ? t('nav.calls')
                      : location.pathname.startsWith('/payment-promises')
                        ? t('nav.paymentPromises')
                        : location.pathname.startsWith('/product-sales')
                          ? t('nav.productSales')
                          : location.pathname.startsWith('/equipment-analytics')
                            ? t('nav.equipment')
                            : location.pathname.startsWith('/inventory')
                              ? t('nav.inventory')
                              : t('nav.dashboard');

  const mainRef = useRef(null);
  const scrollPosRef = useRef(0);
  const prevPathRef = useRef(location.pathname);

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return undefined;
    const onScroll = () => {
      if (el.scrollTop > 0) scrollPosRef.current = el.scrollTop;
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  useLayoutEffect(() => {
    const el = mainRef.current;
    if (!el) return undefined;
    if (prevPathRef.current !== location.pathname) {
      prevPathRef.current = location.pathname;
      scrollPosRef.current = 0;
      el.scrollTop = 0;
      return undefined;
    }
    const target = scrollPosRef.current;
    if (target <= 0) return undefined;
    let frames = 0;
    let raf = 0;
    const settle = () => {
      if (el.scrollTop >= target || frames >= 20) return;
      el.scrollTop = target;
      frames += 1;
      raf = requestAnimationFrame(settle);
    };
    el.scrollTop = target;
    raf = requestAnimationFrame(settle);
    return () => cancelAnimationFrame(raf);
  }, [version, location.pathname]);

  const toggleSidebar = () => setSidebarCollapsed((v) => !v);

  return (
    <div className="khata-app flex h-screen overflow-hidden">

      {/* Desktop sidebar */}
      <aside
        className="hidden lg:flex flex-col flex-shrink-0 overflow-hidden"
        style={{
          width: sidebarCollapsed ? '0px' : '232px',
          transition: 'width 300ms cubic-bezier(0.4,0,0.2,1)',
        }}
      >
        {!sidebarCollapsed && <Sidebar />}
      </aside>

      {/* Mobile sidebar overlay */}
      <div
        className="fixed inset-0 z-40 lg:hidden"
        style={{
          pointerEvents: sidebarOpen ? 'auto' : 'none',
          transition: 'opacity 300ms cubic-bezier(0.4,0,0.2,1)',
          opacity: sidebarOpen ? 1 : 0,
        }}
      >
        <div
          className="absolute inset-0 bg-black/50 backdrop-blur-sm"
          onClick={() => setSidebarOpen(false)}
        />
        <aside
          className="absolute left-0 top-0 h-full z-50 flex flex-col"
          style={{
            width: '232px',
            transform: sidebarOpen ? 'translateX(0)' : 'translateX(-100%)',
            transition: 'transform 300ms cubic-bezier(0.4,0,0.2,1)',
          }}
        >
          <Sidebar onClose={() => setSidebarOpen(false)} />
        </aside>
      </div>

      {/* Main content */}
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">

        {/* Top bar */}
        <header className="d3-topbar flex items-center justify-between px-5 h-14 flex-shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (isDesktop) {
                  setSidebarCollapsed((v) => !v);
                } else {
                  setSidebarOpen((v) => !v);
                }
              }}
              className="p-1.5 rounded-lg transition cursor-pointer flex items-center justify-center"
              style={{ color: '#78716C', width: 36, height: 36 }}
              aria-label="Toggle sidebar"
              aria-expanded={isDesktop ? !sidebarCollapsed : sidebarOpen}
            >
              <span className="relative block" style={{ width: 20, height: 14 }}>
                <span
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: (menuOpen ? 6 : 0) + 'px',
                    width: 20,
                    height: 2,
                    background: '#78716C',
                    borderRadius: 2,
                    transition: 'transform 300ms cubic-bezier(0.4,0,0.2,1), top 300ms cubic-bezier(0.4,0,0.2,1), opacity 300ms cubic-bezier(0.4,0,0.2,1)',
                    transform: menuOpen ? 'rotate(45deg)' : 'rotate(0deg)',
                  }}
                />
                <span
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: '6px',
                    width: 20,
                    height: 2,
                    background: '#78716C',
                    borderRadius: 2,
                    transition: 'opacity 300ms cubic-bezier(0.4,0,0.2,1)',
                    opacity: menuOpen ? 0 : 1,
                  }}
                />
                <span
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: (menuOpen ? 6 : 12) + 'px',
                    width: 20,
                    height: 2,
                    background: '#78716C',
                    borderRadius: 2,
                    transition: 'transform 300ms cubic-bezier(0.4,0,0.2,1), top 300ms cubic-bezier(0.4,0,0.2,1)',
                    transform: menuOpen ? 'rotate(-45deg)' : 'rotate(0deg)',
                  }}
                />
              </span>
            </button>
            <div className="flex items-center gap-1.5 text-[13px]">
              <span style={{ color: '#9AA0B8', fontWeight: 500 }}>{rootLabel}</span>
              {breadcrumb && breadcrumb !== rootLabel && (
                <>
                  <ChevronRight size={13} style={{ color: '#C9CEE4' }} />
                  <span className="font-semibold" style={{ color: '#1E1B4B' }}>{breadcrumb}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="d3-glass flex items-center gap-1.5 rounded-2xl p-1">
              <ServerHealthIndicator />
              <BusinessSwitcher />
              <LanguageSwitcher />
              <NotificationBell />
            </div>
            <div className="relative hidden sm:block">
              <button
                type="button"
                className="d3-btn flex items-center gap-2 pl-1.5 pr-3 py-1.5"
                style={{
                  cursor: 'pointer',
                  borderRadius: 16,
                  background: showProfileMenu ? 'rgba(79,70,229,0.10)' : 'transparent',
                }}
                onClick={() => setShowProfileMenu((v) => !v)}
                onMouseEnter={(e) => { if (!showProfileMenu) e.currentTarget.style.background = 'rgba(79,70,229,0.07)'; }}
                onMouseLeave={(e) => { if (!showProfileMenu) e.currentTarget.style.background = 'transparent'; }}
                aria-haspopup="true"
                aria-expanded={showProfileMenu}
              >
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-[13px] text-white flex-shrink-0"
                  style={{
                    background: 'linear-gradient(150deg, #4F46E5, #312E81)',
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.35), 0 6px 12px -6px rgba(79,70,229,0.95)',
                  }}
                >
                  {user?.name?.charAt(0)?.toUpperCase()}
                </div>
                <span className="text-[13.5px] font-semibold" style={{ color: '#1E1B33' }}>
                  {user?.name?.split(' ')[0]}
                </span>
              </button>
              {showProfileMenu && (
                <ProfileDropdown onClose={() => setShowProfileMenu(false)} />
              )}
            </div>
          </div>
        </header>

        {showVoiceBar && <VoiceInputBar />}

        <main
          ref={mainRef}
          className={`flex-1 overflow-y-auto relative pb-16 lg:pb-8 ${showVoiceBar ? '' : 'pt-6'}`}
          style={{ overflowX: 'hidden' }}
        >
          {switching && (
            <div className="absolute inset-0 z-30 flex items-center justify-center"
              style={{ background: 'rgba(238,240,250,0.86)', backdropFilter: 'blur(2px)' }}>
              <div className="flex flex-col items-center gap-3">
                <div className="w-10 h-10 rounded-full border-[3px]"
                  style={{ borderColor: '#DDE1F5', borderTopColor: '#4F46E5', animation: 'spin 0.75s linear infinite' }} />
                <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
                <p className="text-[13px] font-semibold" style={{ color: '#4F46E5' }}>Switching business…</p>
              </div>
            </div>
          )}
          <div
            key={version}
            className="max-w-screen-lg mx-auto w-full px-4 md:px-6 lg:px-8"
          >
            {children}
          </div>
        </main>
      </div>

      <BottomTabBar onMoreClick={() => setSidebarOpen(true)} />
    </div>
  );
}