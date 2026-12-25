# FORGEFLOW — Security Architecture

FORGEFLOW applies defense-in-depth across browser session transport, API authorization, financial/custody idempotency, and PostgreSQL privilege boundaries.

---

## 1. Authentication & Session Lifecycle
- **First-Party Asymmetric JWT:** Issues short-lived (`5`-minute) RS256 access tokens kept exclusively in SPA memory, validated via `kid`-bound `JwtDecoder` with zero per-request database lookup and startup RSA keypair signature self-verification.
- **Rotating Refresh Cookies:** Uses `HttpOnly` refresh cookies backed by hashed session records, token-family reuse detection (revoking the entire family on replay), and multi-tab refresh synchronization via `BroadcastChannel`.
- **Credential Hardening:** `BCrypt(10)` password hashing, progressive brute-force lockout, and immediate refresh revocation upon deactivation or password reset.
- **SPA CSRF & CORS:** Dedicated CSRF bootstrap endpoint enforcing SPA CSRF tokens on cookie-authenticated session endpoints (login, refresh, and logout) alongside strict explicit-origin CORS.

---

## 2. Non-Hierarchical RBAC & Separation of Duties
Roles do **not** inherit downward permissions (`ADMIN` cannot perform operational writes such as PO approvals, stock adjustments, or procurement execution).

- **Separation of Duties (SoD):** Requisition and PO creators are blocked (`403`) from approving their own submissions.
- **Privilege Guardrails:** Administrators cannot assign operational roles to themselves or approve self-grants; multi-admin approval governs admin role grants, and last-admin deactivation is blocked under pessimistic locks.
- **Server-Derived Identity:** Controllers derive the acting user strictly from the verified JWT subject—never from request payload fields.
- **Idempotency Enforcement:** Custody, commitment, release, and recovery mutations require an `Idempotency-Key` verified against a canonical SHA-256 request payload digest.

---

## 3. PostgreSQL Least-Privilege Role Separation
- **Owner vs Runtime Split:** Database migrations run under a dedicated schema-owner role; the application runtime connects as a non-owner role verified at startup.
- **4-Class Table Allowlist:**
  - **Reference Tables:** `SELECT` only.
  - **Append-Only Ledger & Evidence Tables (`22` tables):** `SELECT, INSERT` only — `UPDATE`, `DELETE`, and `TRUNCATE` are denied by PostgreSQL.
  - **Mutable Workflow Aggregates:** `SELECT, INSERT, UPDATE` only (`DELETE` and `TRUNCATE` denied).
  - **Explicit Lifecycle Join/Session Tables (`4` tables):** `SELECT, INSERT, UPDATE, DELETE` (`TRUNCATE` denied across all tables).
