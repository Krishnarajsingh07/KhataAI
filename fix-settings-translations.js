const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'client', 'src', 'pages', 'SettingsPage.jsx');
let content = fs.readFileSync(filePath, 'utf8');

// Helper function to replace all occurrences
function replaceAll(str, search, replace) {
  return str.split(search).join(replace);
}

// 1. Fix renderProfile
content = replaceAll(content, 
  "<SectionTitle>{t('myProfile') || 'My Profile'}</SectionTitle>\n      <SectionDesc>{t('profileDesc') || 'Update your personal account information'}</SectionDesc>",
  "<SectionTitle>{t('settings.myProfile') || 'My Profile'}</SectionTitle>\n      <SectionDesc>{t('settings.profileDesc') || 'Update your personal account information'}</SectionDesc>");

content = replaceAll(content, 
  "<FieldLabel htmlFor=\"p-name\">{t('fullName') || 'Full Name'}</FieldLabel>",
  "<FieldLabel htmlFor=\"p-name\">{t('settings.fullName') || 'Full Name'}</FieldLabel>");

content = replaceAll(content, 
  "<FieldLabel htmlFor=\"p-email\">{t('emailAddress') || 'Email Address'}</FieldLabel>",
  "<FieldLabel htmlFor=\"p-email\">{t('settings.emailAddress') || 'Email Address'}</FieldLabel>");

content = replaceAll(content, 
  "<FieldLabel htmlFor=\"p-phone\">{t('mobileNumber') || 'Mobile Number'}</FieldLabel>",
  "<FieldLabel htmlFor=\"p-phone\">{t('settings.mobileNumber') || 'Mobile Number'}</FieldLabel>");

content = replaceAll(content, 
  "<FieldLabel htmlFor=\"p-upi\">{t('upiId') || 'UPI ID'}</FieldLabel>",
  "<FieldLabel htmlFor=\"p-upi\">{t('settings.upiId') || 'UPI ID'}</FieldLabel>");

content = replaceAll(content, 
  "<FieldLabel>{t('changePhoto') || 'Profile Photo'}</FieldLabel>",
  "<FieldLabel>{t('settings.changePhoto') || 'Profile Photo'}</FieldLabel>");

content = replaceAll(content, 
  "<OutlineBtn onClick={() => setProfile(savedProfile)}>{t('cancel') || 'Cancel'}</OutlineBtn>\n        <PrimaryBtn onClick={() => saveSettings('profile')} disabled={isSaving}>\n          {isSaving ? 'Saving…' : t('saveChanges') || 'Save Changes'}\n        </PrimaryBtn>",
  "<OutlineBtn onClick={() => setProfile(savedProfile)}>{t('common.cancel') || 'Cancel'}</OutlineBtn>\n        <PrimaryBtn onClick={() => saveSettings('profile')} disabled={isSaving}>\n          {isSaving ? 'Saving…' : t('common.saveChanges') || 'Save Changes'}\n        </PrimaryBtn>");

// 2. Fix renderBusiness
content = replaceAll(content, 
  "<SectionTitle>{t('business') || 'Business'}</SectionTitle>\n        <SectionDesc>{t('businessDesc') || 'Your business details and preferences'}</SectionDesc>",
  "<SectionTitle>{t('settings.business') || 'Business'}</SectionTitle>\n        <SectionDesc>{t('settings.businessDesc') || 'Your business details and preferences'}</SectionDesc>");

content = replaceAll(content, 
  "<FieldLabel htmlFor=\"b-name\">{t('businessName') || 'Business Name'}</FieldLabel>",
  "<FieldLabel htmlFor=\"b-name\">{t('settings.businessName') || 'Business Name'}</FieldLabel>");

content = replaceAll(content, 
  "<FieldLabel htmlFor=\"b-owner\">{t('businessOwnerName') || 'Owner Name'}</FieldLabel>",
  "<FieldLabel htmlFor=\"b-owner\">{t('settings.businessOwnerName') || 'Owner Name'}</FieldLabel>");

content = replaceAll(content, 
  "<FieldLabel htmlFor=\"b-phone\">{t('businessPhone') || 'Business Phone'}</FieldLabel>",
  "<FieldLabel htmlFor=\"b-phone\">{t('settings.businessPhone') || 'Business Phone'}</FieldLabel>");

