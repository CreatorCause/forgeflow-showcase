# FORGEFLOW — Engineering Verification & Reliability Report

Every automated test suite, compiler static check, database privilege matrix verification, disaster-recovery drill, and production bundle verification passed cleanly against the complete application (maintained in a separate private repository).

---

## Verification Pipeline Overview

```mermaid
flowchart LR
    LINT["javac -Xlint:all (280 Java Files)"] -->|"0 Warnings / 0 Errors"| INT["JUnit 6 + Spring Boot 4.2 Suite (PostgreSQL 18.7)"]
    INT -->|"57 / 57 Passed"| DBSEC["Runtime SQL Role Matrix (67 Tables)"]
    DBSEC -->|"22 Append-Only Write-Protected"| DR["pg_dump / pg_restore Parity Audit"]
    DR -->|"0 Bad Balances"| FE["Strict TypeScript 7.0 + Vite 8.4 + Vitest 5.1"]
    FE -->|"7 / 7 SPA Tests Passed"| PKG["JAR Artifact Secret Scan: 0 Issues"]
```

---

## Observed Verification Matrix

| Verification Layer | Scope & Method | Observed Result |
|---|---|---|
| **Backend Integration, Concurrency & Unit Suite** | JUnit Jupiter `6.1.3` + Spring Boot `4.2.0` against live PostgreSQL `18.7` (`Flyway V1–V8`) | **57 / 57 Passed** (`0` failures, `0` errors, `0` skipped) |
| **Java Compiler & Strict Lint Sweep** | `javac -Xlint:all` across `262` main + `18` test Java files | **0 Warnings, 0 Errors** |
| **Database Privilege Matrix Verification** | Metadata inspection (`information_schema.role_table_grants`) + live `UPDATE`/`DELETE`/`TRUNCATE` SQL denial tests across all `67` relations | **Verified Passed** (`0` `TRUNCATE` grants; all `22` Class 2 relations append-only) |
| **Concurrency & Race-Condition Suite** | Multi-threaded stock reservation races, phantom order release serialization (`demand_allocation_guards`), concurrent ledger reversal, `REPEATABLE READ` snapshot skew injection | **Verified Passed** (`0` oversell, strict priority ordering, at-most-once reversal, consistent snapshot capture) |
| **Frontend Build & SPA Workflow Suite** | Strict TypeScript `7.0.2`, Vite `8.4.4` production bundle, Vitest `5.1.2` + React Testing Library `16.3.3` | **7 / 7 Passed**, **0** TypeScript errors |
| **Disaster Recovery (`pg_dump` / `pg_restore`)** | Compressed binary dump (`pg_dump -Fc`) restored (`pg_restore --clean --if-exists --no-owner`) onto clean PostgreSQL `18.7` target + full SQL invariant & test re-run | **Verified Passed** (`0` negative/over-reserved balances; `57/57` tests pass on restored DB) |
| **Artifact & Secret Hygiene** | Repackaged Spring Boot executable JAR entry inspection (`jar tf`) + `.gitignore` verification | **0** `.env`, local config, or private PEM/key files bundled |
| **Live Runtime Migration & Health** | Clean database migration through Flyway `V1`–`V8` + actuator liveness/readiness & startup RSA signature challenge | **Status: `UP`** (`liveness` & `readiness`) |

---

## Domain & Invariant Coverage Breakdown (`57` Backend + `7` Frontend Specs)

1. **Authentication, RBAC & SQL Hardening:** First-party `RS256` JWT validation (`kid` pinning), rotating refresh-token family compromise revocation, brute-force lockout, non-hierarchical 9-role endpoint `401`/`403` enforcement, Separation of Duties, dual-admin `ADMIN` escalation, last-admin lock protection, non-owner runtime validation, and SQL `UPDATE`/`DELETE`/`TRUNCATE` denial proofs.
2. **Inventory Ledger, Two-Pool ATP & Reservations:** Exact `F-01`–`F-11` chronological discrete-event forecast proofs (hard earmark protection, future unreserved supply credit, overdue opening demand partitioning, same-timestamp tie-breaking, terminal checkpoint non-emptiness, `INCOMPLETE_HORIZON` guard), forecast snapshot `SHA-256` replay, concurrent oversell safety, and zero-sum ledger reversal locks.
3. **BOM & Priority Production Demand:** Single-level `RELEASED` BOM immutability, non-overlapping release locks, `CEILING` quantity scaling, `demand_allocation_guards` priority queueing (`needBy > priority > approvedAt > UUID`), cancellation/variance residual demand closure (`cancelled_qty`), and `409` overproduction rejection.
4. **Procurement, Custody Floor, Claims & Returns:** `15`-bucket PO tranche sum conservation, immutable PO revisions, pre-acceptance replacement tracking, monotonic physical receipt custody floor (`max(dispatch, received)`), late/out-of-order carrier event sequence guards, persistent shipment discrepancy diagnostics, `10`-bucket claim workflows, and quantity-specific hold restoration across `AVAILABLE`/`QUARANTINED`/`BLOCKED`.
5. **MVCC Scorecards, Risk Ranking, Simulation & E2E Flow:** `REPEATABLE READ, READ ONLY` MVCC snapshot skew tests, attestation-gated `INSUFFICIENT_DATA`, `cost_normalization_scale_INR` vs `approved_budget_limit_INR` separation, locked `409` stale vector rejection on execution, zero-mutation what-if simulation proofs, full end-to-end showcase workflow, and frontend token-sync / `RFC 9457` error handling tests.

---

## Resource & Latency Discipline (8 GB RAM Target)

- **JVM & Pool Caps:** Verified stable full-stack execution under `-Xms256m -Xmx1024m` heap constraints with HikariCP pool size bounded at `<= 5` connections and serial `-T1` Maven verification.
- **UI Code-Splitting:** Heavy analytics charts (`Recharts`) load lazily only on analytics routes while keeping initial navigation light and deterministic.
