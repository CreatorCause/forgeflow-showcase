# FORGEFLOW — Defense-in-Depth Security Architecture

FORGEFLOW applies defense-in-depth across browser transport, stateless JWT verification, non-hierarchical authorization, API idempotency, and PostgreSQL least-privilege enforcement.

---

## 1. Authentication & Session Rotation Flow

```mermaid
sequenceDiagram
    autonumber
    actor User as SPA User
    participant Filter as Security Filter Chain
    participant Auth as Auth Service & Lockout Guard
    participant DB as PostgreSQL Refresh Sessions

    User->>Filter: Request CSRF Bootstrap Token
    Filter-->>User: Set Double-Submit CSRF Token
    User->>Filter: Submit Credentials + CSRF Token
    Filter->>Auth: Verify BCrypt(10) + Check 5-Failure Lockout
    Auth->>DB: Persist Hashed Refresh Session (New Family UUID)
    Auth-->>User: Return 5-Min RS256 JWT (Memory) + HttpOnly Refresh Cookie
    Note over User,DB: Token Refresh & Multi-Tab Coordination
    User->>Filter: Refresh Session (+ BroadcastChannel Single-Flight)
    alt Refresh Token Valid & Unconsumed
        Auth->>DB: Mark Old Token Consumed, Issue Rotated Child Token
        Auth-->>User: New 5-Min RS256 JWT + New HttpOnly Cookie
    else Previously Consumed Token Replayed
        Auth->>DB: Revoke Entire Token Family Immediately
        Auth-->>User: 401 Unauthorized (Session Compromised / Revoked)
    end
```

### Cryptographic Controls
- **Asymmetric Bearer JWT (`RS256`):** Short `5`-minute access tokens live strictly in SPA memory (`localStorage` / `sessionStorage` never used). Validation enforces explicit `kid` key-ID pinning against configured verification keys, with startup RSA keypair signature challenge preventing mismatched-key startups.
- **Credential Storage & Brute-Force Protection:** `BCrypt(10)` hashing paired with progressive temporary lockout tracking and immediate refresh-session revocation upon account deactivation or password reset.
- **Browser Hardening:** Narrowly scoped `HttpOnly`, `SameSite=Lax`, `Secure` cookies, SPA double-submit CSRF protection on cookie-authenticated endpoints, explicit-origin CORS allowlisting, and zero wildcard credentials.

---

## 2. Non-Hierarchical RBAC & Separation of Duties

Roles do **not** inherit downward privileges (`ADMIN` has user administration access with zero implicit operational write authority across procurement, inventory, logistics, or production execution).

- **Separation of Duties (SoD):** Requisition and purchase-order creators are strictly blocked (`403 Forbidden`) from approving their own submissions.
- **Anti-Privilege-Escalation Guardrails:** Administrators cannot assign operational roles to their own account or approve self-grants; admin role grants enforce dual-admin approval, and last-admin deactivation is blocked under pessimistic locks.
- **Server-Derived Actor Context:** Controllers extract the acting user identity solely from the verified JWT subject—never from client-supplied fields.
- **RFC 9457 Error Hygiene:** Centralized `ProblemDetail` mapping returns structured error codes and field validation metadata while stripping stack traces and SQL internals from responses.

---

## 3. PostgreSQL 4-Class Privilege Partitioning

Database schema migrations run under a dedicated **schema-owner role**, whereas the Spring Boot runtime connects as a **non-owner runtime role** (validated at application startup).

```mermaid
flowchart LR
    MIG["Schema Owner Role (Flyway DDL Only)"] -.->|"Owns Schema & Applies Versioned Migrations"| SCHEMA["PostgreSQL 18.7 Schema"]
    APP["Application Runtime Role (Non-Owner)"] -->|"Class 1: SELECT Only"| C1["Reference & Schema History Tables"]
    APP -->|"Class 2: SELECT, INSERT Only (No UPDATE / DELETE / TRUNCATE)"| C2["22 Immutable Ledger & Audit Relations"]
    APP -->|"Class 3: SELECT, INSERT, UPDATE Only"| C3["Mutable Workflow Aggregates"]
    APP -->|"Class 4: SELECT, INSERT, UPDATE, DELETE Only"| C4["Lifecycle Join & Session Tables"]
```

- **`TRUNCATE` Revoked Globally:** Zero relations grant `TRUNCATE` to the application runtime role.
- **Immutable Audit & Movement Proof:** Automated PostgreSQL integration tests execute direct SQL `UPDATE`, `DELETE`, and `TRUNCATE` statements under the runtime role against all 22 Class 2 relations and assert database-level permission denial on every single table.