content = replaceAll(content, 
  "<FieldLabel htmlFor=\"b-email\">{t('businessEmail') || 'Business Email'}</FieldLabel>",
  "<FieldLabel htmlFor=\"b-email\">{t('settings.businessEmail') || 'Business Email'}</FieldLabel>");

content = replaceAll(content, 
  "<FieldLabel htmlFor=\"b-addr\">{t('businessAddress') || 'Address'}</FieldLabel>",
  "<FieldLabel htmlFor=\"b-addr\">{t('settings.businessAddress') || 'Address'}</FieldLabel>");

content = replaceAll(content, 
  "<FieldLabel htmlFor=\"b-gst\">{t('gstNumber') || 'GST Number'}</FieldLabel>",
  "<FieldLabel htmlFor=\"b-gst\">{t('settings.gstNumber') || 'GST Number'}</FieldLabel>");

content = replaceAll(content, 
  "<FieldLabel htmlFor=\"b-currency\">{t('currency') || 'Currency'}</FieldLabel>",
  "<FieldLabel htmlFor=\"b-currency\">{t('settings.currency') || 'Currency'}</FieldLabel>");

content = replaceAll(content, 
  "<FieldLabel htmlFor=\"b-tz\">{t('timezone') || 'Timezone'}</FieldLabel>",
  "<FieldLabel htmlFor=\"b-tz\">{t('settings.timeZone') || 'Timezone'}</FieldLabel>");

content = replaceAll(content, 
  "<OutlineBtn onClick={() => setBusiness(savedBusiness)}>{t('cancel') || 'Cancel'}</OutlineBtn>\n          <PrimaryBtn onClick={() => saveSettings('business')} disabled={isSaving}>\n            {isSaving ? 'Saving…' : t('saveChanges') || 'Save Changes'}\n          </PrimaryBtn>",
  "<OutlineBtn onClick={() => setBusiness(savedBusiness)}>{t('common.cancel') || 'Cancel'}</OutlineBtn>\n          <PrimaryBtn onClick={() => saveSettings('business')} disabled={isSaving}>\n            {isSaving ? 'Saving…' : t('common.saveChanges') || 'Save Changes'}\n          </PrimaryBtn>");

// 3. Fix Recently Deleted section
content = replaceAll(content, 
  "<SectionTitle>Recently Deleted</SectionTitle>\n        <SectionDesc>Businesses deleted in the last 30 days can be restored.</SectionDesc>",
  "<SectionTitle>{t('settings.business') || 'Business'} — Recently Deleted</SectionTitle>\n        <SectionDesc>Businesses deleted in the last 30 days can be restored.</SectionDesc>");

// 4. Fix renderLanguage
content = replaceAll(content, 
  "const renderLanguage = () => (\n    <SectionCard>\n      <SectionTitle>{t('languageAppearance') || 'Language & Appearance'}</SectionTitle>\n      <SectionDesc>{t('languageDesc') || 'Choose your preferred language and display theme'}</SectionDesc>\n      <div className=\"grid grid-cols-1 md:grid-cols-2 gap-4 mb-6\">\n        <div>\n          <FieldLabel htmlFor=\"l-lang\">{t('language') || 'Language'}</FieldLabel>",
  "const renderLanguage = () => (\n    <SectionCard>\n      <SectionTitle>{t('settings.languageAppearance') || 'Language & Appearance'}</SectionTitle>\n      <SectionDesc>{t('settings.languageDesc') || 'Choose your preferred language and display theme'}</SectionDesc>\n      <div className=\"grid grid-cols-1 md:grid-cols-2 gap-4 mb-6\">\n        <div>\n          <FieldLabel htmlFor=\"l-lang\">{t('settings.language') || 'Language'}</FieldLabel>");

