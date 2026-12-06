import {
  BarChart3,
  BellRing,
  BookOpen,
  ChevronRight,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic,
  Send,
  Settings,
  Sparkles,
  Users,
  X
} from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import NotificationBell from '../components/notifications/NotificationBell';
import LanguageSwitcher from '../i18n/LanguageSwitcher';
import { useTranslation } from '../i18n/language-context';
import { useAuth } from '../context/auth-context';

// ─── KhataAI Logomark (dark sidebar variant) ───────────────────────────────

function SidebarLogo() {
  return (
    <div className="flex items-center gap-2.5">
      <div
        className="w-9 h-9 rounded-xl flex items-center justify-center font-black text-white flex-shrink-0"
        style={{
          background: 'rgba(255,255,255,0.12)',
          fontSize: 16,
          border: '1px solid rgba(255,255,255,0.15)',
        }}
      >
        K
      </div>
      <span className="font-bold text-[17px] text-white tracking-tight">
        Khata <span style={{ color: '#D4A574' }}>AI</span>
      </span>
    </div>
  );
}

// ─── Nav Items ─────────────────────────────────────────────────────────────

const NAV_ITEMS = [
  { icon: LayoutDashboard, labelKey: 'nav.dashboard',     path: '/dashboard',    ready: true  },
  { icon: Users,            labelKey: 'nav.customers',     path: '/customers',    ready: true  },
  { icon: BookOpen,         labelKey: 'nav.transactions',  path: '/transactions', ready: true  },
  { icon: BellRing,         labelKey: 'nav.reminders',     path: '/reminders',    ready: true  },
  { icon: Sparkles,         labelKey: 'nav.aiAssistant',   path: '/assistant',    ready: true  },
  { icon: Mic,              labelKey: 'nav.voiceAssistant', path: '/voice',       ready: true  },
  { icon: CreditCard,       labelKey: 'nav.payments',      path: null,            ready: false },
  { icon: BarChart3,        labelKey: 'nav.reports',       path: '/analytics',    ready: true  },
  { icon: Settings,         labelKey: 'nav.settings',      path: null,            ready: false },
];

function NavItem({ icon: Icon, label, active, ready, onClick }) {
  return (
    <button
      onClick={ready ? onClick : undefined}
      className="flex items-center gap-3 w-full rounded-full text-[16px] font-medium text-left transition-all duration-150"
      title={ready ? undefined : label}
      aria-disabled={!ready}
      style={{
        padding: '12px 14px',
        marginBottom: 8,
        ...(active
          ? { background: '#2B3047', color: 'white', boxShadow: '0 0 10px rgba(79,70,229,0.35)' }
          : ready
          ? { color: 'rgba(255,255,255,0.7)', cursor: 'pointer' }
          : { color: 'rgba(255,255,255,0.7)', cursor: 'default' })
      }}
      onMouseEnter={(e) => {
        if (!active && ready) {
          e.currentTarget.style.background = 'rgba(255,255,255,0.08)';
          e.currentTarget.style.color = 'rgba(255,255,255,0.85)';
        }
      }}
      onMouseLeave={(e) => {
        if (!active && ready) {
          e.currentTarget.style.background = 'transparent';
          e.currentTarget.style.color = 'rgba(255,255,255,0.7)';
        }
      }}
    >
      <Icon size={20} strokeWidth={active ? 2.5 : 2} />
      <span className="flex-1">{label}</span>
      {active && (
        <span className="w-2.5 h-2.5 rounded-full" style={{ background: '#4F46E5', boxShadow: '0 0 8px #6366F1' }} />
      )}
    </button>
  );
}

// ─── Sidebar ───────────────────────────────────────────────────────────────

