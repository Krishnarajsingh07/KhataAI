const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'client', 'src', 'pages', 'SettingsPage.jsx');
let content = fs.readFileSync(filePath, 'utf8');

// Fix 1: renderProfile - SectionTitle and SectionDesc
content = content.replace(
  `      <SectionTitle>{t('myProfile') || 'My Profile'}</SectionTitle>
      <SectionDesc>{t('profileDesc') || 'Update your personal account information'}</SectionDesc>`,
  `      <SectionTitle>{t('settings.myProfile') || 'My Profile'}</SectionTitle>
      <SectionDesc>{t('settings.profileDesc') || 'Update your personal account information'}</SectionDesc>`
);

// Fix 2: renderProfile - buttons
content = content.replace(
  `      <div className="flex justify-end gap-3 pt-2 border-t" style={{ borderColor: '#F3F4F6' }}>
        <OutlineBtn onClick={() => setProfile(savedProfile)}>{t('cancel') || 'Cancel'}</OutlineBtn>
        <PrimaryBtn onClick={() => saveSettings('profile')} disabled={isSaving}>
          {isSaving ? 'Saving…' : t('saveChanges') || 'Save Changes'}
        </PrimaryBtn>
      </div>`,
  `      <div className="flex justify-end gap-3 pt-2 border-t" style={{ borderColor: '#F3F4F6' }}>
        <OutlineBtn onClick={() => setProfile(savedProfile)}>{t('common.cancel') || 'Cancel'}</OutlineBtn>
        <PrimaryBtn onClick={() => saveSettings('profile')} disabled={isSaving}>
          {isSaving ? 'Saving…' : t('common.saveChanges') || 'Save Changes'}
        </PrimaryBtn>
      </div>`
);

// Fix 3: renderBusiness - SectionTitle and SectionDesc
content = content.replace(
  `      <SectionTitle>{t('business') || 'Business'}</SectionTitle>
        <SectionDesc>{t('businessDesc') || 'Your business details and preferences'}</SectionDesc>`,
  `      <SectionTitle>{t('settings.business') || 'Business'}</SectionTitle>
        <SectionDesc>{t('settings.businessDesc') || 'Your business details and preferences'}</SectionDesc>`
);

// Fix 4: renderBusiness - buttons
content = content.replace(
  `        <div className="flex justify-end gap-3 pt-4 border-t" style={{ borderColor: '#F3F4F6' }}>
          <OutlineBtn onClick={() => setBusiness(savedBusiness)}>{t('cancel') || 'Cancel'}</OutlineBtn>
          <PrimaryBtn onClick={() => saveSettings('business')} disabled={isSaving}>
            {isSaving ? 'Saving…' : t('saveChanges') || 'Save Changes'}
          </PrimaryBtn>
        </div>`,
  `        <div className="flex justify-end gap-3 pt-4 border-t" style={{ borderColor: '#F3F4F6' }}>
          <OutlineBtn onClick={() => setBusiness(savedBusiness)}>{t('common.cancel') || 'Cancel'}</OutlineBtn>
          <PrimaryBtn onClick={() => saveSettings('business')} disabled={isSaving}>
            {isSaving ? 'Saving…' : t('common.saveChanges') || 'Save Changes'}
          </PrimaryBtn>
        </div>`
);

// Fix 5: Recently Deleted
content = content.replace(
  `      <SectionTitle>Recently Deleted</SectionTitle>
        <SectionDesc>Businesses deleted in the last 30 days can be restored.</SectionDesc>`,
  `      <SectionTitle>{t('settings.business') || 'Business'} — Recently Deleted</SectionTitle>
        <SectionDesc>Businesses deleted in the last 30 days can be restored.</SectionDesc>`
);