content = replaceAll(content, 
  "<SelectInput\n            id=\"l-lang\"\n            value={language}\n            onChange={(e) => setLanguage(e.target.value)}\n          >\n            <option value=\"en\">{t('en') || 'English'}</option>\n            <option value=\"hi\">{t('hi') || 'हिंदी (Hindi)'}</option>\n            <option value=\"hinglish\">{t('hinglish') || 'Hinglish'}</option>\n            <option value=\"mr\">{t('mr') || 'मराठी (Marathi)'}</option>\n            <option value=\"gu\">{t('gu') || 'ગુજરાતી (Gujarati)'}</option>\n          </SelectInput>",
  "<SelectInput\n            id=\"l-lang\"\n            value={language}\n            onChange={(e) => setLanguage(e.target.value)}\n          >\n            <option value=\"en\">{t('common.en') || 'English'}</option>\n            <option value=\"hi\">{t('common.hi') || 'हिन्दी (Hindi)'}</option>\n            <option value=\"hinglish\">{t('common.hinglish') || 'Hinglish'}</option>\n            <option value=\"mr\">{t('common.mr') || 'मराठी (Marathi)'}</option>\n            <option value=\"gu\">{t('common.gu') || 'ગુજરાતી (Gujarati)'}</option>\n          </SelectInput>");

content = replaceAll(content, 
  "        <div>\n          <FieldLabel htmlFor=\"l-theme\">{t('theme') || 'Theme'}</FieldLabel>\n          <SelectInput\n            id=\"l-theme\"\n            value={theme}\n            onChange={(e) => setTheme(e.target.value)}\n          >\n            <option value=\"light\">{t('light') || 'Light'}</option>\n            <option value=\"dark\">{t('dark') || 'Dark'}</option>\n            <option value=\"system\">{t('system') || 'System Default'}</option>\n          </SelectInput>",
  "        <div>\n          <FieldLabel htmlFor=\"l-theme\">{t('settings.theme') || 'Theme'}</FieldLabel>\n          <SelectInput\n            id=\"l-theme\"\n            value={theme}\n            onChange={(e) => setTheme(e.target.value)}\n          >\n            <option value=\"light\">{t('settings.themeLight') || 'Light'}</option>\n            <option value=\"dark\">{t('settings.themeDark') || 'Dark'}</option>\n            <option value=\"system\">{t('settings.themeSystem') || 'System Default'}</option>\n          </SelectInput>");

content = replaceAll(content, 
  "        <PrimaryBtn onClick={() => saveSettings('preferences')} disabled={isSaving}>\n          {isSaving ? 'Saving…' : t('saveChanges') || 'Save Changes'}\n        </PrimaryBtn>",
  "        <PrimaryBtn onClick={() => saveSettings('preferences')} disabled={isSaving}>\n          {isSaving ? 'Saving…' : t('common.saveChanges') || 'Save Changes'}\n        </PrimaryBtn>");

// 5. Fix renderNotifications
content = replaceAll(content, 
  "  const renderNotifications = () => {\n    const items = [\n      { key: 'paymentReminders',       label: t('paymentReminders') || 'Payment Reminders' },\n      { key: 'overdueAlerts',          label: t('overdueAlerts') || 'Overdue Alerts' },\n      { key: 'dailySummaries',         label: t('dailySummaries') || 'Daily Summaries' },\n      { key: 'transactionNotifications', label: t('transactionNotifications') || 'Transaction Notifications' },\n      { key: 'lowStockAlerts',         label: t('lowStockAlerts') || 'Low Stock Alerts' },\n      { key: 'morningGreetings',       label: t('morningGreetings') || 'Morning Greetings' },\n      { key: 'noonGreetings',          label: t('noonGreetings') || 'Afternoon Greetings' },\n      { key: 'eveningGreetings',       label: t('eveningGreetings') || 'Evening Greetings' },\n    ];\n    return (\n      <SectionCard>\n        <SectionTitle>{t('notifications') || 'Notifications'}</SectionTitle>\n        <SectionDesc>{t('notifyDesc') || 'Control which notifications you receive'}</SectionDesc>",
  "  const renderNotifications = () => {\n    const items = [\n      { key: 'paymentReminders',       label: t('settings.paymentReminders') || 'Payment Reminders' },\n      { key: 'overdueAlerts',          label: t('settings.overdueAlerts') || 'Overdue Alerts' },\n      { key: 'dailySummaries',         label: t('settings.dailySummaries') || 'Daily Summaries' },\n      { key: 'transactionNotifications', label: t('settings.transactionNotifications') || 'Transaction Notifications' },\n      { key: 'lowStockAlerts',         label: t('settings.lowStockAlerts') || 'Low Stock Alerts' },\n      { key: 'morningGreetings',       label: t('settings.morningGreetings') || 'Morning Greetings' },\n      { key: 'noonGreetings',          label: t('settings.noonGreetings') || 'Afternoon Greetings' },\n      { key: 'eveningGreetings',       label: t('settings.eveningGreetings') || 'Evening Greetings' },\n    ];\n    return (\n      <SectionCard>\n        <SectionTitle>{t('settings.notifications') || 'Notifications'}</SectionTitle>\n        <SectionDesc>{t('settings.notifyDesc') || 'Control which notifications you receive'}</SectionDesc>");

