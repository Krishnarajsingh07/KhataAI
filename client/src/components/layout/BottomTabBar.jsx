/**
 * BottomTabBar — mobile bottom navigation (< 1024px only).
 *
 * Spec:
 *   - 5 items max: Home, Entries, Customers, Reports, More
 *   - Icons 22px, labels 11px
 *   - Touch target ≥ 48px tall (h-12 = 48px + padding)
 *   - Active item: --primary color + weight 600
 *   - Fixed bottom, respects safe-area-inset-bottom (iOS notch / home bar)
 *   - Hidden at lg+ (1024px) — desktop uses the left sidebar instead
 *   - "More" tab opens the existing hamburger overlay sidebar
 *
 * Routes mapped:
 *   Home      → /dashboard
 *   Entries   → /transactions
 *   Customers → /customers
 *   Reports   → /analytics
 *   More      → opens sidebar overlay (passed via onMoreClick prop)
 */
import {
  BarChart3,
  BookOpen,
  LayoutDashboard,
  Menu,
  Users,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';

const TABS = [
  { icon: LayoutDashboard, label: 'Home',      path: '/dashboard'    },
  { icon: BookOpen,         label: 'Entries',   path: '/transactions' },
  { icon: Users,            label: 'Customers', path: '/customers'    },
  { icon: BarChart3,        label: 'Reports',   path: '/analytics'    },
  { icon: Menu,             label: 'More',      path: null            }, // opens sidebar
];

export default function BottomTabBar({ onMoreClick }) {
  const location = useLocation();
  const navigate  = useNavigate();

  return (
    <nav
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 flex"
      style={{
        background:    'rgba(255,255,255,0.97)',
        borderTop:     '1px solid #E5E7EB',
        backdropFilter:'blur(12px) saturate(150%)',
        WebkitBackdropFilter: 'blur(12px) saturate(150%)',
        // Safe area for iOS home bar
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        boxShadow:     '0 -1px 12px rgba(0,0,0,.06)',
      }}
      aria-label="Main navigation"
    >
      {TABS.map(({ icon: Icon, label, path }) => {
        // A tab is active when the current path starts with its route.
        // Dashboard is exact-match only so it doesn't match /dashboard/...
        const isActive = path
          ? (path === '/dashboard'
              ? location.pathname === '/dashboard'
              : location.pathname.startsWith(path))
          : false;

        const handleClick = () => {
          if (path) {
            navigate(path);
          } else {
            onMoreClick?.();
          }
        };

        return (
          <button
            key={label}
            type="button"
            onClick={handleClick}
            aria-current={isActive ? 'page' : undefined}
            aria-label={label}
            className="flex-1 flex flex-col items-center justify-center gap-0.5 py-2 min-h-[48px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[--focus]"
            style={{
              color: isActive ? 'var(--primary, #0D9488)' : 'var(--text-muted, #A8A29E)',
              // Active tab gets a subtle top indicator
              borderTop: isActive
                ? '2px solid var(--primary, #0D9488)'
                : '2px solid transparent',
              background: 'transparent',
              cursor: 'pointer',
            }}
          >
            <Icon
              size={22}
              strokeWidth={isActive ? 2.4 : 1.8}
              aria-hidden="true"
            />
            <span
              className="text-[11px] leading-none"
              style={{ fontWeight: isActive ? 600 : 400 }}
            >
              {label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