// Fix 6: renderLanguage - SectionTitle and SectionDesc
content = content.replace(
  `  const renderLanguage = () => (
    <SectionCard>
      <SectionTitle>{t('languageAppearance') || 'Language & Appearance'}</SectionTitle>
      <SectionDesc>{t('languageDesc') || 'Choose your preferred language and display theme'}</SectionDesc>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div>
          <FieldLabel htmlFor="l-lang">{t('language') || 'Language'}</FieldLabel>`,
  `  const renderLanguage = () => (
    <SectionCard>
      <SectionTitle>{t('settings.languageAppearance') || 'Language & Appearance'}</SectionTitle>
      <SectionDesc>{t('settings.languageDesc') || 'Choose your preferred language and display theme'}</SectionDesc>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div>
          <FieldLabel htmlFor="l-lang">{t('settings.language') || 'Language'}</FieldLabel>`
);

// Fix 7: renderLanguage - language options
content = content.replace(
  `          <SelectInput
            id="l-lang"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            <option value="en">{t('en') || 'English'}</option>
            <option value="hi">{t('hi') || 'हिंदी (Hindi)'}</option>
            <option value="hinglish">{t('hinglish') || 'Hinglish'}</option>
            <option value="mr">{t('mr') || 'मराठी (Marathi)'}</option>
            <option value="gu">{t('gu') || 'गुजराती (Gujarati)'}</option>
          </SelectInput>`,
  `          <SelectInput
            id="l-lang"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            <option value="en">{t('common.en') || 'English'}</option>
            <option value="hi">{t('common.hi') || 'हिन्दी (Hindi)'}</option>
            <option value="hinglish">{t('common.hinglish') || 'Hinglish'}</option>
            <option value="mr">{t('common.mr') || 'मराठी (Marathi)'}</option>
            <option value="gu">{t('common.gu') || 'ગુજરાતી (Gujarati)'}</option>
          </SelectInput>`
);

// Fix 8: renderLanguage - theme options
content = content.replace(
  `        <div>
          <FieldLabel htmlFor="l-theme">{t('theme') || 'Theme'}</FieldLabel>
          <SelectInput
            id="l-theme"
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
          >
            <option value="light">{t('light') || 'Light'}</option>
            <option value="dark">{t('dark') || 'Dark'}</option>
            <option value="system">{t('system') || 'System Default'}</option>
          </SelectInput>`,
  `        <div>
          <FieldLabel htmlFor="l-theme">{t('settings.theme') || 'Theme'}</FieldLabel>
          <SelectInput
            id="l-theme"
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
          >
            <option value="light">{t('settings.themeLight') || 'Light'}</option>
            <option value="dark">{t('settings.themeDark') || 'Dark'}</option>
            <option value="system">{t('settings.themeSystem') || 'System Default'}</option>
          </SelectInput>`
);

// Fix 9: renderLanguage - button
content = content.replace(
  `      <div className="flex justify-end gap-3 pt-4 border-t" style={{ borderColor: '#F3F4F6' }}>
        <PrimaryBtn onClick={() => saveSettings('preferences')} disabled={isSaving}>
          {isSaving ? 'Saving…' : t('saveChanges') || 'Save Changes'}
        </PrimaryBtn>
      </div>`,
  `      <div className="flex justify-end gap-3 pt-4 border-t" style={{ borderColor: '#F3F4F6' }}>
        <PrimaryBtn onClick={() => saveSettings('preferences')} disabled={isSaving}>
          {isSaving ? 'Saving…' : t('common.saveChanges') || 'Save Changes'}
        </PrimaryBtn>
      </div>`
);

// Fix 10: renderNotifications - items
content = content.replace(
  `  const renderNotifications = () => {
    const items = [
      { key: 'paymentReminders',       label: t('paymentReminders') || 'Payment Reminders' },
      { key: 'overdueAlerts',          label: t('overdueAlerts') || 'Overdue Alerts' },
      { key: 'dailySummaries',         label: t('dailySummaries') || 'Daily Summaries' },
      { key: 'transactionNotifications', label: t('transactionNotifications') || 'Transaction Notifications' },
      { key: 'lowStockAlerts',         label: t('lowStockAlerts') || 'Low Stock Alerts' },
      { key: 'morningGreetings',       label: t('morningGreetings') || 'Morning Greetings' },
      { key: 'noonGreetings',          label: t('noonGreetings') || 'Afternoon Greetings' },
      { key: 'eveningGreetings',       label: t('eveningGreetings') || 'Evening Greetings' },
    ];
    return (
      <SectionCard>
        <SectionTitle>{t('notifications') || 'Notifications'}</SectionTitle>
        <SectionDesc>{t('notifyDesc') || 'Control which notifications you receive'}</SectionDesc>`,
  `  const renderNotifications = () => {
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
        <SectionDesc>{t('settings.notifyDesc') || 'Control which notifications you receive'}</SectionDesc>`
);

