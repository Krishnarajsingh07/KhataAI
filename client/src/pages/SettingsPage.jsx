import { useEffect, useState } from 'react';
import { Building2 } from 'lucide-react';
import { useAuth } from '../context/auth-context';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n/language-context';
import DashboardLayout from '../layouts/DashboardLayout';
import api, { renameBusiness, deleteBusiness, restoreBusiness, fetchDeletedBusinesses, getDeduped } from '../services/api';
import { useBusiness } from '../context/business-context';
import { validateUpiId } from '../utils/upi';

// ─── Shared micro-components ─────────────────────────────────────────────
function SectionCard({ children }) {
  return (
    <div
      className="card-3d"
      style={{ padding: '28px', borderRadius: '20px', border: '1px solid #C7D2FE', boxShadow: '0 4px 0 #C7D2FE, 0 12px 24px rgba(49,46,129,.12)' }}
    >
      {children}
    </div>
  );
}

function SectionTitle({ children }) {
  return (
    <h3 className="card-title">{children}</h3>
  );
}

function SectionDesc({ children }) {
  return (
    <p className="card-subtitle">{children}</p>
  );
}

function FieldLabel({ children, htmlFor }) {
  return (
    <label
      htmlFor={htmlFor}
      className="form-label"
    >
      {children}
    </label>
  );
}

function TextInput({ id, error, ...props }) {
  return (
    <input
      id={id}
      {...props}
      className={`form-input ${error ? 'error' : ''}`}
    />
  );
}

function SelectInput({ id, children, ...props }) {
  return (
    <select
      id={id}
      {...props}
      className="form-input form-select"
    >
      {children}
    </select>
  );
}

function PrimaryBtn({ children, disabled, onClick, type = 'button' }) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="btn-3d btn-3d--primary"
    >
      {children}
    </button>
  );
}

function OutlineBtn({ children, onClick, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="btn-3d btn-3d--ghost"
    >
      {children}
    </button>
  );
}

function Toggle({ checked, onChange, label }) {
  return (
    <label className="flex items-center gap-3 cursor-pointer select-none">
      <div
        className="relative w-10 h-6 rounded-full transition-colors duration-200 flex-shrink-0"
        style={{ background: checked ? 'var(--primary)' : '#D1D5DB' }}
        onClick={() => onChange(!checked)}
      >
        <div
          className="absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform duration-200"
          style={{ transform: checked ? 'translateX(18px)' : 'translateX(2px)' }}
        />
      </div>
      <span className="text-[13.5px]" style={{ color: '#374151' }}>{label}</span>
    </label>
  );
}

// ─── Main SettingsPage ─────────────────────────────────────────────────────

