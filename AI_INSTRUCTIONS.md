# KhataAI — AI Instructions

This document is for AI assistants (including Kiro) working on this codebase.
Read this before writing any code.

---

## Project Architecture

```
client/   React + Vite + Tailwind CSS v4 (frontend, port 5173)
server/   Node.js + Express + MongoDB (backend API, port 5000)
```

The two are **fully separate** Node projects with their own `package.json`.
They communicate only via HTTP through the Axios client at `client/src/services/api.js`.

---

## Coding Conventions

### Frontend (client/)
- **Framework**: React 19 with functional components and hooks only. No class components.
- **Styling**: Tailwind CSS v4 utility classes. No inline styles, no extra CSS unless necessary.
- **Routing**: React Router DOM v7. All routes defined in `App.jsx`.
- **API calls**: Always use `client/src/services/api.js`. Never import axios directly in components.
- **State**: React `useState` / `useContext`. No Redux until complexity demands it.
- **Icons**: Lucide React only.
- **File naming**: PascalCase for components and pages (`CustomerCard.jsx`), camelCase for hooks and utils.

### Backend (server/)
- **Style**: CommonJS (`require`/`module.exports`). Do not switch to ESM.
- **Routes**: One file per resource in `server/routes/`. Mount in `app.js`.
- **Controllers**: Business logic goes in `server/controllers/`, not in route files.
- **Models**: Mongoose schemas in `server/models/`. One model per file.
- **Error handling**: Throw errors with a `statusCode` property; `errorHandler.js` middleware catches them.
- **Auth**: JWT via `jsonwebtoken`. Token attached in `Authorization: Bearer <token>` header.
- **Passwords**: Always hash with `bcryptjs` before saving. Never store plain text.
- **Environment**: All secrets via `process.env`. Never hardcode.

---

## Development Rules

1. **Do not regenerate** files that already exist and are working.
2. **Install only** packages that are immediately needed.
3. **Do not** add features beyond the current day's scope.
4. **Do not** create dummy/seed data unless explicitly asked.
5. **Test** each API endpoint after creating it.
6. **Update** `PROJECT_STATUS.md` after completing each day's work.
7. MongoDB is optional at startup — the health check works without it.
8. Keep frontend and backend completely decoupled.

---

## Day-by-Day Scope

| Day | Scope |
|-----|-------|
| 1   | Architecture, environment setup, health check API ✅ |
| 2   | User authentication (register, login, JWT) |
| 3   | Customer management (CRUD API + UI) |
| 4   | Transactions / credit tracking |
| 5+  | Dashboard, notifications, AI features |

---

## Key Files

| File | Purpose |
|------|---------|
| `server/app.js` | Express app config, middleware, route mounting |
| `server/server.js` | Server entry point, DB connection |
| `server/config/db.js` | Mongoose connection |
| `server/middleware/errorHandler.js` | Central error handler |
| `client/src/services/api.js` | Axios instance with interceptors |
| `client/src/App.jsx` | Root component with router |
