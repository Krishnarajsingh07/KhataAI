const fs = require('fs');
let content = fs.readFileSync('client/src/components/business/BusinessSwitcher.jsx', 'utf8');

const oldBlock = "const handleDelete = async () => {\n    if (!deleteBiz) return;\n    setDeleteLoading(true);\n    try {\n      const res = await fetch(`/api/businesses/${deleteBiz._id}`, {\n        method: 'DELETE',\n        headers: { 'Content-Type': 'application/json' },\n      });\n      const data = await res.json();\n      setDeleteLoading(false);\n      setDeleteBiz(null);\n      setConfirmName('');\n\n      if (res.ok) {\n        // Switch to first active business and refresh all lists\n        await refresh();\n        setToast({\n          message: 'Business deleted. Data is saved and can be restored within 30 days.',\n          type: 'success',\n        });\n      } else {\n        setToast({ message: data.message || 'Delete failed.', type: 'error' });\n      }\n    } catch (err) {\n      setDeleteLoading(false);\n      setToast({ message: 'Network error. Please try again.', type: 'error' });\n      console.error('[BusinessSwitcher] delete error:', err.message);\n    }\n  };";

const newBlock = "const handleDelete = async () => {\n    if (!deleteBiz) return;\n    // UI-only: show toast that delete is not connected yet\n    setDeleteBiz(null);\n    setConfirmName('');\n    setToast({ message: 'Delete is not connected yet.', type: 'warning' });\n  };";

if (content.includes(oldBlock)) {
  content = content.replace(oldBlock, newBlock);
  fs.writeFileSync('client/src/components/business/BusinessSwitcher.jsx', content, 'utf8');
  console.log('SUCCESS: File updated');
} else {
  console.log('FAIL: oldBlock not found');
}