content = replaceAll(content, 
  "        <div className=\"flex justify-end pt-4 border-t\" style={{ borderColor: '#F3F4F6' }}>          <PrimaryBtn onClick={() => saveSettings('preferences')} disabled={isSaving}>\n          {isSaving ? 'Saving…' : t('saveChanges') || 'Save Changes'}\n        </PrimaryBtn>",
  "        <div className=\"flex justify-end pt-4 border-t\" style={{ borderColor: '#F3F4F6' }}>          <PrimaryBtn onClick={() => saveSettings('preferences')} disabled={isSaving}>\n          {isSaving ? 'Saving…' : t('common.saveChanges') || 'Save Changes'}\n        </PrimaryBtn>");

// 6. Fix renderSecurity
content = replaceAll(content, 
  "  const renderSecurity = () => {\n    const passwordsMatch = passwords.newPass.length > 0 && passwords.newPass === passwords.confirm;\n    return (\n      <SectionCard>\n        <SectionTitle>{t('security') || 'Security'}</SectionTitle>\n        <SectionDesc>{t('securityDesc') || 'Change your account password'}</SectionDesc>\n        <div className=\"grid grid-cols-1 md:grid-cols-3 gap-4 mb-6\">\n          <div>\n            <FieldLabel htmlFor=\"s-cur\">{t('currentPassword') || 'Current Password'}</FieldLabel>",
  "  const renderSecurity = () => {\n    const passwordsMatch = passwords.newPass.length > 0 && passwords.newPass === passwords.confirm;\n    return (\n      <SectionCard>\n        <SectionTitle>{t('settings.security') || 'Security'}</SectionTitle>\n        <SectionDesc>{t('settings.securityDesc') || 'Change your account password'}</SectionDesc>\n        <div className=\"grid grid-cols-1 md:grid-cols-3 gap-4 mb-6\">\n          <div>\n            <FieldLabel htmlFor=\"s-cur\">{t('settings.currentPassword') || 'Current Password'}</FieldLabel>");

content = replaceAll(content, 
  "            <FieldLabel htmlFor=\"s-new\">{t('newPassword') || 'New Password'}</FieldLabel>",
  "            <FieldLabel htmlFor=\"s-new\">{t('settings.newPassword') || 'New Password'}</FieldLabel>");

content = replaceAll(content, 
  "            <FieldLabel htmlFor=\"s-conf\">{t('confirmPassword') || 'Confirm Password'}</FieldLabel>",
  "            <FieldLabel htmlFor=\"s-conf\">{t('settings.confirmPassword') || 'Confirm Password'}</FieldLabel>");

content = replaceAll(content, 
  "          <OutlineBtn onClick={() => setPasswords({ current: '', newPass: '', confirm: '' })}>\n            {t('cancel') || 'Cancel'}\n          </OutlineBtn>\n          <PrimaryBtn\n            onClick={() => saveSettings('password')}\n            disabled={isSaving || !passwordsMatch || !passwords.current}\n          >\n            {isSaving ? 'Saving…' : t('changePassword') || 'Change Password'}\n          </PrimaryBtn>",
  "          <OutlineBtn onClick={() => setPasswords({ current: '', newPass: '', confirm: '' })}>\n            {t('common.cancel') || 'Cancel'}\n          </OutlineBtn>\n          <PrimaryBtn\n            onClick={() => saveSettings('password')}\n            disabled={isSaving || !passwordsMatch || !passwords.current}\n          >\n            {isSaving ? 'Saving…' : t('settings.changePassword') || 'Change Password'}\n          </PrimaryBtn>");

