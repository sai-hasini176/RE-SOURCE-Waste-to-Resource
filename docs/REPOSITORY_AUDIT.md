# Phase 1: Repository audit (22 December 2026)

## Method
Cloned all four repositories, read the main server, auth, AI and matching code, ran or built where possible, and ran `npm audit`. This was not a line-by-line review of every file.

## Comparison

| | Smart-Agri (`1686c88`) | Waste2Wealth (`2288ddd`) | AgriLink (`7b2b91e`) | wasteX (`5349a3b`) |
|---|---|---|---|---|
| Actual stack | Vanilla JS + Vite, Express | React, Express, MongoDB | Next.js, MongoDB, Supabase | React, FastAPI, MongoDB |
| Database | In-memory arrays | Mongoose models | MongoDB | MongoDB |
| Licence | README says MIT; LICENSE file missing | README says MIT; package.json says ISC; no LICENSE file | MIT LICENSE file | None |
| Commits | 4 | 358 | 52 | 11 |
| Frontend build | Passes | Passes | Failed here: Google Fonts blocked in the sandbox | Passes |
| Backend | Starts | Fails to start on Linux (filename case) | Not run | Not run |
| npm audit critical/high | backend 1/1, frontend 1/1 | backend 3/15, frontend 4/21 | 3/10 | frontend 2/9 (Python not audited) |

## Findings

### Smart-Agri (primary candidate)
- Login checks no password. `{"role":"admin"}` returned an admin token (reproduced).
- Unknown email logs in as the first seeded user (reproduced). Anyone can register as admin (reproduced).
- JWT secret has a hardcoded fallback.
- Listing update and delete have no ownership check.
- No MongoDB driver; `models/schemas.js` holds plain descriptive objects. Data is lost on restart.
- No React or Tailwind.
- "AI" falls back to canned text labelled as Gemini being active. Image classification returns preset confidence values.
- New users are marked identity and GST verified automatically.
- Backend `npm ci` fails: lockfile out of sync. The 12 included tests pass but cover helpers and seed data, not the API's auth.

### Waste2Wealth
- Real password hashing, email verification, 2FA, carts, orders, Stripe.
- Most route files reference no auth middleware, including refunds, carts and reports.
- Import paths differ in letter case from filenames, so Linux startup fails.
- Includes driver and delivery modules outside this project's scope.

### AgriLink
- Clean licence.
- Marketplace reads `getMockTenders`.
- Server actions take `userId` from the caller, so ownership checks can be spoofed.
- AI route calls Puter's API to reach a Gemini model.

### wasteX
- No authentication on the routes read. `/auth/google` trusts a client-supplied email.
- Matching returns hardcoded distance and compatibility values.
- `backend/test_hf.py` contains what appears to be a real Hugging Face token. Not used or tested. The author should revoke it.
- No licence: copy nothing.

## Recommendation
Build a clean codebase with React, Vite, Tailwind, Express and MongoDB. Copy no source from any of the four. Use them only as references for features and workflows.

Reasons: the primary candidate needs its frontend, data layer and auth replaced; Waste2Wealth needs authorisation retrofitted and its licence clarified; AgriLink lacks a real marketplace; wasteX has no licence.

This is not legal advice.

## Status
- Phase 1 complete. No application code written.
- Next: owner approves the foundation, then Phase 2 (project setup, database, authentication, roles, design system).
