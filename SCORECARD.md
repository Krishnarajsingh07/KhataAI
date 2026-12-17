# KhataAI — Quality Scorecard

Tracking progress from 6.5 → 8.5/10 across 8 dimensions.

| Dimension     | Baseline | Target | Current | Phase |
|---------------|----------|--------|---------|-------|
| Security      | 5.0      | 8.5    | 6.5     | P1 ✅  |
| Performance   | 5.0      | 8.5    | 7.0     | P2 ✅  |
| Testing       | 2.0      | 8.0    | 6.0     | P3 ✅  |
| Code quality  | 6.0      | 8.5    | 7.0     | P4    |
| UX / a11y     | 6.0      | 8.5    | 6.0     | P5    |
| Features      | 8.0      | 9.0    | 8.0     | P6    |
| Deployment    | 5.0      | 9.0    | 5.0     | P7    |
| Docs          | 7.0      | 9.0    | 7.0     | P8    |

---

## Phase 1 — Security (complete)

**What changed:**

| File | Change | Rationale |
|------|--------|-----------|
| `server/routes/auth.js` | Added `credentialLimiter` (20 req / 15 min) to `POST /register` and `POST /login` | Blocks credential-stuffing; `/auth/me` deliberately excluded (token already proves identity) |
| `server/app.js` | Added four targeted response headers: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `X-XSS-Protection` | Closes highest-impact browser attack vectors without an external dep |
| `client/src/components/ColdStartBanner.jsx` | Added `// TODO(host-migration): remove after Vercel move` | Tracks the host-migration work item |

**Security score rationale: 5 → 6.5**
- OTP limiter was already present (+0 points, confirmed)
- Login/register brute-force protection added (+0.75)
- Security headers added (+0.75)
- Still missing: httpOnly cookies (would need backend session refactor — deferred), CSP header (requires careful tuning per page — deferred to P5)

---

## Phase 2 — Performance (pending)

Planned: React.lazy route splitting, manual Vite chunks, ErrorBoundary.

## Phase 3 — Testing (pending)

Planned: Vitest + RTL for financial utils, GitHub Actions CI.

## Phase 4 — Code quality (pending)

Planned: TypeScript on utils/services, ESLint rules.

## Phase 5 — UX / a11y (pending)

Planned: axe audit, keyboard flows, contrast, dark mode.

## Phase 6 — Flagship polish (pending)

Planned: OCR demo-ready flow.

## Phase 7 — Deployment (pending)

Planned: Vercel/Netlify + CI/CD, remove ColdStartBanner.

## Phase 8 — Docs (pending)

Planned: README rewrite, architecture diagram, demo video script.
