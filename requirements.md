# Prema Connect — Requirements

## Overview
Prema Connect is an independent, privacy-first human connection service for learners. It is completely separate from `ai-study-companion` and operates with strict consent and data-minimization guarantees.

## Core Privacy & Consent Invariants
1. **No Private Conversation Access**: Prema Connect never accesses, reads, imports, or stores private AI or peer conversations.
2. **No Social-Link Storage or Disclosure**: The prototype collects, stores, and reveals **no social-link values** (no URLs, `@handles`, phone numbers, or email addresses in profiles or API payloads).
3. **Mutual Connection Consent**: A connection between two members (`A` and `B`) becomes `connected` only when **both** members have approved it. Either member can decline or withdraw connection approval at any time.
4. **Separate Withdrawable Link-Sharing Consent**:
   - Link-sharing approval is tracked via two separate flags (`linkSharingApprovedByA`, `linkSharingApprovedByB`), both defaulting to `false`.
   - Mutual link-sharing readiness requires `connected && linkSharingApprovedByA && linkSharingApprovedByB`.
   - Either member may withdraw link-sharing approval at any time, immediately revoking mutual link-sharing readiness without necessarily severing the connection (unless they also withdraw connection approval).
   - Even when mutually approved, this prototype reveals **no social-link values**.

## Local Prototype Capabilities
- **Local SQLite Persistence**: Stores members, connection records, and separate consent flags in `data/prema-connect.sqlite` using Node's built-in `node:sqlite`.
- **Health & Route Manifest**:
  - `GET /api/health` returns HTTP 200 with service status.
  - `GET /manus-routes.json` returns `{"routes":[{"path":"/","title":"Prema Connect"}]}`.
- **Interactive Multi-Member Local Demo**: Switch between seeded or newly created local member profiles to test both sides of connection approval and withdrawable link-sharing consent.