// 7. Fix renderWhatsApp
content = replaceAll(content, 
  "  const renderWhatsApp = () => (\n    <SectionCard>\n      <SectionTitle>{t('whatsapp') || 'WhatsApp Business'}</SectionTitle>\n      <SectionDesc>{t('whatsappDesc') || 'Connect your WhatsApp Business account for automated reminders'}</SectionDesc>",
  "  const renderWhatsApp = () => (\n    <SectionCard>\n      <SectionTitle>{t('settings.whatsapp') || 'WhatsApp Business'}</SectionTitle>\n      <SectionDesc>{t('settings.whatsappDesc') || 'Connect your WhatsApp Business account for automated reminders'}</SectionDesc>");

content = replaceAll(content, 
  "            <span className=\"text-[13.5px] font-semibold\" style={{ color: '#065F46' }}>              {t('whatsappConnected') || 'WhatsApp Connected'}\n            </span>",
  "            <span className=\"text-[13.5px] font-semibold\" style={{ color: '#065F46' }}>              {t('settings.whatsappConnected') || 'WhatsApp Connected'}\n            </span>");

content = replaceAll(content, 
  "            {t('businessAccountId') || 'Business Account ID'}:{' '}\n            <span className=\"font-mono font-semibold\" style={{ color: '#1F2937' }}>              {whatsapp.businessAccountId || '—'}\n            </span>",
  "            {t('settings.businessAccountId') || 'Business Account ID'}:{' '}\n            <span className=\"font-mono font-semibold\" style={{ color: '#1F2937' }}>              {whatsapp.businessAccountId || '—'}\n            </span>");

content = replaceAll(content, 
  "          <OutlineBtn onClick={() => updateWhatsapp('connected', false)}>\n            {t('logoutAllDevices') || 'Disconnect WhatsApp'}\n          </OutlineBtn>",
  "          <OutlineBtn onClick={() => updateWhatsapp('connected', false)}>\n            {t('settings.logoutAllDevices') || 'Disconnect WhatsApp'}\n          </OutlineBtn>");

content = replaceAll(content, 
  "          <div>\n            <FieldLabel htmlFor=\"wa-pid\">{t('phoneNumberId') || 'Phone Number ID'}</FieldLabel>",
  "          <div>\n            <FieldLabel htmlFor=\"wa-pid\">{t('settings.phoneNumberId') || 'Phone Number ID'}</FieldLabel>");

content = replaceAll(content, 
  "            <FieldLabel htmlFor=\"wa-baid\">{t('businessAccountId') || 'Business Account ID'}</FieldLabel>",
  "            <FieldLabel htmlFor=\"wa-baid\">{t('settings.businessAccountId') || 'Business Account ID'}</FieldLabel>");

content = replaceAll(content, 
  "            <Toggle\n              checked={whatsapp.autoPaymentReminders}\n              onChange={(val) => updateWhatsapp('autoPaymentReminders', val)}\n              label={t('autoReminders') || 'Auto Payment Reminders'}\n            />\n            <Toggle\n              checked={whatsapp.sendReceipts}\n              onChange={(val) => updateWhatsapp('sendReceipts', val)}\n              label={t('sendReceipts') || 'Send Payment Receipts'}\n            />",
  "            <Toggle\n              checked={whatsapp.autoPaymentReminders}\n              onChange={(val) => updateWhatsapp('autoPaymentReminders', val)}\n              label={t('settings.autoReminders') || 'Auto Payment Reminders'}\n            />\n            <Toggle\n              checked={whatsapp.sendReceipts}\n              onChange={(val) => updateWhatsapp('sendReceipts', val)}\n              label={t('settings.sendReceipts') || 'Send Payment Receipts'}\n            />");

content = replaceAll(content, 
  "          <div className=\"flex justify-end pt-2\">\n            <PrimaryBtn onClick={() => saveSettings('whatsapp')} disabled={isSaving}>\n              {isSaving ? 'Saving…' : t('connect') || 'Connect WhatsApp'}\n            </PrimaryBtn>",
  "          <div className=\"flex justify-end pt-2\">\n            <PrimaryBtn onClick={() => saveSettings('whatsapp')} disabled={isSaving}>\n              {isSaving ? 'Saving…' : t('settings.connect') || 'Connect WhatsApp'}\n            </PrimaryBtn>");

