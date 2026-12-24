# Settings Business Name Fix — Root Cause Analysis

## Problem
The header shows "8551" but Settings > Business > "Business / Shop Name" shows "kisham" for the same business.

## Root Cause
**Two separate data sources:**

1. **Business model** (`server/models/Business.js`):
   - Field: `name` (e.g., "8551")
   - Used by: Business switcher, Rename feature via `PUT /businesses/:id`
   - This is the **source of truth** for the business name

2. **User model** (`server/models/User.js`):
   - Field: `business.businessName` (e.g., "kisham")
   - Used by: Settings page via `PUT /api/settings/business`
   - This is a **legacy duplicate field** that gets out of sync

## Current Flow
```
Settings Page → PUT /api/settings/business → User.business.businessName
Business Switcher Rename → PUT /businesses/:id → Business.name
```

## Solution
**Settings should read and write `Business.name` through `PUT /businesses/:activeId`**, the same endpoint the switcher's Rename uses.

### Changes Required

1. **SettingsPage.jsx**:
   - On mount: fetch active business from `/api/businesses/:activeId` instead of `/api/settings/me`
   - On save: call `PUT /api/businesses/:activeId` with `{ name: business.businessName }`
   - After save: refetch businesses list so header and switcher update
   - Reload form when active business changes

2. **No migration needed** because:
   - `User.business.businessName` is just a legacy cache
   - We will stop reading/writing it
   - No data will be overwritten

## Files to Change
- `client/src/pages/SettingsPage.jsx` — use Business API instead of Settings API
- `client/src/i18n/translations/nav.js` — already added `sectionMain`, `sectionShop`, `sectionTractor`
- `client/src/layouts/DashboardLayout.jsx` — already fixed to use `nav.sectionMain`, etc.

## Theme Consistency
The accent color changed to purple on Settings and sidebar — this is **intentional** as part of the CRM redesign. All pages should use the purple brand palette defined in `index.css`:
- `--primary: #7C3AED`
- `--primary-hover: #6D28D9`
- `--sidebar-bg: #2E1065`

Green accents (`#047857`, `#065F46`) should be removed from Settings and replaced with purple design tokens.

## Placeholders
Business placeholders should match business type:
- **Tractor**: address "Village, Tehsil, District", phone "98765 43210", email optional "name@example.com"
- **Shop**: keep shop wording "Shop No. 5, Main Market"