// Fix 11: renderNotifications - button
content = content.replace(
  `        <div className="flex justify-end pt-4 border-t" style={{ borderColor: '#F3F4F6' }}>
          <PrimaryBtn onClick={() => saveSettings('preferences')} disabled={isSaving}>
            {isSaving ? 'Saving…' : t('saveChanges') || 'Save Changes'}
          </PrimaryBtn>
        </div>`,
  `        <div className="flex justify-end pt-4 border-t" style={{ borderColor: '#F3F4F6' }}>
          <PrimaryBtn onClick={() => saveSettings('preferences')} disabled={isSaving}>
            {isSaving ? 'Saving…' : t('common.saveChanges') || 'Save Changes'}
          </PrimaryBtn>
        </div>`
);

// Fix 12: renderSecurity - SectionTitle and SectionDesc
content = content.replace(
  `  const renderSecurity = () => {
    const passwordsMatch = passwords.newPass.length > 0 && passwords.newPass === passwords.confirm;
    return (
      <SectionCard>
        <SectionTitle>{t('security') || 'Security'}</SectionTitle>
        <SectionDesc>{t('securityDesc') || 'Change your account password'}</SectionDesc>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div>
            <FieldLabel htmlFor="s-cur">{t('currentPassword') || 'Current Password'}</FieldLabel>`,
  `  const renderSecurity = () => {
    const passwordsMatch = passwords.newPass.length > 0 && passwords.newPass === passwords.confirm;
    return (
      <SectionCard>
        <SectionTitle>{t('settings.security') || 'Security'}</SectionTitle>
        <SectionDesc>{t('settings.securityDesc') || 'Change your account password'}</SectionDesc>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div>
            <FieldLabel htmlFor="s-cur">{t('settings.currentPassword') || 'Current Password'}</FieldLabel>`
);

// Fix 13: renderSecurity - buttons
content = content.replace(
  `        <div className="flex justify-end gap-3 pt-4 border-t" style={{ borderColor: '#F3F4F6' }}>
          <OutlineBtn onClick={() => setPasswords({ current: '', newPass: '', confirm: '' })}>
            {t('cancel') || 'Cancel'}
          </OutlineBtn>
          <PrimaryBtn
            onClick={() => saveSettings('password')}
            disabled={isSaving || !passwordsMatch || !passwords.current}
          >
            {isSaving ? 'Saving…' : t('changePassword') || 'Change Password'}
          </PrimaryBtn>
        </div>`,
  `        <div className="flex justify-end gap-3 pt-4 border-t" style={{ borderColor: '#F3F4F6' }}>
          <OutlineBtn onClick={() => setPasswords({ current: '', newPass: '', confirm: '' })}>
            {t('common.cancel') || 'Cancel'}
          </OutlineBtn>
          <PrimaryBtn
            onClick={() => saveSettings('password')}
            disabled={isSaving || !passwordsMatch || !passwords.current}
          >
            {isSaving ? 'Saving…' : t('settings.changePassword') || 'Change Password'}
          </PrimaryBtn>
        </div>`
);

// Fix 14: renderWhatsApp - SectionTitle and SectionDesc
content = content.replace(
  `  const renderWhatsApp = () => (
    <SectionCard>
      <SectionTitle>{t('whatsapp') || 'WhatsApp Business'}</SectionTitle>
      <SectionDesc>{t('whatsappDesc') || 'Connect your WhatsApp Business account for automated reminders'}</SectionDesc>`,
  `  const renderWhatsApp = () => (
    <SectionCard>
      <SectionTitle>{t('settings.whatsapp') || 'WhatsApp Business'}</SectionTitle>
      <SectionDesc>{t('settings.whatsappDesc') || 'Connect your WhatsApp Business account for automated reminders'}</SectionDesc>`
);

