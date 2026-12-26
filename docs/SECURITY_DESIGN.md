# FORGEFLOW — Defense-in-Depth Security Architecture & STRIDE Model

FORGEFLOW applies defense-in-depth across browser transport hygiene, stateless cryptographic authentication, non-hierarchical authorization, API idempotency, and PostgreSQL privilege compartmentalization.

---

## 1. Authentication, Token Families & Multi-Tab Sync

```mermaid
sequenceDiagram
    autonumber
    actor User as SPA Browser Tabs
    participant BC as BroadcastChannel Sync
    participant Filter as Security Filter Chain
    participant Auth as Auth Service & Lockout Guard
    participant DB as PostgreSQL Refresh Sessions

    User->>Filter: Request CSRF Bootstrap Token
    Filter-->>User: Set SPA Double-Submit CSRF Token
    User->>Filter: Submit Credentials + CSRF Token
    Filter->>Auth: Verify BCrypt(10) + Check 5-Failure Progressive Lockout
    Auth->>DB: Persist Hashed Refresh Session (New Family UUID)
    Auth-->>User: Return 5-Min RS256 JWT (Memory Only) + HttpOnly Refresh Cookie
    Note over User,DB: Concurrent Multi-Tab Refresh Coordination
    User->>BC: Acquire Single-Flight Refresh Leader Lock Across Tabs
    BC->>Filter: Execute Single Refresh Request (+ CSRF Token)
    alt Refresh Token Valid & Unconsumed
        Auth->>DB: Mark Parent Token Consumed, Issue Rotated Child Token
        Auth-->>BC: New 5-Min RS256 JWT + Rotated HttpOnly Cookie
        BC-->>User: Broadcast Fresh Access Token to Peer Tabs
    else Previously Consumed Token Replayed (Reuse Theft Detected)
        Auth->>DB: Revoke Entire Refresh Token Family Immediately in O(1)
        Auth-->>User: 401 Unauthorized (Token Family Compromised)
    end
```

### Cryptographic Controls
- **Startup RSA Keypair Validation & `kid` Pinning:** On boot, `JwtKeyProvider` executes a cryptographic sign-and-verify self-challenge over the configured RSA private/public keypair before serving traffic. Incoming bearer tokens are verified strictly via `RS256` with explicit key-ID (`kid`) matching.
- **Zero Persistent Client Secrets:** Short `5`-minute access JWTs live exclusively in JavaScript module memory (`localStorage` and `sessionStorage` are never written). Deactivation or password resets immediately revoke active refresh families so compromised sessions expire within at most 5 minutes.
- **Brute-Force & Transport Hardening:** `BCrypt(10)` password digests, 5-failure progressive lockout windows, strictly scoped `HttpOnly` / `SameSite=Lax` cookies, SPA CSRF protection on cookie-authenticated session mutations, explicit-origin CORS allowlists, and zero wildcard credentials.

---

## 2. STRIDE Threat-Model Matrix

| STRIDE Category | Concrete Threat Vector | Engineered Mitigation in FORGEFLOW | Verification Proof |
|---|---|---|---|
| **Spoofing** | Stolen bearer JWT, mismatched key deployment, forged actor fields in JSON requests | `RS256` `kid`-pinned verification, startup private/public challenge, and server-derived JWT subject (`actorId` ignored from client DTOs) | Token signature mismatch, tampered `kid`, and client-spoofed `actorId` tests |
| **Tampering** | Mutation of audit logs, historical inventory movements, claim events, or retried idempotent payloads | `22` append-only SQL tables denying `UPDATE`/`DELETE`/`TRUNCATE` at the PostgreSQL role layer + `SHA-256` request payload hashing on `Idempotency-Key` | PostgreSQL privilege assertions (`UPDATE`/`DELETE`/`TRUNCATE` rejected); payload-mismatch `409 Conflict` |
| **Repudiation** | Denying who released an order, overrode stock, or executed a recovery action | Transactional JSONB audit entries capturing authenticated subject, UTC timestamp, correlation ID, before/after state, and canonical snapshot digest | End-to-end immutable audit log completeness assertions across domain workflows |
| **Information Disclosure** | Stack traces, SQL schema leaks in error responses, cross-origin credential leakage, or XSS access to tokens | Centralized `RFC 9457 ProblemDetail` mapping with sanitized field errors; in-memory-only JWT; `HttpOnly` refresh cookies; explicit CORS | Packaged JAR secret audit (`0` configs/keys bundled) + HTTP `ProblemDetail` contract tests |
| **Denial of Service** | Unbounded multi-tab refresh storms, missing pagination, JVM heap exhaustion, or DB connection starvation | `BroadcastChannel` single-flight refresh lock, bounded keyset/page queries with deterministic `id` tie-breakers, Hikari `<= 5`, `<= 1 GB` JVM heap | Multi-threaded concurrency & bounded-resource boot verification on constrained host |
| **Elevation of Privilege** | Admin self-granting operational write rights, self-approving own POs, or runtime SQL `DROP`/`TRUNCATE` | Non-hierarchical 9-role `@PreAuthorize` matrix, Separation of Duties (`403`), self-role-grant prohibition, dual-admin `ADMIN` escalation, non-owner SQL role | Role-by-endpoint `401`/`403` matrix, SoD checks, self-grant denial, and `pg_roles` owner validation |

---

## 3. Non-Hierarchical RBAC & Separation of Duties

Roles in FORGEFLOW form an orthogonal capability partition across **9 functional roles** with zero implicit inheritance:
- **`ADMIN` Boundary:** Administrative authority manages accounts and inspections without inheriting operational write privileges over procurement approvals, stock adjustments, or production release.
- **Separation of Duties (SoD):** Requisition and purchase-order submitters are programmatically denied (`403 Forbidden`) when attempting to approve their own submissions.
- **Last-Admin & Escalation Locks:** Deactivating or stripping the final active `ADMIN` fails closed under `PESSIMISTIC_WRITE` locking, while privileged `ADMIN` role assignments enforce two-person approval outside initial single-use bootstrap.

---

## 4. PostgreSQL 4-Class Privilege Partitioning

Database migrations execute under a dedicated **schema-owner role**, while the live application runtime connects strictly under an unprivileged **non-owner runtime role** validated on startup by `MigratorRoleSeparationValidator`.

```mermaid
flowchart LR
    MIG["Schema Owner Role (Flyway DDL Only)"] -.->|"Owns Schema & Runs V1–V8 Migrations"| SCHEMA["PostgreSQL 18.7 Schema (67 Relations)"]
    APP["Application Runtime Role (Non-Owner)"] -->|"Class 1: SELECT Only"| C1["Reference, Seed & Migration History Tables"]
    APP -->|"Class 2: SELECT, INSERT Only (No UPDATE / DELETE / TRUNCATE)"| C2["22 Immutable Ledger, Audit, Score & Evidence Relations"]
    APP -->|"Class 3: SELECT, INSERT, UPDATE Only"| C3["Mutable Workflow Aggregates & Allocation Guards"]
    APP -->|"Class 4: SELECT, INSERT, UPDATE, DELETE Only"| C4["Lifecycle Join & Refresh-Session Tables"]
```

- **Global `TRUNCATE` Denial:** `information_schema.role_table_grants` verification confirms `0` `TRUNCATE` grants across all `67` application relations.
- **SQL-Enforced Immutability:** Integration assertions execute live `UPDATE`, `DELETE`, and `TRUNCATE` statements as the runtime database role against every Class 2 ledger and audit relation, verifying database permission denial (`42501` insufficient privilege).
