import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { BusinessProvider } from './context/BusinessContext';
import ColdStartBanner from './components/ColdStartBanner';

import AddBusinessPage       from './pages/AddBusinessPage';
import AICallingDashboard     from './pages/AICallingDashboard';
import AnalyticsPage         from './pages/AnalyticsPage';
import AssistantPage         from './pages/AssistantPage';
import CreateBillPage        from './pages/CreateBillPage';
import CustomerProfilePage   from './pages/CustomerProfilePage';
import CustomersPage         from './pages/CustomersPage';
import DashboardPage         from './pages/DashboardPage';
import EquipmentAnalyticsPage from './pages/EquipmentAnalyticsPage';
import EquipmentManagementPage from './pages/EquipmentManagementPage';
import InventoryPage        from './pages/InventoryPage';
import LoginPage             from './pages/LoginPage';
import ManageBusinessesPage  from './pages/ManageBusinessesPage';
import NotificationsPage     from './pages/NotificationsPage';
import PaymentsPage          from './pages/PaymentsPage';
import PaymentPromisesDashboard from './pages/PaymentPromisesDashboard';
import ProductSalesAnalyticsPage from './pages/ProductSalesAnalyticsPage';
import RegisterPage          from './pages/RegisterPage';
import RemindersPage         from './pages/RemindersPage';
import SmartBillingPage      from './pages/SmartBillingPage';
import TransactionsPage      from './pages/TransactionsPage';
import VoiceAssistantPage    from './pages/VoiceAssistantPage';
import WhatsAppSettingsPage  from './pages/WhatsAppSettingsPage';
import SettingsPage          from './pages/SettingsPage';

export default function App() {
  return (
    <AuthProvider>
      {/* BusinessProvider is inside AuthProvider so it can use the JWT token */}
      <BusinessProvider>
        {/* Issue 1: visible "starting up" banner for Render cold starts */}
        <ColdStartBanner />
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
      </BusinessProvider>
    </AuthProvider>
  );
}