// Fix 15: renderWhatsApp - connected state
content = content.replace(
  `            <span className="text-[13.5px] font-semibold" style={{ color: '#065F46' }}>
              {t('whatsappConnected') || 'WhatsApp Connected'}
            </span>`,
  `            <span className="text-[13.5px] font-semibold" style={{ color: '#065F46' }}>
              {t('settings.whatsappConnected') || 'WhatsApp Connected'}
            </span>`
);

// Fix 16: renderWhatsApp - businessAccountId
content = content.replace(
  `            {t('businessAccountId') || 'Business Account ID'}:{' '}
            <span className="font-mono font-semibold" style={{ color: '#1F2937' }}>
              {whatsapp.businessAccountId || '—'}
            </span>`,
  `            {t('settings.businessAccountId') || 'Business Account ID'}:{' '}
            <span className="font-mono font-semibold" style={{ color: '#1F2937' }}>
              {whatsapp.businessAccountId || '—'}
            </span>`
);

// Fix 17: renderWhatsApp - logout button
content = content.replace(
  `          <OutlineBtn onClick={() => updateWhatsapp('connected', false)}>
            {t('logoutAllDevices') || 'Disconnect WhatsApp'}
          </OutlineBtn>`,
  `          <OutlineBtn onClick={() => updateWhatsapp('connected', false)}>
            {t('settings.logoutAllDevices') || 'Disconnect WhatsApp'}
          </OutlineBtn>`
);

// Fix 18: renderWhatsApp - phoneNumberId
content = content.replace(
  `          <div>
            <FieldLabel htmlFor="wa-pid">{t('phoneNumberId') || 'Phone Number ID'}</FieldLabel>`,
  `          <div>
            <FieldLabel htmlFor="wa-pid">{t('settings.phoneNumberId') || 'Phone Number ID'}</FieldLabel>`
);

// Fix 19: renderWhatsApp - toggles
content = content.replace(
  `            <Toggle
              checked={whatsapp.autoPaymentReminders}
              onChange={(val) => updateWhatsapp('autoPaymentReminders', val)}
              label={t('autoReminders') || 'Auto Payment Reminders'}
            />
            <Toggle
              checked={whatsapp.sendReceipts}
              onChange={(val) => updateWhatsapp('sendReceipts', val)}
              label={t('sendReceipts') || 'Send Payment Receipts'}
            />`,
  `            <Toggle
              checked={whatsapp.autoPaymentReminders}
              onChange={(val) => updateWhatsapp('autoPaymentReminders', val)}
              label={t('settings.autoReminders') || 'Auto Payment Reminders'}
            />
            <Toggle
              checked={whatsapp.sendReceipts}
              onChange={(val) => updateWhatsapp('sendReceipts', val)}
              label={t('settings.sendReceipts') || 'Send Payment Receipts'}
            />`
);

// Fix 20: renderWhatsApp - connect button
content = content.replace(
  `          <div className="flex justify-end pt-2">
            <PrimaryBtn onClick={() => saveSettings('whatsapp')} disabled={isSaving}>
              {isSaving ? 'Saving…' : t('connect') || 'Connect WhatsApp'}
            </PrimaryBtn>
          </div>`,
  `          <div className="flex justify-end pt-2">
            <PrimaryBtn onClick={() => saveSettings('whatsapp')} disabled={isSaving}>
              {isSaving ? 'Saving…' : t('settings.connect') || 'Connect WhatsApp'}
            </PrimaryBtn>
          </div>`
);