function Sidebar({ onClose }) {
  const { user, logout } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div
      className="flex flex-col h-full relative"
      style={{ background: '#323A4E' }}
    >
      {/* Logo */}
      <div className="flex items-center justify-between" style={{ padding: '16px 14px' }}>
        <SidebarLogo />
        {onClose && (
          <button
            onClick={onClose}
            className="lg:hidden p-1 rounded-lg transition"
            style={{ color: 'rgba(255,255,255,0.4)' }}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'white'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.4)'; }}
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto relative" style={{ padding: '0 10px' }}>
        {NAV_ITEMS.map(({ icon, labelKey, path, ready }) => {
          const active = !!path && (
            path === '/dashboard'
              ? location.pathname === '/dashboard'
              : location.pathname.startsWith(path)
          );
          return (
            <NavItem
              key={labelKey}
              icon={icon}
              label={t(labelKey)}
              active={active}
              ready={ready}
              onClick={() => {
                if (path) navigate(path);
                if (onClose) onClose();
              }}
            />
          );
        })}
      </nav>

      {/* Bottom section */}
      <div style={{ padding: '36px 8px 16px' }}>
        <div className="relative text-center rounded-2xl" style={{ background: '#1F2536', padding: '38px 10px 14px' }}>
          <div
            className="absolute w-14 h-14 rounded-full flex items-center justify-center font-bold text-[20px] text-white"
            style={{ background: '#312E81', top: -28, left: 'calc(50% - 28px)' }}
          >
            {user?.name?.charAt(0)?.toUpperCase()}
          </div>
          <p className="text-[14px] font-semibold text-white truncate">{user?.name}</p>
          <p className="text-[12px] truncate" style={{ color: 'rgba(255,255,255,0.5)' }}>{user?.email}</p>
          <p className="text-[12px]" style={{ color: '#D4A574', marginTop: 6 }}>
            {t('common.freePlan')} <span style={{ opacity: 0.6 }}>{t('common.upgrade')} →</span>
          </p>
        </div>
        <button
          onClick={handleLogout}
          className="flex items-center justify-center gap-2 w-full text-[15px] font-medium rounded-lg transition hover:bg-white/10"
          style={{ color: 'rgba(255,255,255,0.7)', padding: '10px', marginTop: 12 }}
        >
          <LogOut size={18} />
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
    <div className="px-5 md:px-8 pt-2 pb-5">
      <button
        type="button"
        onClick={() => navigate('/voice')}
        className="flex items-center gap-3 w-full px-5 py-3.5 rounded-2xl border transition hover:shadow-md text-left"
        style={{
          background: 'white',
          borderColor: '#E7E5E4',
          boxShadow: '0 2px 12px rgba(0,0,0,0.04)',
        }}
      >
        {/* Mic button */}
        <span
          className="flex items-center justify-center w-9 h-9 rounded-xl flex-shrink-0"
          style={{ background: '#064E3B' }}
        >
          <Mic size={17} className="text-white" />
        </span>
        {/* Placeholder text */}
        <span
          className="flex-1 text-[14px]"
          style={{ color: '#A8A29E' }}
        >
          {t('voice.placeholder')}
        </span>
        {/* Send button */}
        <span
          className="flex items-center justify-center w-8 h-8 rounded-lg flex-shrink-0"
          style={{ background: 'var(--emerald-50)' }}
        >
          <Send size={15} style={{ color: '#047857' }} />
        </span>
      </button>
    </div>
  );
}

// ─── DashboardLayout ────────────────────────────────────────────────────────

export default function DashboardLayout({ children, breadcrumb, showVoiceBar = false }) {
  const { user } = useAuth();
  const { t } = useTranslation();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const rootLabel = location.pathname.startsWith('/customers')
    ? t('nav.customers')
    : location.pathname.startsWith('/transactions')
      ? t('nav.transactions')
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
                : t('nav.dashboard');

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: '#F7F6F3' }}>

      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col flex-shrink-0" style={{ width: '240px' }}>
        <Sidebar />
      </aside>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <aside
            className="absolute left-0 top-0 h-full z-50 flex flex-col"
            style={{ width: '240px' }}
          >
            <Sidebar onClose={() => setSidebarOpen(false)} />
          </aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">

        {/* Top bar */}
        <header
          className="flex items-center justify-between px-5 h-14 bg-white border-b flex-shrink-0"
          style={{ borderColor: '#EDEBE8' }}
        >
          <div className="flex items-center gap-3">
            <button
              className="lg:hidden p-1.5 rounded-lg transition"
              style={{ color: '#78716C' }}
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={20} />
            </button>
            <div className="flex items-center gap-1.5 text-[13px]">
              <span style={{ color: '#A8A29E', fontWeight: 500 }}>{rootLabel}</span>
              {breadcrumb && breadcrumb !== rootLabel && (
                <>
                  <ChevronRight size={13} style={{ color: '#D6D3D1' }} />
                  <span className="font-semibold" style={{ color: '#1A1A1A' }}>{breadcrumb}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <NotificationBell />
            <div className="hidden sm:flex items-center gap-2.5">
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-[13px] text-white"
                style={{ background: '#312E81' }}
              >
                {user?.name?.charAt(0)?.toUpperCase()}
              </div>
              <span className="text-[13.5px] font-semibold" style={{ color: '#1A1A1A' }}>
                {user?.name?.split(' ')[0]}
              </span>
            </div>
          </div>
        </header>

        {/* Voice bar (optional — shown on dashboard) */}
        {showVoiceBar && <VoiceInputBar />}

        {/* Page content */}
        <main className={`flex-1 overflow-y-auto px-5 md:px-8 ${showVoiceBar ? 'pt-0' : 'pt-6'} pb-8`}>
          {children}
        </main>
      </div>
    </div>
  );
}
