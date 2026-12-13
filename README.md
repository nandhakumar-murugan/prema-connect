# Prema Connect

An independent, privacy-first peer connection prototype for learners. Prema Connect is a standalone service (separate from `ai-study-companion`) designed around strict data minimization and two-stage mutual consent.

## Privacy & Consent Guarantees

1. **Zero Private Conversation Access**: Never reads, imports, or stores private AI or peer conversations.
2. **Zero Social-Link Storage or Disclosure**: The prototype collects, stores, and reveals **no social-link values**. Input validation (`shared/profile-safety.js`) rejects URLs, `@handles`, email addresses, phone numbers, social-link fields, and private conversation excerpts.
3. **Stage 1 — Mutual Connection Consent**: A connection between two members (`A` and `B`) becomes `connected` only when **both** approve it. Either member can decline or withdraw connection approval at any time.
4. **Stage 2 — Separate Withdrawable Link-Sharing Consent**: Tracked independently via `linkSharingApprovedByA` and `linkSharingApprovedByB` (both defaulting to `false`). Mutual link-sharing readiness requires `connected && linkSharingApprovedByA && linkSharingApprovedByB`, and either member can withdraw link-sharing consent at any time without severing the connection. Even when mutually approved, no social-link values are stored or revealed by this prototype.

## Tech Stack

- **Runtime**: Node.js 24 (`node:sqlite` for local persistence, `node:crypto` for `scrypt` + HMAC session cookies, `node:test` for tests)
- **Backend**: Express 5 (`server/app.js`, `server/db.js`, `server/auth.js`, `server/index.js`)
- **Frontend**: React 19 + Vite 6 (`src/App.jsx`, `src/api.js`, `src/styles.css`)

## Local Setup & Run

```bash
npm install
npm test
npm run build
npm start
```

The server starts on `http://localhost:3000` (configurable via `PORT`).

### Local Demo Accounts

Fresh databases seed three privacy-safe demo profiles (password: `prema-demo-pass`):
- `maya` — Maya R. (Distributed Systems & Rust)
- `arjun` — Arjun K. (Applied ML & Linear Algebra)
- `priya` — Priya S. (Full-Stack TypeScript & Security)

You can also register new accounts directly on the Sign In / Create Account screen.

## API Overview

| Endpoint | Auth | Description |
| --- | --- | --- |
| `GET /api/health` | Public | Health check and active privacy flags |
| `GET /manus-routes.json` | Public | Route manifest (`[{"path":"/","title":"Prema Connect"}]`) |
| `GET /api/auth/me` | Public | Returns current signed-in member or `null` |
| `POST /api/auth/register` | Public | Creates account + safe profile, sets `HttpOnly` session cookie |
| `POST /api/auth/login` | Public | Verifies credentials, sets `HttpOnly` session cookie |
| `POST /api/auth/logout` | Public | Clears session cookie |
| `GET /api/members` | Required | Lists safe learner profiles |
| `PUT /api/members/:id` | Required (self) | Updates the signed-in member's safe profile |
| `GET /api/connections` | Required | Lists connections and consent flags for signed-in member |
| `POST /api/connections/request` | Required | Sends or re-initiates a connection request |
| `POST /api/connections/:id/action` | Required | `approve`, `decline`, or `withdraw` a connection |
| `POST /api/connections/:id/link-sharing` | Required | `approve` or `withdraw` separate link-sharing consent |

## Project Structure

- `requirements.md` — Product and privacy requirements
- `architecture.md` — Data model and consent state transitions
- `shared/consent.js` — Pure two-stage mutual consent state machine
- `shared/profile-safety.js` — Privacy guardrail validator
- `server/` — `auth.js`, `db.js`, `app.js`, `index.js`
- `src/` — React frontend (`App.jsx`, `api.js`, `main.jsx`, `styles.css`)
- `tests/` — `consent.test.js`, `profile-safety.test.js`, `api.test.js`