// Fix 21: renderDataBackup - SectionTitle and SectionDesc
content = content.replace(
  `  const renderDataBackup = () => (
    <SectionCard>
      <SectionTitle>{t('dataBackup') || 'Data & Backup'}</SectionTitle>
      <SectionDesc>{t('dataDesc') || 'Export your data and manage backups'}</SectionDesc>`,
  `  const renderDataBackup = () => (
    <SectionCard>
      <SectionTitle>{t('settings.dataBackup') || 'Data & Backup'}</SectionTitle>
      <SectionDesc>{t('settings.dataDesc') || 'Export your data and manage backups'}</SectionDesc>`
);

// Fix 22: renderDataBackup - export types
content = content.replace(
  `        {[          { type: 'customers',     label: t('exportCustomers') || 'Export Customers' },
          { type: 'transactions',  label: t('exportTransactions') || 'Export Transactions' },
          { type: 'financial',     label: t('exportFinancial') || 'Export Financial' },
        ].map(({ type, label }) => (`,
  `        {[          { type: 'customers',     label: t('settings.exportCustomers') || 'Export Customers' },
          { type: 'transactions',  label: t('settings.exportTransactions') || 'Export Transactions' },
          { type: 'financial',     label: t('settings.exportFinancial') || 'Export Financial' },
        ].map(({ type, label }) => (`
);

// Fix 23: renderDataBackup - lastBackup
content = content.replace(
  `          <p className="text-[13.5px] font-semibold" style={{ color: '#1F2937' }}>
            {t('lastBackup') || 'Last Backup'}
          </p>
          <p className="text-[12.5px]" style={{ color: '#6B7280' }}>
            {backup.lastBackup
              ? new Date(backup.lastBackup).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
              : t('noBackup') || 'No backup recorded yet'}
          </p>`,
  `          <p className="text-[13.5px] font-semibold" style={{ color: '#1F2937' }}>
            {t('settings.lastBackup') || 'Last Backup'}
          </p>
          <p className="text-[12.5px]" style={{ color: '#6B7280' }}>
            {backup.lastBackup
              ? new Date(backup.lastBackup).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
              : t('settings.noBackup') || 'No backup recorded yet'}
          </p>`
);

// Fix 24: renderDataBackup - export button
content = content.replace(
  `        <PrimaryBtn onClick={() => alert('Export functionality requires backend integration')}>
          {t('export') || 'Export Now'}
        </PrimaryBtn>`,
  `        <PrimaryBtn onClick={() => alert('Export functionality requires backend integration')}>
          {t('common.export') || 'Export Now'}
        </PrimaryBtn>`
);

// Fix 25: TABS
content = content.replace(
  `  const TABS = [
    { key: 'profile',       label: t('myProfile') || 'Profile' },
    { key: 'business',      label: t('business') || 'Business' },
    { key: 'language',      label: t('languageAppearance') || 'Language' },
    { key: 'notifications', label: t('notifications') || 'Notifications' },
    { key: 'security',      label: t('security') || 'Security' },
    { key: 'whatsapp',      label: t('whatsapp') || 'WhatsApp' },
    { key: 'data',          label: t('dataBackup') || 'Data & Backup' },
  ];`,
  `  const TABS = [
    { key: 'profile',       label: t('settings.myProfile') || 'Profile' },
    { key: 'business',      label: t('settings.business') || 'Business' },
    { key: 'language',      label: t('settings.languageAppearance') || 'Language' },
    { key: 'notifications', label: t('settings.notifications') || 'Notifications' },
    { key: 'security',      label: t('settings.security') || 'Security' },
    { key: 'whatsapp',      label: t('settings.whatsapp') || 'WhatsApp' },
    { key: 'data',          label: t('settings.dataBackup') || 'Data & Backup' },
  ];`
);

// Fix 26: Page title
content = content.replace(
  `        <h1 className="text-[22px] font-bold" style={{ color: '#1F2937', letterSpacing: '-0.02em' }}>
            {t('settings') || 'Settings'}
          </h1>`,
  `        <h1 className="text-[22px] font-bold" style={{ color: '#1F2937', letterSpacing: '-0.02em' }}>
            {t('settings.settings') || 'Settings'}
          </h1>`
);

fs.writeFileSync(filePath, content, 'utf8');
console.log('SettingsPage.jsx updated successfully!');