// 8. Fix renderDataBackup
content = replaceAll(content, 
  "  const renderDataBackup = () => (\n    <SectionCard>\n      <SectionTitle>{t('dataBackup') || 'Data & Backup'}</SectionTitle>\n      <SectionDesc>{t('dataDesc') || 'Export your data and manage backups'}</SectionDesc>",
  "  const renderDataBackup = () => (\n    <SectionCard>\n      <SectionTitle>{t('settings.dataBackup') || 'Data & Backup'}</SectionTitle>\n      <SectionDesc>{t('settings.dataDesc') || 'Export your data and manage backups'}</SectionDesc>");

content = replaceAll(content, 
  "        {[          { type: 'customers',     label: t('exportCustomers') || 'Export Customers' },\n          { type: 'transactions',  label: t('exportTransactions') || 'Export Transactions' },\n          { type: 'financial',     label: t('exportFinancial') || 'Export Financial' },\n        ].map(({ type, label }) => (",
  "        {[          { type: 'customers',     label: t('settings.exportCustomers') || 'Export Customers' },\n          { type: 'transactions',  label: t('settings.exportTransactions') || 'Export Transactions' },\n          { type: 'financial',     label: t('settings.exportFinancial') || 'Export Financial' },\n        ].map(({ type, label }) => (");

content = replaceAll(content, 
  "          <p className=\"text-[13.5px] font-semibold\" style={{ color: '#1F2937' }}>            {t('lastBackup') || 'Last Backup'}\n          </p>\n          <p className=\"text-[12.5px]\" style={{ color: '#6B7280' }}>            {backup.lastBackup\n              ? new Date(backup.lastBackup).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })\n              : t('noBackup') || 'No backup recorded yet'}\n          </p>",
  "          <p className=\"text-[13.5px] font-semibold\" style={{ color: '#1F2937' }}>            {t('settings.lastBackup') || 'Last Backup'}\n          </p>\n          <p className=\"text-[12.5px]\" style={{ color: '#6B7280' }}>            {backup.lastBackup\n              ? new Date(backup.lastBackup).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })\n              : t('settings.noBackup') || 'No backup recorded yet'}\n          </p>");

content = replaceAll(content, 
  "        <PrimaryBtn onClick={() => alert('Export functionality requires backend integration')}>          {t('export') || 'Export Now'}\n        </PrimaryBtn>",
  "        <PrimaryBtn onClick={() => alert('Export functionality requires backend integration')}>          {t('common.export') || 'Export Now'}\n        </PrimaryBtn>");

// 9. Fix TABS
content = replaceAll(content, 
  "  const TABS = [\n    { key: 'profile',       label: t('myProfile') || 'Profile' },\n    { key: 'business',      label: t('business') || 'Business' },\n    { key: 'language',      label: t('languageAppearance') || 'Language' },\n    { key: 'notifications', label: t('notifications') || 'Notifications' },\n    { key: 'security',      label: t('security') || 'Security' },\n    { key: 'whatsapp',      label: t('whatsapp') || 'WhatsApp' },\n    { key: 'data',          label: t('dataBackup') || 'Data & Backup' },\n  ];",
  "  const TABS = [\n    { key: 'profile',       label: t('settings.myProfile') || 'Profile' },\n    { key: 'business',      label: t('settings.business') || 'Business' },\n    { key: 'language',      label: t('settings.languageAppearance') || 'Language' },\n    { key: 'notifications', label: t('settings.notifications') || 'Notifications' },\n    { key: 'security',      label: t('settings.security') || 'Security' },\n    { key: 'whatsapp',      label: t('settings.whatsapp') || 'WhatsApp' },\n    { key: 'data',          label: t('settings.dataBackup') || 'Data & Backup' },\n  ];");

// 10. Fix page title
content = replaceAll(content, 
  "        <h1 className=\"text-[22px] font-bold\" style={{ color: '#1F2937', letterSpacing: '-0.02em' }}>          {t('settings') || 'Settings'}\n        </h1>",
  "        <h1 className=\"text-[22px] font-bold\" style={{ color: '#1F2937', letterSpacing: '-0.02em' }}>          {t('settings.settings') || 'Settings'}\n        </h1>");

fs.writeFileSync(filePath, content, 'utf8');
console.log('SettingsPage.jsx updated successfully!');