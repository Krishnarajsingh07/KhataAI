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
  Users,
  X
} from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import NotificationBell from '../components/notifications/NotificationBell';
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
  { icon: LayoutDashboard, label: 'Dashboard',    path: '/dashboard',    ready: true  },
  { icon: Users,            label: 'Customers',    path: '/customers',    ready: true  },
  { icon: BookOpen,         label: 'Transactions', path: '/transactions', ready: true  },
  { icon: BellRing,         label: 'Reminders',    path: '/reminders',    ready: true  },
  { icon: CreditCard,       label: 'Payments',     path: null,            ready: false },
  { icon: BarChart3,        label: 'Reports',      path: null,            ready: false },
  { icon: Settings,         label: 'Settings',     path: null,            ready: false },
];

function NavItem({ icon: Icon, label, active, ready, onClick }) {
  return (
    <button
      onClick={ready ? onClick : undefined}
      className="flex items-center gap-3 w-full rounded-full text-[16px] font-medium text-left transition-all duration-150"
      title={ready ? undefined : 'Coming soon'}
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
        {NAV_ITEMS.map(({ icon, label, path, ready }) => {
          const active = !!path && (
            path === '/dashboard'
              ? location.pathname === '/dashboard'
              : location.pathname.startsWith(path)
          );
          return (
            <NavItem
              key={label}
              icon={icon}
              label={label}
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
            Free Plan <span style={{ opacity: 0.6 }}>Upgrade →</span>
          </p>
        </div>
        <button
          onClick={handleLogout}
          className="flex items-center justify-center gap-2 w-full text-[15px] font-medium rounded-lg transition hover:bg-white/10"
          style={{ color: 'rgba(255,255,255,0.7)', padding: '10px', marginTop: 12 }}
        >
          <LogOut size={18} />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );
}

// ─── Voice Input Bar ────────────────────────────────────────────────────────

function VoiceInputBar() {
  return (
    <div className="px-5 md:px-8 pt-2 pb-5">
      <div
        className="flex items-center gap-3 px-5 py-3.5 rounded-2xl border relative overflow-hidden"
        style={{
          background: 'white',
          borderColor: '#E7E5E4',
          boxShadow: '0 2px 12px rgba(0,0,0,0.04)',
        }}
      >
        {/* Mic button */}
        <button
          disabled
          className="flex items-center justify-center w-9 h-9 rounded-xl flex-shrink-0"
          style={{ background: '#312E81' }}
        >
          <Mic size={17} className="text-white" />
        </button>
        {/* Input */}
        <input
          type="text"
          disabled
          placeholder="Speak or type a transaction in Hindi or English..."
          className="flex-1 text-[14px] outline-none bg-transparent cursor-not-allowed"
          style={{ color: '#A8A29E' }}
        />
        {/* Send button */}
        <button
          disabled
          className="flex items-center justify-center w-8 h-8 rounded-lg flex-shrink-0 transition cursor-not-allowed opacity-40"
          style={{ background: 'var(--emerald-50)' }}
        >
          <Send size={15} style={{ color: '#047857' }} />
        </button>
        {/* Coming soon badge */}
        <span
          className="absolute right-16 text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full"
          style={{ background: '#FEF9EE', color: '#D4A574', border: '1px solid rgba(212,165,116,0.3)' }}
        >
          Coming Soon
        </span>
      </div>
    </div>
  );
}

// ─── DashboardLayout ────────────────────────────────────────────────────────

export default function DashboardLayout({ children, breadcrumb, showVoiceBar = false }) {
  const { user } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const rootLabel = location.pathname.startsWith('/customers')
    ? 'Customers'
    : location.pathname.startsWith('/transactions')
      ? 'Transactions'
      : location.pathname.startsWith('/reminders')
        ? 'Reminders'
        : location.pathname.startsWith('/notifications')
          ? 'Notifications'
          : 'Dashboard';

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
