// Phase 2: React.lazy splits every page into its own chunk. The main bundle
// drops to contexts + layouts + shared components only. All 23 pages become
// separate async chunks that Vite further groups via manualChunks in
// vite.config.js.
import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { GoogleOAuthProvider } from '@react-oauth/google';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { BusinessProvider } from './context/BusinessContext';
import { ThemeProvider } from './context/ThemeContext';
import ColdStartBanner from './components/ColdStartBanner';

// Lazy page imports — one chunk per route group
const AddBusinessPage          = lazy(() => import('./pages/AddBusinessPage'));
const AICallingDashboard        = lazy(() => import('./pages/AICallingDashboard'));
const AnalyticsPage            = lazy(() => import('./pages/AnalyticsPage'));
const AssistantPage            = lazy(() => import('./pages/AssistantPage'));
const CreateBillPage           = lazy(() => import('./pages/CreateBillPage'));
const CustomerProfilePage      = lazy(() => import('./pages/CustomerProfilePage'));
const CustomersPage            = lazy(() => import('./pages/CustomersPage'));
const DashboardPage            = lazy(() => import('./pages/DashboardPage'));
const EquipmentAnalyticsPage   = lazy(() => import('./pages/EquipmentAnalyticsPage'));
const EquipmentManagementPage  = lazy(() => import('./pages/EquipmentManagementPage'));
const InventoryPage            = lazy(() => import('./pages/InventoryPage'));
const LoginPage                = lazy(() => import('./pages/LoginPage'));
const ManageBusinessesPage     = lazy(() => import('./pages/ManageBusinessesPage'));
const NotificationsPage        = lazy(() => import('./pages/NotificationsPage'));
const PaymentsPage             = lazy(() => import('./pages/PaymentsPage'));
const PaymentPromisesDashboard = lazy(() => import('./pages/PaymentPromisesDashboard'));
const ProductSalesAnalyticsPage = lazy(() => import('./pages/ProductSalesAnalyticsPage'));
const RegisterPage             = lazy(() => import('./pages/RegisterPage'));
const RemindersPage            = lazy(() => import('./pages/RemindersPage'));
const SmartBillingPage         = lazy(() => import('./pages/SmartBillingPage'));
const TransactionsPage         = lazy(() => import('./pages/TransactionsPage'));
const VoiceAssistantPage       = lazy(() => import('./pages/VoiceAssistantPage'));
const WhatsAppSettingsPage     = lazy(() => import('./pages/WhatsAppSettingsPage'));
const SettingsPage             = lazy(() => import('./pages/SettingsPage'));

// Minimal inline fallback — avoids a flicker on fast connections because
// Suspense only renders this after the first microtask tick.
function PageLoader() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: '#EEF0FA' }}>
      <div style={{ width: 36, height: 36, borderRadius: '50%', border: '3px solid #E0E3F8', borderTopColor: '#4F46E5', animation: 'spin 0.7s linear infinite' }} />
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
          {/* BusinessProvider is inside AuthProvider so it can use the JWT token */}
          <BusinessProvider>
            {/* Issue 1: visible "starting up" banner for Render cold starts */}
            <ColdStartBanner />
            {/* Phase 2: Suspense boundary for lazy-loaded page chunks */}
            <Suspense fallback={<PageLoader />}>
              <Routes>
              {/* Public routes */}
              <Route path="/login"    element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              {/* Protected routes */}
              <Route path="/dashboard"      element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
              <Route path="/customers"      element={<ProtectedRoute><CustomersPage /></ProtectedRoute>} />
              <Route path="/customers/:id"  element={<ProtectedRoute><CustomerProfilePage /></ProtectedRoute>} />
              <Route path="/transactions"   element={<ProtectedRoute><TransactionsPage /></ProtectedRoute>} />
              <Route path="/reminders"      element={<ProtectedRoute><RemindersPage /></ProtectedRoute>} />
              <Route path="/notifications"  element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
              <Route path="/analytics"      element={<ProtectedRoute><AnalyticsPage /></ProtectedRoute>} />
              <Route path="/assistant"      element={<ProtectedRoute><AssistantPage /></ProtectedRoute>} />
              <Route path="/voice"          element={<ProtectedRoute><VoiceAssistantPage /></ProtectedRoute>} />
              <Route path="/calls"          element={<ProtectedRoute><AICallingDashboard /></ProtectedRoute>} />
              <Route path="/payment-promises" element={<ProtectedRoute><PaymentPromisesDashboard /></ProtectedRoute>} />
              <Route path="/product-sales"  element={<ProtectedRoute><ProductSalesAnalyticsPage /></ProtectedRoute>} />
              <Route path="/equipment-analytics" element={<ProtectedRoute><EquipmentAnalyticsPage /></ProtectedRoute>} />
              <Route path="/equipment"      element={<ProtectedRoute><EquipmentManagementPage /></ProtectedRoute>} />
              <Route path="/inventory"      element={<ProtectedRoute><InventoryPage /></ProtectedRoute>} />
              <Route path="/whatsapp"       element={<ProtectedRoute><WhatsAppSettingsPage /></ProtectedRoute>} />
              <Route path="/payments"       element={<ProtectedRoute><PaymentsPage /></ProtectedRoute>} />
              <Route path="/settings"       element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />

              {/* Smart Billing */}
              <Route path="/billing"        element={<ProtectedRoute><SmartBillingPage /></ProtectedRoute>} />
              <Route path="/billing/create" element={<ProtectedRoute><CreateBillPage /></ProtectedRoute>} />

              {/* Business Management */}
              <Route path="/businesses"     element={<ProtectedRoute><ManageBusinessesPage /></ProtectedRoute>} />
              <Route path="/businesses/new" element={<ProtectedRoute><AddBusinessPage /></ProtectedRoute>} />

              {/* Default / fallback */}
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
            </Suspense>
          </BusinessProvider>
        </GoogleOAuthProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
