const fs = require('fs');
let content = fs.readFileSync('client/src/pages/SettingsPage.jsx', 'utf8');

// Insert useBusiness inside SettingsPage function
const oldStart = "export default function SettingsPage() {\n  const { user } = useAuth();";
const newStart = "export default function SettingsPage() {\n  const { user } = useAuth();\n  const { activeBusiness, refresh: refreshBusinessList } = useBusiness();";
content = content.replace(oldStart, newStart);

// Update initialBusiness to read activeBusiness
const oldInit = "  const initialBusiness = {\n    businessName: user?.business?.businessName || '',\n    ownerName: user?.business?.ownerName || '',\n    businessPhone: user?.business?.businessPhone || '',\n    businessEmail: user?.business?.businessEmail || '',\n    businessAddress: user?.business?.businessAddress || '',\n    gstNumber: user?.business?.gstNumber || '',\n    currency: user?.business?.currency || 'INR',\n    timezone: user?.business?.timezone || 'Asia/Kolkata',\n  };";

const newInit = "  const initialBusiness = {\n    businessName: activeBusiness?.name || '',\n    ownerName: activeBusiness?.ownerName || '',\n    businessPhone: activeBusiness?.phone || '',\n    businessEmail: activeBusiness?.email || '',\n    businessAddress: activeBusiness?.address || '',\n    gstNumber: activeBusiness?.gstNumber || '',\n    currency: activeBusiness?.currency || 'INR',\n    timezone: activeBusiness?.timezone || 'Asia/Kolkata',\n  };";

content = content.replace(oldInit, newInit);

// Update useEffect to sync business when activeBusiness changes
const oldEffect = "    // Load recently deleted businesses\n      fetch('/api/businesses/deleted')";
const newEffect = "    // Sync form when activeBusiness changes\n    if (activeBusiness) {\n      setBusiness({\n        businessName: activeBusiness.name || '',\n        ownerName: activeBusiness.ownerName || '',\n        businessPhone: activeBusiness.phone || '',\n        businessEmail: activeBusiness.email || '',\n        businessAddress: activeBusiness.address || '',\n        gstNumber: activeBusiness.gstNumber || '',\n        currency: activeBusiness.currency || 'INR',\n        timezone: activeBusiness.timezone || 'Asia/Kolkata',\n      });\n    }\n    // Load recently deleted businesses\n      fetchDeletedBusinesses().then((d) => { if (d.success) setDeletedBusinesses(d.deleted || []); }).catch(() => {});";

content = content.replace(oldEffect, newEffect);

// Update saveSettings for business
const oldSave = "else if (section === 'business') {\n        await api.put('/settings/business', business);\n        setSavedBusiness(business);";
const newSave = "else if (section === 'business') {\n        if (!activeBusiness?._id) throw new Error('No active business selected.');\n        await renameBusiness(activeBusiness._id, business.businessName);\n        await api.put(`/businesses/${activeBusiness._id}`, {\n          ownerName: business.ownerName,\n          phone: business.businessPhone,\n          address: business.businessAddress,\n          gstNumber: business.gstNumber,\n        });\n        await refreshBusinessList();\n        setSavedBusiness(business);";

content = content.replace(oldSave, newSave);

// Update handleRestore
const oldRestore = "  const handleRestore = async (biz) => {\n    try {\n      const res = await fetch(`/api/businesses/${biz._id}/restore`, {\n        method: 'POST',\n        headers: { 'Content-Type': 'application/json' },\n      });\n      const data = await res.json();\n      if (res.ok) {\n        setDeletedBusinesses((prev) => prev.filter((b) => b._id !== biz._id));\n        setSuccess('Business restored successfully.');\n        setTimeout(() => setSuccess(null), 3000);\n      } else {\n        setError(data.message || 'Restore failed.');\n        setTimeout(() => setError(null), 4000);\n      }\n    } catch {\n      setError('Network error. Please try again.');\n      setTimeout(() => setError(null), 4000);\n    } \n  };";

const newRestore = "  const handleRestore = async (biz) => {\n    try {\n      const data = await restoreBusiness(biz._id);\n      if (data.success) {\n        setDeletedBusinesses((prev) => prev.filter((b) => b._id !== biz._id));\n        await refreshBusinessList();\n        setSuccess('Business restored successfully.');\n        setTimeout(() => setSuccess(null), 3000);\n      } else {\n        setError(data.message || 'Restore failed.');\n        setTimeout(() => setError(null), 4000);\n      }\n    } catch (err) {\n      setError(err.response?.data?.message || 'Network error. Please try again.');\n      setTimeout(() => setError(null), 4000);\n    }\n  };";

content = content.replace(oldRestore, newRestore);

fs.writeFileSync('client/src/pages/SettingsPage.jsx', content, 'utf8');
console.log('SUCCESS: SettingsPage fully updated');
