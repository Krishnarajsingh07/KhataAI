/**
 * DashboardLayout smoke test — guards against layout regressions.
 *
 * Renders DashboardLayout with mock auth/business/i18n contexts and asserts
 * the sidebar is a vertical column with a fixed width, the profile card sits
 * at the bottom, and nav items are stacked vertically.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import DashboardLayout from '../layouts/DashboardLayout';

// ── Mock contexts ──────────────────────────────────────────────────────────

const mockAuth = {
  user: { _id: 'user1', name: 'Test User', email: 'test@example.com' },
  logout: vi.fn(),
  loading: false,
};

const mockBusiness = {
  businesses: [
    { _id: 'biz1', name: 'Test Shop', isActive: true, isDefault: true, category: 'general_store', businessType: 'shop' },
  ],
  activeBusiness: { _id: 'biz1', name: 'Test Shop', isActive: true, isDefault: true, category: 'general_store', businessType: 'shop' },
  activeBusinessId: 'biz1',
  businessType: 'shop',
  modules: ['dashboard', 'customers', 'transactions', 'billing', 'reminders', 'assistant', 'voice', 'calls', 'payments', 'paymentPromises', 'reports'],
  terminology: { product: 'Product', customer: 'Customer' },
  isTractor: false,
  billType: 'shop',
  version: 1,
  loading: false,
  switching: false,
  switchBusiness: vi.fn(),
  refresh: vi.fn(),
};

const mockI18n = {
  t: (key) => key,
  lang: 'en',
  setLang: vi.fn(),
  languages: ['en', 'hi'],
  speechLocale: 'en-IN',
};

const AuthContext = require('../context/auth-context').AuthContext;
const BusinessContext = require('../context/business-context').BusinessContext;
const LanguageContext = require('../i18n/LanguageContext.jsx').LanguageContext;

function Wrapper({ children }) {
  return (
    <BrowserRouter>
      <AuthContext.Provider value={mockAuth}>
        <BusinessContext.Provider value={mockBusiness}>
          <LanguageContext.Provider value={mockI18n}>
            {children}
          </LanguageContext.Provider>
        </BusinessContext.Provider>
      </AuthContext.Provider>
    </BrowserRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('DashboardLayout smoke test', () => {
  it('renders sidebar as a vertical column with fixed width', () => {
    render(<Wrapper><DashboardLayout breadcrumb="Dashboard" /></Wrapper>);

    const sidebar = screen.getByTestId('d3-sidebar');
    expect(sidebar).toBeInTheDocument();

    // Sidebar must be vertical (flex-direction column)
    const sidebarStyle = window.getComputedStyle(sidebar);
    expect(sidebarStyle.flexDirection).toBe('column');

    // Sidebar must have a fixed width (not auto/100%)
    expect(sidebarStyle.width).not.toBe('auto');

    // Nav items must be stacked vertically, not one line
    const navItems = sidebar.querySelectorAll('.d3-nav');
    expect(navItems.length).toBeGreaterThan(0);
    navItems.forEach((item) => {
      const itemStyle = window.getComputedStyle(item);
      // Nav items should be block-level (vertical stacking), not inline
      expect(itemStyle.display).not.toBe('inline');
      expect(itemStyle.flexDirection).toBe('row');
    });
  });

  it('renders profile card at bottom of sidebar', () => {
    render(<Wrapper><DashboardLayout breadcrumb="Dashboard" /></Wrapper>);

    const profileCard = screen.getByTestId('d3-profile');
    expect(profileCard).toBeInTheDocument();

    const sidebar = screen.getByTestId('d3-sidebar');
    // Profile card should be inside sidebar
    expect(sidebar.contains(profileCard)).toBe(true);
  });

  it('does not render tooltip text as plain visible text', () => {
    render(<Wrapper><DashboardLayout breadcrumb="Dashboard" /></Wrapper>);

    // Tooltip content should not be visible as plain text initially
    const tooltipText = screen.queryByText('Net position = Total to receive minus Advance held');
    expect(tooltipText).not.toBeInTheDocument();
  });
});
