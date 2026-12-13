# Prema Connect — Architecture

## Stack
- **Runtime**: Node.js 24 (`node:sqlite` for local persistence, `node:test` for automated tests)
- **Backend**: Express (`server/app.js`, `server/db.js`, `server/index.js`) on `http://localhost:3000`
- **Shared Domain Logic**:
  - `shared/consent.js`: Pure state machine for two-stage mutual consent (connection approval + separate withdrawable link-sharing approval).
  - `shared/profile-safety.js`: Input validation and sanitization rejecting social URLs, `@handles`, emails, phone numbers, and private conversation excerpts.
- **Frontend**: React 19 + Vite (`src/App.jsx`, `src/api.js`, `src/styles.css`) built into `dist/` and served by Express on port `3000` (with Vite dev support on `5173` if needed).

## Data Model (`data/prema-connect.sqlite`)
- `members`:
  - `id` (TEXT PK), `display_name` (TEXT), `study_focus` (TEXT), `bio` (TEXT), `interests_json` (TEXT), `availability` (TEXT), `created_at` (TEXT)
  - Intentionally contains **zero** social-link, email, phone, or conversation columns.
- `connections`:
  - `id` (TEXT PK), `member_a_id` (TEXT), `member_b_id` (TEXT), `requested_by` (TEXT)
  - `approved_by_a` (INTEGER 0/1), `approved_by_b` (INTEGER 0/1)
  - `link_sharing_approved_by_a` (INTEGER 0/1), `link_sharing_approved_by_b` (INTEGER 0/1)
  - `status` (TEXT: `pending` | `connected` | `declined` | `withdrawn`)
  - `updated_at` (TEXT)

## Consent State Transitions
1. Member A requests connection with Member B -> `approvedByA = true`, `approvedByB = false`, `status = 'pending'`.
2. Member B approves -> `approvedByB = true`, `status = 'connected'`.
3. Either member withdraws connection -> `status = 'withdrawn'`, both `linkSharingApprovedByA` and `linkSharingApprovedByB` reset to `false`.
4. While `connected`, Member A or B toggles link-sharing approval independently. Mutual link-sharing is `true` iff `status === 'connected' && linkSharingApprovedByA && linkSharingApprovedByB`.