export default function SettingsPage() {
  const { user, settings, refreshSettings } = useAuth();
  const { t } = useTranslation();
  const { activeBusiness, version, isTractor } = useBusiness();

  const [activeTab, setActiveTab] = useState('profile');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const initialProfile = {
    name: user?.name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    profilePhoto: user?.profilePhoto || '',
    upiId: user?.upiId || '',
  };

  const [profile, setProfile] = useState(initialProfile);
  const [savedProfile, setSavedProfile] = useState(initialProfile);

  // Load business data from the active Business document, not User.business
  const [business, setBusiness] = useState({
    businessName: activeBusiness?.name || '',
    ownerName: '',
    businessPhone: '',
    businessEmail: '',
    businessAddress: '',
    gstNumber: '',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
  });
  const [savedBusiness, setSavedBusiness] = useState(null);

  const [passwords, setPasswords] = useState({ current: '', newPass: '', confirm: '' });
  const [language, setLanguage] = useState('en');
  const { theme: ctxTheme, setTheme: setThemeCtx, isDark } = useTheme();
  const [theme, setTheme] = useState(ctxTheme);

  // Apply theme immediately when the user picks Light/Dark/System (no save required)
  useEffect(() => {
    if (ctxTheme && ctxTheme !== theme) {
      setTheme(ctxTheme);
    }
    setThemeCtx(theme);
  }, [theme, ctxTheme, setThemeCtx]);
  const [notifications, setNotifications] = useState({
    paymentReminders: user?.notifications?.paymentReminders ?? true,
    overdueAlerts: user?.notifications?.overdueAlerts ?? true,
    dailySummaries: user?.notifications?.dailySummaries ?? true,
    transactionNotifications: user?.notifications?.transactionNotifications ?? true,
    lowStockAlerts: user?.notifications?.lowStockAlerts ?? true,
    morningGreetings: user?.notifications?.morningGreetings ?? true,
    noonGreetings: user?.notifications?.noonGreetings ?? true,
    eveningGreetings: user?.notifications?.eveningGreetings ?? true,
  });
  const [whatsapp, setWhatsapp] = useState({
    connected: user?.whatsapp?.connected ?? false,
    phoneNumberId: user?.whatsapp?.phoneNumberId || '',
    businessAccountId: user?.whatsapp?.businessAccountId || '',
    autoPaymentReminders: user?.whatsapp?.autoPaymentReminders ?? false,
    sendReceipts: user?.whatsapp?.sendReceipts ?? false,
  });
  const [backup, setBackup] = useState({ lastBackup: null, exportType: 'customers' });
  const [deletedBusinesses, setDeletedBusinesses] = useState([]);
  useEffect(() => {
    if (!settings) return;
    const s = settings;
    const loadedProfile = {
      name: s.profile?.name || '',
      email: s.profile?.email || '',
      phone: s.profile?.phone || '',
      profilePhoto: s.profile?.profilePhoto || '',
      upiId: s.profile?.upiId || '',
    };
    setProfile(loadedProfile);
    setSavedProfile(loadedProfile);
    setLanguage(s.preferences?.language || 'en');
    setTheme(s.preferences?.theme || 'system');
    setNotifications((prev) => ({
      ...prev,
      paymentReminders: s.notifications?.paymentReminders ?? true,
      overdueAlerts: s.notifications?.overdueAlerts ?? true,
      dailySummaries: s.notifications?.dailySummaries ?? true,
      transactionNotifications: s.notifications?.transactionNotifications ?? true,
      lowStockAlerts: s.notifications?.lowStockAlerts ?? true,
      morningGreetings: s.notifications?.morningGreetings ?? true,
      noonGreetings: s.notifications?.noonGreetings ?? true,
      eveningGreetings: s.notifications?.eveningGreetings ?? true,
    }));
    setWhatsapp((prev) => ({
      ...prev,
      connected: s.whatsapp?.connected ?? false,
      phoneNumberId: s.whatsapp?.phoneNumberId || '',
      businessAccountId: s.whatsapp?.businessAccountId || '',
      autoPaymentReminders: s.whatsapp?.autoPaymentReminders ?? false,
      sendReceipts: s.whatsapp?.sendReceipts ?? false,
    }));
  }, [settings]);

  // ── Load active business data from Business collection ──
  useEffect(() => {
    let cancelled = false;
    
    // Load active business data from Business collection
    if (activeBusiness) {
      getDeduped(`/businesses/${activeBusiness._id}`)
        .then((res) => {
          if (cancelled) return;
          const biz = res.data?.business || res.data;
          const loadedBusiness = {
            businessName: biz.name || '',
            ownerName: biz.ownerName || '',
            businessPhone: biz.phone || '',
            businessEmail: biz.businessEmail || '',
            businessAddress: biz.address || '',
            gstNumber: biz.gstNumber || '',
            currency: biz.currency || 'INR',
            timezone: biz.timezone || 'Asia/Kolkata',
          };
          setBusiness(loadedBusiness);
          setSavedBusiness(loadedBusiness);
        })
        .catch(() => {});
    } else {
      setBusiness({
        businessName: '',
        ownerName: '',
        businessPhone: '',
        businessEmail: '',
        businessAddress: '',
        gstNumber: '',
        currency: 'INR',
        timezone: 'Asia/Kolkata',
      });
      setSavedBusiness(null);
    }

    // Load recently deleted businesses
    fetch('/api/businesses/deleted')
      .then((r) => r.json())
      .then((d) => { if (d.success) setDeletedBusinesses(d.deleted || []); })
      .catch(() => {});

    return () => { cancelled = true; };
  }, [activeBusiness?.version ?? 0, version]); // reload when active business changes

  // ── Save dispatcher ──
  const saveSettings = async (section) => {
    setIsSaving(true);
    setError(null);
    setSuccess(null);
    try {
      if (section === 'profile') {
        await api.put('/settings/profile', profile);
        setSavedProfile(profile);
        await refreshSettings();
      } else if (section === 'business') {
        // Use Business API: PUT /businesses/:activeId (same as switcher's Rename)
        if (!activeBusiness) throw new Error('No active business');
        await api.put(`/businesses/${activeBusiness._id}`, { name: business.businessName });
        setSavedBusiness(business);
        // Refetch businesses so header/switcher update immediately
        // BusinessContext.refresh() is not exposed, so we dispatch a custom event
        window.dispatchEvent(new CustomEvent('business:updated', { detail: { businessId: activeBusiness._id } }));
      } else if (section === 'preferences') {
        await api.put('/settings/preferences', { language, theme, notifications });
        await refreshSettings();
      } else if (section === 'whatsapp') {
        await api.put('/settings/whatsapp', whatsapp);
        await refreshSettings();
      } else if (section === 'password') {
        await api.put('/settings/password', {
          currentPassword: passwords.current,
          newPassword: passwords.newPass,
        });
        setPasswords({ current: '', newPass: '', confirm: '' });
      }
      setSuccess('Settings saved successfully');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to save settings');
    } finally {
      setIsSaving(false);
    }
  };

  // ── Field updaters ──
  const updateProfile = (field, value) => setProfile((p) => ({ ...p, [field]: value }));
  const updateBusiness = (field, value) => setBusiness((p) => ({ ...p, [field]: value }));
  const updateNotifications = (field, value) => setNotifications((p) => ({ ...p, [field]: value }));
  const updateWhatsapp = (field, value) => setWhatsapp((p) => ({ ...p, [field]: value }));

  // ── Tab definitions ──
  const TABS = [
    { key: 'profile',       label: t('settings.myProfile') || 'Profile' },
    { key: 'business',      label: t('settings.business') || 'Business' },
    { key: 'language',      label: t('settings.languageAppearance') || 'Language' },
    { key: 'notifications', label: t('settings.notifications') || 'Notifications' },
    { key: 'security',      label: t('settings.security') || 'Security' },
    { key: 'whatsapp',      label: t('settings.whatsapp') || 'WhatsApp' },
    { key: 'data',          label: t('settings.dataBackup') || 'Data & Backup' },
  ];

  // ── Tab content renderers ──

  const renderProfile = () => (
    <SectionCard>
      <SectionTitle>{t('settings.myProfile') || 'My Profile'}</SectionTitle>
      <SectionDesc>{t('settings.profileDesc') || 'Update your personal account information'}</SectionDesc>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div>
          <FieldLabel htmlFor="p-name">{t('settings.fullName') || 'Full Name'}</FieldLabel>
          <TextInput
            id="p-name"
            type="text"
            placeholder="Ramesh Kumar"
            value={profile.name}
            onChange={(e) => updateProfile('name', e.target.value)}
          />
        </div>
        <div>
          <FieldLabel htmlFor="p-email">{t('settings.emailAddress') || 'Email Address'}</FieldLabel>
          <TextInput
            id="p-email"
            type="email"
            placeholder="ramesh@example.com"
            value={profile.email}
            onChange={(e) => updateProfile('email', e.target.value)}
          />
        </div>
        <div>
          <FieldLabel htmlFor="p-phone">{t('settings.mobileNumber') || 'Mobile Number'}</FieldLabel>
          <TextInput
            id="p-phone"
            type="tel"
            placeholder="98765 43210"
            value={profile.phone}
            onChange={(e) => updateProfile('phone', e.target.value)}
            maxLength={10}
          />
        </div>
        <div>
          <FieldLabel htmlFor="p-upi">{t('settings.upiId') || 'UPI ID'}</FieldLabel>
          <TextInput
            id="p-upi"
            type="text"
            placeholder="ramesh@upi"
            value={profile.upiId}
            onChange={(e) => updateProfile('upiId', e.target.value)}
            error={profile.upiId && !validateUpiId(profile.upiId)}
          />
          {profile.upiId && !validateUpiId(profile.upiId) && (
             <p className="mt-1 text-[11.5px] text-[var(--danger)]">Invalid UPI ID</p>
          )}
        </div>
        <div>
          <FieldLabel>{t('settings.changePhoto') || 'Profile Photo'}</FieldLabel>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) updateProfile('profilePhoto', URL.createObjectURL(file));
            }}
            className="w-full text-[13px] text-slate-500 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-[13px] file:font-semibold file:text-white cursor-pointer"
            style={{ '--file-bg': 'var(--primary)' }}
          />
        </div>
      </div>
      <div className="flex justify-end gap-3 pt-2 border-t" style={{ borderColor: 'var(--color-border)' }}>
        <OutlineBtn onClick={() => setProfile(savedProfile)}>{t('common.cancel') || 'Cancel'}</OutlineBtn>
        <PrimaryBtn onClick={() => saveSettings('profile')} disabled={isSaving}>
          {isSaving ? 'Saving…' : t('common.saveChanges') || 'Save Changes'}
        </PrimaryBtn>
      </div>
    </SectionCard>
  );

  const renderBusiness = () => (
    <>
      <SectionCard>
        <div className="flex items-center justify-between mb-4">
          <div>
            <SectionTitle>{t('settings.business') || 'Business'}</SectionTitle>
            <SectionDesc>{t('settings.businessDesc') || 'Your business details and preferences'}</SectionDesc>
          </div>
          <button
            type="button"
            onClick={() => navigate('/add-business')}
            className="inline-flex items-center gap-2 px-5 text-white font-semibold rounded-xl transition cursor-pointer"
            style={{ background: '#4F46E5', height: '48px' }}
          >
            <Building2 size={18} /> Create Business
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div>
            <FieldLabel htmlFor="b-name">{t('settings.businessName') || 'Business Name'}</FieldLabel>
            <TextInput
              id="b-name"
              placeholder={isTractor 
                ? t('settings.tractorBusinessNamePlaceholder') || 'Sharma Tractor Services'
                : t('settings.shopBusinessNamePlaceholder') || 'Kumar General Store'
              }
              value={business.businessName}
              onChange={(e) => updateBusiness('businessName', e.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="b-owner">{t('settings.businessOwnerName') || 'Owner Name'}</FieldLabel>
            <TextInput
              id="b-owner"
              placeholder="Ramesh Kumar"
              value={business.ownerName}
              onChange={(e) => updateBusiness('ownerName', e.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="b-phone">{t('settings.businessPhone') || 'Business Phone'}</FieldLabel>
            <TextInput
              id="b-phone"
              type="tel"
              placeholder={isTractor 
                ? t('settings.tractorPhonePlaceholder') || '98765 43210'
                : t('settings.shopPhonePlaceholder') || '98765 43210'
              }
              value={business.businessPhone}
              onChange={(e) => updateBusiness('businessPhone', e.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="b-email">{t('settings.businessEmail') || 'Business Email'}</FieldLabel>
            <TextInput
              id="b-email"
              type="email"
              placeholder={isTractor 
                ? t('settings.tractorEmailPlaceholder') || 'optional: name@example.com'
                : t('settings.shopEmailPlaceholder') || 'store@example.com'
              }
              value={business.businessEmail}
              onChange={(e) => updateBusiness('businessEmail', e.target.value)}
            />
          </div>
          <div className="md:col-span-2">
            <FieldLabel htmlFor="b-addr">{t('settings.businessAddress') || 'Address'}</FieldLabel>
            <TextInput
              id="b-addr"
              placeholder={isTractor 
                ? t('settings.tractorAddressPlaceholder') || 'Village, Tehsil, District'
                : t('settings.shopAddressPlaceholder') || 'Shop No. 5, Main Market'
              }
              value={business.businessAddress}
              onChange={(e) => updateBusiness('businessAddress', e.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="b-gst">{t('settings.gstNumber') || 'GST Number'}</FieldLabel>
            <TextInput
              id="b-gst"
              placeholder="22AAAAA0000A1Z5"
              value={business.gstNumber}
              onChange={(e) => updateBusiness('gstNumber', e.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="b-currency">{t('settings.currency') || 'Currency'}</FieldLabel>
            <SelectInput
              id="b-currency"
              value={business.currency}
              onChange={(e) => updateBusiness('currency', e.target.value)}
            >
              <option value="INR">Indian Rupee (₹)</option>
              <option value="USD">US Dollar ($)</option>
              <option value="EUR">Euro (€)</option>
            </SelectInput>
          </div>
          <div>
            <FieldLabel htmlFor="b-tz">{t('settings.timeZone') || 'Timezone'}</FieldLabel>
            <SelectInput
              id="b-tz"
              value={business.timezone}
              onChange={(e) => updateBusiness('timezone', e.target.value)}
            >
              <option value="Asia/Kolkata">India (IST, UTC+5:30)</option>
              <option value="UTC">UTC</option>
              <option value="US/Eastern">US Eastern</option>
            </SelectInput>
          </div>
        </div>
        <div className="flex justify-end gap-3 pt-4 border-t" style={{ borderColor: 'var(--color-border)' }}>
          <OutlineBtn onClick={() => setBusiness(savedBusiness)}>{t('common.cancel') || 'Cancel'}</OutlineBtn>
          <PrimaryBtn onClick={() => saveSettings('business')} disabled={isSaving}>
            {isSaving ? 'Saving…' : t('common.saveChanges') || 'Save Changes'}
          </PrimaryBtn>
        </div>
      </SectionCard>

      {/* Recently Deleted */}
      <SectionCard>
        <SectionTitle>{t('settings.business') || 'Business'} — {t('settings.recentlyDeleted') || 'Recently Deleted'}</SectionTitle>
        <SectionDesc>{t('settings.recentlyDeletedDesc') || 'Businesses deleted in the last 30 days can be restored.'}</SectionDesc>
        {deletedBusinesses.length === 0 ? (
          <p className="text-[13px] text-[var(--color-text-muted)] py-4 text-center">{t('settings.noDeletedBusinesses') || 'No recently deleted businesses.'}</p>
        ) : (
          <div className="space-y-2">
            {deletedBusinesses.map((biz) => {
              const daysLeft = Math.max(0, 30 - Math.ceil((Date.now() - new Date(biz.deletedAt).getTime()) / (86400 * 1000)));
              return (
                <div
                  key={biz._id}
                  className="flex items-center justify-between px-4 py-3 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)]"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-[13.5px] font-semibold text-[var(--color-text-primary)]">{biz.name}</p>
                    <p className="text-[12px] text-[var(--color-text-muted)]">
                      {t('settings.deletedAgo', { count: daysLeft })} · {t('settings.daysLeftToRestore', { count: daysLeft })}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestore(biz)}
                    className="px-4 py-2 rounded-xl text-[12.5px] font-semibold text-[var(--success)] hover:bg-[var(--success-soft)] transition border border-[var(--success-border)]"
                  >
                    {t('settings.restore') || 'Restore'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>
    </>
  );

  const renderLanguage = () => (
    <SectionCard>
      <SectionTitle>{t('settings.languageAppearance') || 'Language & Appearance'}</SectionTitle>
      <SectionDesc>{t('settings.languageDesc') || 'Choose your preferred language and display theme'}</SectionDesc>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div>
          <FieldLabel htmlFor="l-lang">{t('settings.language') || 'Language'}</FieldLabel>
          <SelectInput
            id="l-lang"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            <option value="en">{t('common.en') || 'English'}</option>
            <option value="hi">{t('common.hi') || 'हिन्दी (Hindi)'}</option>
            <option value="hinglish">{t('common.hinglish') || 'Hinglish'}</option>
            <option value="mr">{t('common.mr') || 'मराठी (Marathi)'}</option>
            <option value="gu">{t('common.gu') || 'ગુજરાતી (Gujarati)'}</option>
          </SelectInput>
        </div>
        <div>
          <FieldLabel htmlFor="l-theme">{t('settings.theme') || 'Theme'}</FieldLabel>
          <SelectInput
            id="l-theme"
            value={theme}
            onChange={(e) => {
              setTheme(e.target.value);
              const v = e.target.value;
              const resolved = v === 'system'
                ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
                : v;
              setThemeCtx(resolved);
            }}
          >
            <option value="light">{t('settings.themeLight') || 'Light'}</option>
            <option value="dark">{t('settings.themeDark') || 'Dark'}</option>
            <option value="system">{t('settings.themeSystem') || 'System Default'}</option>
          </SelectInput>
        </div>
      </div>
      <div className="flex justify-end gap-3 pt-4 border-t" style={{ borderColor: 'var(--color-border)' }}>
        <PrimaryBtn onClick={() => saveSettings('preferences')} disabled={isSaving}>
          {isSaving ? 'Saving…' : t('common.saveChanges') || 'Save Changes'}
        </PrimaryBtn>
      </div>
    </SectionCard>
  );

  const renderNotifications = () => {
    const items = [
      { key: 'paymentReminders',       label: t('settings.paymentReminders') || 'Payment Reminders' },
      { key: 'overdueAlerts',          label: t('settings.overdueAlerts') || 'Overdue Alerts' },
      { key: 'dailySummaries',         label: t('settings.dailySummaries') || 'Daily Summaries' },
      { key: 'transactionNotifications', label: t('settings.transactionNotifications') || 'Transaction Notifications' },
      { key: 'lowStockAlerts',         label: t('settings.lowStockAlerts') || 'Low Stock Alerts' },
      { key: 'morningGreetings',       label: t('settings.morningGreetings') || 'Morning Greetings' },
      { key: 'noonGreetings',          label: t('settings.noonGreetings') || 'Afternoon Greetings' },
      { key: 'eveningGreetings',       label: t('settings.eveningGreetings') || 'Evening Greetings' },
    ];
    return (
      <SectionCard>
        <SectionTitle>{t('settings.notifications') || 'Notifications'}</SectionTitle>
        <SectionDesc>{t('settings.notifyDesc') || 'Control which notifications you receive'}</SectionDesc>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          {items.map(({ key, label }) => (
            <Toggle
              key={key}
              checked={notifications[key]}
              onChange={(val) => updateNotifications(key, val)}
              label={label}
            />
          ))}
        </div>
        <div className="flex justify-end pt-4 border-t" style={{ borderColor: 'var(--color-border)' }}>
          <PrimaryBtn onClick={() => saveSettings('preferences')} disabled={isSaving}>
            {isSaving ? 'Saving…' : t('common.saveChanges') || 'Save Changes'}
          </PrimaryBtn>
        </div>
      </SectionCard>
    );
  };

  const renderSecurity = () => {
    const passwordsMatch = passwords.newPass.length > 0 && passwords.newPass === passwords.confirm;
    return (
      <SectionCard>
        <SectionTitle>{t('settings.security') || 'Security'}</SectionTitle>
        <SectionDesc>{t('settings.securityDesc') || 'Change your account password'}</SectionDesc>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div>
            <FieldLabel htmlFor="s-cur">{t('settings.currentPassword') || 'Current Password'}</FieldLabel>
            <TextInput
              id="s-cur"
              type="password"
              placeholder="••••••••"
              value={passwords.current}
              onChange={(e) => setPasswords((p) => ({ ...p, current: e.target.value }))}
            />
          </div>
          <div>
            <FieldLabel htmlFor="s-new">{t('settings.newPassword') || 'New Password'}</FieldLabel>
            <TextInput
              id="s-new"
              type="password"
              placeholder="••••••••"
              value={passwords.newPass}
              onChange={(e) => setPasswords((p) => ({ ...p, newPass: e.target.value }))}
            />
          </div>
          <div>
            <FieldLabel htmlFor="s-conf">{t('settings.confirmPassword') || 'Confirm Password'}</FieldLabel>
            <TextInput
              id="s-conf"
              type="password"
              placeholder="••••••••"
              value={passwords.confirm}
              onChange={(e) => setPasswords((p) => ({ ...p, confirm: e.target.value }))}
            />
          </div>
        </div>
        {passwords.newPass && !passwordsMatch && (
          <p className="text-[12.5px] mb-4 font-medium text-[var(--danger)]">
            {t('settings.passwordsMismatch') || 'New passwords do not match'}
          </p>
        )}
        <div className="flex justify-end gap-3 pt-4 border-t" style={{ borderColor: 'var(--color-border)' }}>
          <OutlineBtn onClick={() => setPasswords({ current: '', newPass: '', confirm: '' })}>
            {t('common.cancel') || 'Cancel'}
          </OutlineBtn>
          <PrimaryBtn
            onClick={() => saveSettings('password')}
            disabled={isSaving || !passwordsMatch || !passwords.current}
          >
            {isSaving ? 'Saving…' : t('settings.changePassword') || 'Change Password'}
          </PrimaryBtn>
        </div>
      </SectionCard>
    );
  };

  const renderWhatsApp = () => (
    <SectionCard>
      <SectionTitle>{t('settings.whatsapp') || 'WhatsApp Business'}</SectionTitle>
      <SectionDesc>{t('settings.whatsappDesc') || 'Connect your WhatsApp Business account for automated reminders'}</SectionDesc>

      {whatsapp.connected ? (
        <div className="mb-6 space-y-3">
          <div
            className="flex items-center gap-2 px-4 py-3 rounded-xl"
            style={{ background: 'var(--success-soft)', border: '1px solid var(--success-border)' }}
          >
            <div className="w-2 h-2 rounded-full" style={{ background: 'var(--success)' }} />
            <span className="text-[13.5px] font-semibold" style={{ color: 'var(--success-text)' }}>
              {t('settings.whatsappConnected') || 'WhatsApp Connected'}
            </span>
          </div>
          <p className="text-[13px]" style={{ color: 'var(--color-text-muted)' }}>
            {t('settings.businessAccountId') || 'Business Account ID'}:{' '}
            <span className="font-mono font-semibold" style={{ color: 'var(--color-text-primary)' }}>
              {whatsapp.businessAccountId || '—'}
            </span>
          </p>
          <OutlineBtn onClick={() => updateWhatsapp('connected', false)}>
            {t('settings.logoutAllDevices') || 'Disconnect WhatsApp'}
          </OutlineBtn>
        </div>
      ) : (
        <div className="space-y-4 mb-6">
          <div
            className="px-4 py-3 rounded-xl text-[13px]"
            style={{ background: 'var(--warning-soft)', border: '1px solid var(--warning-border)', color: 'var(--warning-text)' }}
          >
            {t('settings.whatsappCredentialsRequired') || 'WhatsApp Business API credentials are required. Configure them in your backend environment.'}
          </div>
          <div>
            <FieldLabel htmlFor="wa-pid">{t('settings.phoneNumberId') || 'Phone Number ID'}</FieldLabel>
            <TextInput
              id="wa-pid"
              placeholder="Enter Phone Number ID"
              value={whatsapp.phoneNumberId}
              onChange={(e) => updateWhatsapp('phoneNumberId', e.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="wa-baid">{t('settings.businessAccountId') || 'Business Account ID'}</FieldLabel>
            <TextInput
              id="wa-baid"
              placeholder="Enter Business Account ID"
              value={whatsapp.businessAccountId}
              onChange={(e) => updateWhatsapp('businessAccountId', e.target.value)}
            />
          </div>
          <div className="space-y-3 pt-1">
            <Toggle
              checked={whatsapp.autoPaymentReminders}
              onChange={(val) => updateWhatsapp('autoPaymentReminders', val)}
              label={t('settings.autoReminders') || 'Auto Payment Reminders'}
            />
            <Toggle
              checked={whatsapp.sendReceipts}
              onChange={(val) => updateWhatsapp('sendReceipts', val)}
              label={t('settings.sendReceipts') || 'Send Payment Receipts'}
            />
          </div>
          <div className="flex justify-end pt-2">
            <PrimaryBtn onClick={() => saveSettings('whatsapp')} disabled={isSaving}>
              {isSaving ? 'Saving…' : t('settings.connect') || 'Connect WhatsApp'}
            </PrimaryBtn>
          </div>
        </div>
      )}
    </SectionCard>
  );

  const renderDataBackup = () => (
    <SectionCard>
      <SectionTitle>{t('settings.dataBackup') || 'Data & Backup'}</SectionTitle>
      <SectionDesc>{t('settings.dataDesc') || 'Export your data and manage backups'}</SectionDesc>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6">
        {[
          { type: 'customers',     label: t('settings.exportCustomers') || 'Export Customers' },
          { type: 'transactions',  label: t('settings.exportTransactions') || 'Export Transactions' },
          { type: 'financial',     label: t('settings.exportFinancial') || 'Export Financial' },
        ].map(({ type, label }) => (
          <button
            key={type}
            onClick={() => setBackup((b) => ({ ...b, exportType: type }))}
            className="flex flex-col items-center justify-center gap-2 p-4 rounded-xl border transition text-[13.5px] font-semibold"
            style={{
              borderColor: backup.exportType === type ? 'var(--primary)' : 'var(--color-border)',
              background: backup.exportType === type ? 'var(--primary-soft)' : 'white',
              color: backup.exportType === type ? 'var(--primary)' : 'var(--color-text-primary)',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between p-4 rounded-xl" style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)' }}>
        <div>
          <p className="text-[13.5px] font-semibold" style={{ color: 'var(--color-text-primary)' }}>
            {t('settings.lastBackup') || 'Last Backup'}
          </p>
          <p className="text-[12.5px]" style={{ color: 'var(--color-text-muted)' }}>
            {backup.lastBackup
              ? new Date(backup.lastBackup).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
              : t('settings.noBackup') || 'No backup recorded yet'}
          </p>
        </div>
        <PrimaryBtn onClick={() => alert('Export functionality requires backend integration')}>
          {t('common.export') || 'Export Now'}
        </PrimaryBtn>
      </div>
    </SectionCard>
  );

  const TAB_RENDERS = {
    profile:       renderProfile,
    business:      renderBusiness,
    language:      renderLanguage,
    notifications: renderNotifications,
    security:      renderSecurity,
    whatsapp:      renderWhatsApp,
    data:          renderDataBackup,
  };

  const handleRestore = async (biz) => {
    try {
      const res = await fetch(`/api/businesses/${biz._id}/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (res.ok) {
        setDeletedBusinesses((prev) => prev.filter((b) => b._id !== biz._id));
        setSuccess(t('settings.businessRestored') || 'Business restored successfully.');
        setTimeout(() => setSuccess(null), 3000);
      } else {
        setError(data.message || t('settings.restoreFailed') || 'Restore failed.');
        setTimeout(() => setError(null), 4000);
      }
    } catch {
      setError(t('settings.networkError') || 'Network error. Please try again.');
      setTimeout(() => setError(null), 4000);
    }
  };

  return (
    <DashboardLayout breadcrumb={t('nav.settings') || 'Settings'}>
      <div className="pb-8" style={{ maxWidth: '960px', margin: '0 auto' }}>

        {/* Page header */}
        <div className="mb-6">
          <h1 className="text-[22px] font-bold" style={{ color: 'var(--color-text-primary)', letterSpacing: '-0.02em' }}>
            {t('settings.settings') || 'Settings'}
          </h1>
          <p className="text-[13px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
            {t('settings.manageAccount') || 'Manage your account, business profile and preferences'}
          </p>
        </div>

        {/* Alert banners */}
        {error && (
          <div
            className="mb-5 px-4 py-3 rounded-xl text-[13px] font-medium"
            style={{ background: 'var(--danger-soft)', border: '1px solid var(--danger-border)', color: 'var(--danger-text)' }}
          >
            {error}
          </div>
        )}
        {success && (
          <div
            className="mb-5 px-4 py-3 rounded-xl text-[13px] font-medium"
            style={{ background: 'var(--success-soft)', border: '1px solid var(--success-border)', color: 'var(--success-text)' }}
          >
            {success}
          </div>
        )}

        {/* Tab nav */}
        <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-white mb-6" style={{ border: '1px solid #E6E7F0', boxShadow: '0 2px 8px rgba(32,32,68,0.04)' }}>
          {TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className="px-4 py-2.5 rounded-xl text-[13.5px] font-semibold transition cursor-pointer"
                style={
                  active
                    ? { background: '#5946D2', color: '#FFFFFF', boxShadow: '0 4px 12px rgba(89,70,210,0.25)' }
                    : { background: 'transparent', color: '#202044', border: '1px solid transparent' }
                }
                onMouseEnter={(e) => {
                  if (!active) e.currentTarget.style.background = '#F5F6FB';
                }}
                onMouseLeave={(e) => {
                  if (!active) e.currentTarget.style.background = 'transparent';
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Active tab content */}
        {TAB_RENDERS[activeTab]?.()}
      </div>
    </DashboardLayout>
  );
}