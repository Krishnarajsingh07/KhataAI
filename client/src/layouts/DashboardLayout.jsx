import {
  BarChart3,
  BellRing,
  BookOpen,
  Building2,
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
  X,
  ChevronLeft,
  Search,
  Moon,
  Sun,
  RotateCcw,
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

// ─── KhataAI Logomark ───────────────────────────────────────────────────────

function SidebarLogo() {
  return (
    <div className="sidebar-logo">
      <div className="sidebar-logo-mark">K</div>
      <span className="sidebar-logo-text">Khata <span className="ai">AI</span></span>
    </div>
  );
}

// ─── Profile Dropdown ──────────────────────────────────────────────────────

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
      className="topbar-dropdown"
    >
      {/* User info header */}
      <div className="topbar-dropdown-header">
        <div className="topbar-dropdown-avatar">{initials}</div>
        <div className="topbar-dropdown-info">
          <p className="topbar-dropdown-name">{user?.name || '—'}</p>
          <p className="topbar-dropdown-email">{user?.email || '—'}</p>
          {user?.phone && (
            <p style={{ fontSize: '0.75rem', marginTop: '4px', color: 'var(--color-text-muted)' }}>
              +91 {user.phone}
            </p>
          )}
        </div>
      </div>

      {user?.business?.businessName && (
        <div className="topbar-dropdown-business" style={{ margin: '0 var(--space-3)' }}>
          <Building2 size={14} />
          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>
            {user.business.businessName}
          </span>
        </div>
      )}

      <div className="topbar-dropdown-divider" />

      {/* Menu items */}
      <div>
        {[
          { icon: User,     label: t('settings.myProfile') || 'My Profile',         path: '/settings', tab: 'profile' },
          { icon: Settings, label: t('settings.accountSettings') || 'Account Settings', path: '/settings', tab: 'security' },
          { icon: Building2, label: t('settings.businessSettings') || 'Business Settings', path: '/settings', tab: 'business' },
        ].map(({ icon: Icon, label, path }) => (
          <button
            key={label}
            type="button"
            onClick={() => go(path)}
            className="topbar-dropdown-item"
          >
            <Icon size={18} />
            {label}
          </button>
        ))}
      </div>

      <div className="topbar-dropdown-divider" />

      <button
        type="button"
        onClick={handleLogout}
        className="topbar-dropdown-item logout"
      >
        <LogOut size={18} />
        {t('common.signOut') || 'Sign Out'}
      </button>
    </div>
  );

  return createPortal(dropdown, document.body);
}

// ─── Nav Items ─────────────────────────────────────────────────────────────

const NAV_ITEMS = [
  { icon: LayoutDashboard, labelKey: 'nav.dashboard',       path: '/dashboard',   module: 'dashboard' },
  { icon: Users,           labelKey: 'nav.customers',       path: '/customers',   module: 'customers' },
  { icon: BookOpen,        labelKey: 'nav.transactions',    path: '/transactions', module: 'transactions' },
  { icon: FileText,        labelKey: 'nav.billing',         path: '/billing',     module: 'billing',        termKey: 'billing' },
  { icon: BellRing,        labelKey: 'nav.reminders',       path: '/reminders',   module: 'reminders' },
  { icon: Sparkles,        labelKey: 'nav.aiAssistant',     path: '/assistant',   module: 'assistant' },
  { icon: Mic,             labelKey: 'nav.voiceAssistant',  path: '/voice',       module: 'voice' },
  { icon: Phone,           labelKey: 'nav.calls',           path: '/calls',       module: 'calls' },
  { icon: CreditCard,      labelKey: 'nav.payments',        path: '/payments',    module: 'payments' },
  { icon: Handshake,       labelKey: 'nav.paymentPromises', path: '/payment-promises', module: 'paymentPromises' },
  { icon: BarChart3,       labelKey: 'nav.reports',         path: '/analytics',   module: 'reports' },
  // Shop-only
  { icon: Package,         labelKey: 'nav.inventory',       path: '/inventory',   module: 'inventory',      termKey: 'inventory' },
  { icon: Layers,          labelKey: 'nav.productSales',    path: '/product-sales', module: 'productSales' },
  // Tractor-only
  { icon: Tractor,         labelKey: 'nav.equipment',       path: '/equipment',   module: 'equipment',      termKey: 'equipment' },
  { icon: Tractor,         labelKey: 'nav.equipment',       path: '/equipment-analytics', module: 'equipment' },
  { icon: Settings,        labelKey: 'nav.settings',        path: '/settings',    module: null },
];

function NavItem({ icon: Icon, label, active, ready, onClick }) {
  return (
    <button
      type="button"
      onClick={ready ? onClick : undefined}
      className={`sidebar-nav-item ${active ? 'active' : ''} ${ready ? '' : 'disabled'}`}
      title={ready ? undefined : label}
      aria-disabled={!ready}
      aria-current={active ? 'page' : undefined}
      style={ready ? { cursor: 'pointer' } : { cursor: 'default' }}
    >
      <span className="sidebar-nav-icon">
        <Icon size={20} strokeWidth={active ? 2.6 : 2.1} />
      </span>
      <span className="sidebar-nav-label">{label}</span>
      {active && (
        <span
          className="sidebar-nav-badge"
        >
          •
        </span>
      )}
    </button>
  );
}

// ─── Sidebar ───────────────────────────────────────────────────────────────

let sidebarScrollTop = 0;

function Sidebar({ onClose, collapsed, onToggleCollapse }) {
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

  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.module || !modules || modules.includes(item.module)
  );

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  // Group nav items by section
  const sections = [
    { title: t('nav.sectionMain') || 'Main', items: visibleItems.filter(i => ['dashboard', 'customers', 'transactions', 'billing', 'reminders', 'assistant', 'voice', 'calls', 'payments', 'paymentPromises', 'reports'].includes(i.module || '')) },
    { title: t('nav.sectionShop') || 'Shop', items: visibleItems.filter(i => ['inventory', 'productSales'].includes(i.module)) },
    { title: t('nav.sectionTractor') || 'Tractor', items: visibleItems.filter(i => i.module === 'equipment') },
    { title: '', items: visibleItems.filter(i => i.module === null) },
  ].filter(s => s.items.length > 0);

  return (
    <div className={`sidebar ${collapsed ? 'collapsed' : ''}`} style={{ height: '100vh' }}>
      {/* Logo */}
      <div className="sidebar-header">
        <SidebarLogo />
        <button
          type="button"
          onClick={onToggleCollapse}
          className="sidebar-toggle"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
        >
          <ChevronLeft size={18} style={{ transform: collapsed ? 'rotate(180deg)' : 'none' }} />
        </button>
      </div>

      {/* Navigation */}
      <nav
        ref={navRef}
        className="sidebar-nav sidebar-scroll"
        style={{ padding: 'var(--space-3) var(--space-2)' }}
        onScroll={(e) => { sidebarScrollTop = e.currentTarget.scrollTop; }}
      >
        {sections.map((section, sectionIndex) => (
          <div key={section.title || sectionIndex} className="sidebar-nav-section">
            {section.title && (
              <div className="sidebar-nav-section-title">{section.title}</div>
            )}
            {section.items.map(({ icon, labelKey, path, termKey }) => {
              const active = !!path && (
                location.pathname === path || location.pathname.startsWith(`${path}/`)
              );
              const label =
                termKey && terminology?.[termKey] ? terminology[termKey] : t(labelKey);
              return (
                <NavItem
                  key={`${path}-${labelKey}`}
                  icon={icon}
                  label={label}
                  active={active}
                  ready
                  onClick={() => {
                    if (path) navigate(path);
                    if (onClose) onClose();
                  }}
                />
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom section */}
      <div className="sidebar-footer">
        <div
          className="sidebar-user"
          onClick={() => navigate('/settings')}
          title="Go to Settings & Profile"
        >
          <div className="sidebar-avatar">
            {user?.name?.charAt(0)?.toUpperCase()}
          </div>
          <div className="sidebar-user-info">
            <p className="sidebar-user-name">{user?.name}</p>
            <p className="sidebar-user-email">{user?.email}</p>
            <p className="sidebar-user-plan">
              {t('common.freePlan')} <span style={{ opacity: 0.6 }}>{t('common.upgrade')} →</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="sidebar-btn sidebar-btn-danger"
        >
          <LogOut size={17} />
          <span>{t('common.signOut')}</span>
        </button>
      </div>
    </div>
  );
}

// ─── Voice Entry Bar ────────────────────────────────────────────────────────

function VoiceInputBar() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <div style={{ padding: 'var(--space-5) var(--space-6) var(--space-6)' }}>
      <button
        type="button"
        onClick={() => navigate('/voice')}
        className="btn btn-primary"
        style={{
          width: '100%',
          justifyContent: 'flex-start',
          padding: 'var(--space-4) var(--space-5)',
          borderRadius: 'var(--radius-xl)',
          background: 'linear-gradient(135deg, var(--primary), var(--brand-purple-700))',
          boxShadow: '0 8px 24px rgba(124, 58, 237, 0.3)',
          textAlign: 'left',
          gap: 'var(--space-4)',
        }}
      >
        <div style={{
          width: '48px',
          height: '48px',
          borderRadius: 'var(--radius-lg)',
          background: 'rgba(255,255,255,0.2)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}>
          <Mic size={22} className="text-white" />
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: '0.875rem', fontWeight: 600, color: 'white', marginBottom: '4px' }}>
            {t('voice.title') || 'Voice Assistant'}
          </p>
          <p style={{ fontSize: '0.8125rem', color: 'rgba(255,255,255,0.8)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {t('voice.placeholder') || 'Tap to start voice command...'}
          </p>
        </div>

        <RotateCcw size={20} className="text-white" style={{ opacity: 0.8 }} />
      </button>
    </div>
  );
}

// ─── DashboardLayout ────────────────────────────────────────────────────────

export default function DashboardLayout({ children, breadcrumb, showVoiceBar = false }) {
  const { user } = useAuth();
  const { switching, version } = useBusiness();
  const { t } = useTranslation();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [theme, setTheme] = useState('light');

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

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

  // Apply theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  return (
    <div className="khata-app flex h-screen overflow-hidden">

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <Sidebar
            onClose={() => setSidebarOpen(false)}
            collapsed={false}
            onToggleCollapse={() => {}}
          />
        </div>
      )}

      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col flex-shrink-0">
        <Sidebar
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
        />
      </aside>

      {/* Main content */}
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">

        {/* Top bar */}
        <header className="topbar flex-shrink-0">
          <div className="topbar-left">
            <button
              className="topbar-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <div className="topbar-breadcrumb">
              <span className="topbar-breadcrumb-root">{rootLabel}</span>
              {breadcrumb && breadcrumb !== rootLabel && (
                <>
                  <ChevronRight size={13} className="topbar-breadcrumb-sep" />
                  <span className="topbar-breadcrumb-current">{breadcrumb}</span>
                </>
              )}
            </div>
          </div>

          <div className="topbar-center">
            <div className="topbar-search">
              <Search size={18} className="topbar-search-icon" />
              <input
                type="text"
                className="topbar-search-input"
                placeholder={t('common.search') || 'Search customers, transactions...'}
                aria-label={t('common.search') || 'Search'}
              />
            </div>
          </div>

          <div className="topbar-right">
            {/* Business switcher / language / notifications */}
            <div className="flex items-center gap-2">
              <ServerHealthIndicator />
              <BusinessSwitcher />
              <LanguageSwitcher />
              <NotificationBell />
            </div>

            {/* Theme toggle */}
            <button
              type="button"
              className="topbar-theme-btn"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            >
              {theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}
            </button>

            {/* Profile avatar + dropdown */}
            <div className="relative">
              <button
                type="button"
                className="topbar-profile"
                onClick={() => setShowProfileMenu((v) => !v)}
                aria-haspopup="true"
                aria-expanded={showProfileMenu}
              >
                <div className="topbar-avatar">
                  {user?.name?.charAt(0)?.toUpperCase()}
                </div>
                <span className="topbar-user-name hidden sm:block">
                  {user?.name?.split(' ')[0]}
                </span>
              </button>
              {showProfileMenu && (
                <ProfileDropdown onClose={() => setShowProfileMenu(false)} />
              )}
            </div>
          </div>
        </header>

        {/* Voice bar (optional — shown on dashboard) */}
        {showVoiceBar && <VoiceInputBar />}

        {/* Page content */}
        <main
          ref={mainRef}
          className="flex-1 overflow-y-auto relative"
          style={{ overflowX: 'hidden' }}
        >
          {/* Business-switching overlay */}
          {switching && (
            <div className="absolute inset-0 z-30 flex items-center justify-center"
              style={{ background: 'rgba(238,240,250,0.86)', backdropFilter: 'blur(2px)' }}>
              <div className="flex flex-col items-center gap-3">
                <div className="w-10 h-10 rounded-full border-[3px]"
                  style={{ borderColor: 'var(--color-border)', borderTopColor: 'var(--primary)', animation: 'spin 0.75s linear infinite' }} />
                <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
                <p style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--primary)' }}>Switching business…</p>
              </div>
            </div>
          )}
          {/* Page wrapper: max 1400px, responsive horizontal padding */}
          <div
            key={version}
            className="max-w-[1400px] mx-auto w-full"
          >
            <div className="page-wrapper">
              {children}
            </div>
          </div>
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <BottomTabBar onMoreClick={() => setSidebarOpen(true)} />
    </div>
  );
}