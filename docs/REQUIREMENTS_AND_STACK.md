# FORGEFLOW — Functional Requirements Specification, 12-Module Decomposition & Software Bill of Materials

This document specifies **FORGEFLOW**'s exact release boundaries (`Core V1`, `V1.1`, `V1.2`), all **12 vertical backend modules + shared cross-cutting kernel**, all **12 composite React SPA operational views**, the **12-step central end-to-end workflow**, and the complete pinned **software, runtime, framework, and package stack**.

---

## 1. Functional Requirements Specification & Release Scope

### Core V1 — Central Portfolio Control Tower
1. **Identity, Session & Non-Hierarchical RBAC:** First-party `5`-minute `RS256` JWT issuer/decoder (`kid`-pinned + startup keypair challenge), `BCrypt(10)` with 5-failure progressive lockout, rotating `HttpOnly` refresh cookies with family compromise revocation, `BroadcastChannel` multi-tab single-flight sync, SPA CSRF protection, explicit-origin CORS, non-hierarchical 9-role `@PreAuthorize`, dual-admin escalation, and last-admin protection.
2. **Master Data, Units & Policies:** Single canonical unit per material, INR-only currency (`NUMERIC(20,6)` quantities via Java `BigDecimal`, `NUMERIC(19,4)` INR costs), UTC `TIMESTAMPTZ` storage with warehouse IANA `DATE` projection (default `Asia/Kolkata`), `material_warehouse_policies` (safety stock & reorder point), and automatic `WAREHOUSE` `inventory_locations`.
3. **Suppliers & Material Offers:** Supplier profiles, INR unit pricing, Minimum Order Quantity (MOQ), positive calendar-day lead-time estimates, validity windows, and immutable MVCC cohort scorecards (`OTD 30%`, `Accepted Fulfilment 25%`, `Quality 20%`, `Delay 15%`, `Supplier-Attributable Exceptions 10%`), gated behind immutable coverage attestations (`INSUFFICIENT_DATA` fallback).
4. **Single-Level Versioned BOM & Production Planning:** `FINISHED_GOOD`-only headers, `RAW_MATERIAL`/`COMPONENT`-only lines, immutable `RELEASED` BOM versions with pessimistic non-overlap guards, upward `CEILING` quantity explosion, `DRAFT` vs. `APPROVED` firm demand, `demand_allocation_guards` serialized release reservations (`needBy > priority > approvedAt > UUID`), `RELEASED` reschedule `409` rejection, and atomic `cancelled_qty` closure.
5. **Inventory Core & Chronological Two-Pool ATP (`O((D + S) log(D + S))`):** Location (`WAREHOUSE`, `INTERNAL_TRANSIT`, `SYSTEM_SOURCE`, `SYSTEM_SINK`) decoupled from condition (`AVAILABLE`, `QUARANTINED`, `BLOCKED`), append-only zero-sum ledger groups (`∑ signed_qty = 0`), two-pool forecast (`FreeNetBalance` vs. `Reserved`), overdue opening demand partitioning, demand-before-supply same-timestamp tie-breaking, terminal horizon checkpoint (`INCOMPLETE_HORIZON` -> `ATP = null`), and canonical `SHA-256` forecast snapshot replay.
6. **Procurement, Shipments & Custody Floor:** `DRAFT` requisitions with Separation of Duties (SoD), immutable PO revisions, mutually exclusive **15-bucket PO tranche partition** (`∑ b_i = Q_auth`), carrier dispatch deduplication & monotonic sequence guards, `effective_dispatched_qty = max(dispatch_evidence_qty, physically_received_qty)` custody floor, persistent `shipment_discrepancies`, `QUARANTINED` physical receiving, and QA inspection transitions.
7. **MVCC Risk Assessments, Ranking & Explicit Recovery Execution:** Short `REPEATABLE READ, READ ONLY` capture + canonical `SHA-256` replay, episode deduplication, deterministic feasibility gates decoupling `cost_normalization_scale_INR` from `approved_budget_limit_INR`, missing-input `NOT_RANKABLE` fail-closed guard, sorted `FOR UPDATE` version-vector `409 Conflict` revalidation on execute, and internal command execution (`DRAFT` alternate-supplier requisition / `internal_expedite_requests`).
8. **Append-Only Audit & Structured Errors:** Transactional JSONB audit logs on Class 2 write-protected tables and sanitized `RFC 9457 ProblemDetail` errors.

### V1.1 — Closed-Loop Production Execution, Remedies & Operations
1. **Production Material Execution:** Consumption (`Actual = Incorporated + Wastage <= remaining reservation`) issuing `PRODUCTION_ISSUE` movements, `QUARANTINED` output entry with hard `409` overproduction rejection + durable `REQUIRES_NEW` diagnostic log, output QA (`AVAILABLE`/`BLOCKED`/`SCRAP`), and `complete` / `close-with-variance` releasing residual unconsumed reservations into `cancelled_qty`.
2. **Pre- & Post-Acceptance Remedies:** `PRE_ACCEPTANCE_REPLACEMENT` shipments/inspections constrained within `Q_auth`, isolated **10-bucket post-acceptance claim ledger**, replacement allocations without inflating original PO fulfilment, quantity-specific `inventory_holds` with explicit source-condition restoration (`AVAILABLE`/`QUARANTINED`/`BLOCKED`), and supplier return dispatch reconciliation.
3. **Internal Warehouse Transfers & Operations:** `INTERNAL_TRANSIT` transfers conserving `Dispatched = Received + OutstandingTransit + DocumentedLoss`, controlled stock adjustments, global exception assignment workflow, in-app notifications, supplier analytics, and admin/audit log viewer.

### V1.2 Extension & Explicit Out-of-Scope Boundaries
- **V1.2 What-If Simulation Sandbox:** Captures `REPEATABLE READ, READ ONLY` snapshots + `SHA-256` hash and evaluates `SHIPMENT_DELAY`, `SUPPLIER_FAILURE`, `ALTERNATE_SUPPLIER`, `TRANSFER`, `RESCHEDULE`, and `ADDITIONAL_PROCUREMENT` scenarios with **zero live operational DB mutations**.
- **Explicitly Excluded (Never Faked):** Multi-tenancy, general ledger / AP / AR accounting, CRM / tax / customer portals, bin/rack slotting, lot/serial genealogy, multi-level BOM MRP, planned overproduction, PLC / IoT / MES machine control, LLM/ML risk prediction, Kafka / Redis / Docker runtime dependency, and external ERP/carrier/email APIs.

---

## 2. 12-Module Architecture & 12 Composite SPA Views

```mermaid
flowchart LR
    subgraph Views["Client Tier: 12 Composite React SPA Views"]
        V1["Login · Dashboard · MasterData · BomProduction"]
        V2["InventoryForecast · Procurement · Logistics · ProdExec"]
        V3["RiskRecovery · ExceptionsNotifs · Analytics · AdminAudit"]
    end

    subgraph Kernel["Shared Cross-Cutting Kernel (shared)"]
        S1["RS256 kid JWT · BroadcastChannel Refresh · SPA CSRF · Role Guard"]
        S2["RFC 9457 ProblemDetail · SHA-256 Idempotency · Role-Separation Check"]
    end

    subgraph Core["12 Vertical Domain Modules (api -> application -> domain <- infrastructure)"]
        M1["identity · masterdata · supplier · bom"]
        M2["production · inventory · procurement · shipment"]
        M3["risk · simulation · operations · audit"]
    end

    Views --> Kernel --> Core
```

| Domain Module (`com.forgeflow.*`) | Core Responsibility & Algorithms | Primary Persistence / Guarantees |
|---|---|---|
| `identity` | `RS256` 5-min JWT issuer, refresh token families, 5-failure lockout, user admin | Rotating `HttpOnly` cookie sessions; dual-admin grant & last-admin lock |
| `masterdata` | Materials, unit precision scales, INR costs, warehouses, planning policies | Auto `WAREHOUSE` location creation; single canonical unit invariant |
| `supplier` | Suppliers, material offers, MVCC cohort scorecards, coverage attestations | `REPEATABLE READ` snapshot capture; `INSUFFICIENT_DATA` attestation gate |
| `bom` | Single-level BOM headers/lines, immutable `RELEASED` versions, `CEILING` scaling | Pessimistic release overlap lock; zero self-referential lines |
| `production` | Plans, `APPROVED` firm demand, `release` serialization, consumption, outputs, variance | `demand_allocation_guards` priority queue; `409` overproduction rejection |
| `inventory` | Double-entry zero-sum ledger, balances, reservations, holds, transfers, Two-Pool ATP | `∑ signed_qty = 0`; `O((D+S) log(D+S))` sweepline; `pg_advisory_xact_lock` reversals |
| `procurement` | Requisitions (SoD), immutable POs, 15-bucket tranches, GR QA, claims, returns | `∑ b_i = Q_auth`; 10-bucket claim isolation; replacement tracking |
| `shipment` | Split tranche allocations, carrier sequence guards, physical custody floor | `max(dispatch_evidence, received)` floor; durable `shipment_discrepancies` |
| `risk` | Snapshot risk assessments, episode deduplication, normalized 0–100 ranker, Control Tower | Version-vector `FOR UPDATE` `409` revalidation; `cost_normalization_scale_INR` separation |
| `simulation` | Immutable snapshot capture & pure-function what-if scenario stress testing | Zero database writes on live operational inventory/PO tables |
| `operations` | Global exceptions lifecycle, append-only exception history, in-app notifications | Class 2 immutable exception audit trail; keyset/tie-broken pagination |
| `audit` | Append-only JSONB audit writer & filtered admin viewer | Class 2 PostgreSQL privileges (`UPDATE`/`DELETE`/`TRUNCATE` denied) |
| `shared` | Security filters, `JwtKeyProvider`, `IdempotencyService`, `CanonicalHashSupport`, `TimeSupport` | Startup RSA challenge, `SHA-256` request-hash conflict guard, `ProblemDetail` mapping |

### 12 Composite SPA Views (`React 19.3.1 + TypeScript 7.0.2 + React Router 8.5.5`)
`LoginPage` · `DashboardPage` (Control Tower KPIs & Shortage Radar) · `MasterDataPage` (Materials, Warehouses, Policies, Suppliers & Offers) · `BomProductionPage` (BOM Releases, Approved Orders & Serialized Release) · `InventoryPage` (Two-Pool ATP Timeline, Balances, Ledger & Reconcile) · `ProcurementPage` (Requisitions, PO Tranches, Receipts, QA & Claims/Returns) · `LogisticsPage` (Allocations, Dispatch Timeline, Discrepancies & Internal Transfers) · `ProductionExecutionPage` (Consumptions, Outputs, Output QA & Variance Closure) · `RiskRecoveryPage` (Risk Episodes, Normalized Candidate Ranker & Replay/Execute) · `ExceptionsNotificationsPage` · `AnalyticsPage` (Lazy-loaded `Recharts` Supplier Scorecards & What-If Simulations) · `AdminAuditPage` (Users, Role Matrix & Audit Viewer).

---

## 3. Central 12-Step End-to-End Portfolio Execution Flow

1. Create Supplier, Material, Offer, Warehouse, Released Single-Level BOM, and Approved Production Order (creating firm demand).
2. Create and approve an external Purchase Order tranche (ensuring Separation of Duties).
3. Allocate the PO tranche to a supplier shipment and record carrier dispatch.
4. Record a delayed carrier shipment event shifting the confirmed usable ETA past material staging.
5. Recompute the `O((D + S) log(D + S))` Two-Pool Discrete-Event Forecast from one MVCC snapshot.
6. Detect the exact production requirement shortage event and first projected unreserved backlog timestamp.
7. Generate an explainable Risk Assessment + deduplicated Risk Episode with canonical `SHA-256` input vector.
8. Generate and deterministically rank feasible recovery candidates against `cost_normalization_scale_INR` and hard budget/feasibility gates.
9. Authorized Supply/Production planner accepts a feasible internal recommendation.
10. Execute the Core V1 action (`DRAFT` alternate-supplier PO requisition or `internal_expedite_requests`) under sorted `PESSIMISTIC_WRITE` version-vector revalidation + mandatory `Idempotency-Key`.
11. Recompute downstream Two-Pool ATP & risk projections to confirm backlog recovery.
12. Inspect conserved PO tranches, ledger movements, execution history, and append-only audit trail.

---

## 4. Software, Applications, Frameworks & Pinned Packages

### Runtime, Database & Build Applications
| Component | Version / Configuration | Role in FORGEFLOW |
|---|---|---|
| **Eclipse Temurin JDK** | `21.0.13.1` LTS (x64) | JVM target compiled cleanly with strict `javac -Xlint:all` (`0` warnings) |
| **PostgreSQL** | `18.7` | Primary RDBMS (`67` tables, `MVCC`, `REPEATABLE READ`, advisory locks, `pg_dump`/`pg_restore`) |
| **Apache Maven Wrapper** | `3.10.3` (`-T1` serial mode) | Reproducible dependency resolution, `Flyway`, and integration test execution |
| **Node.js & npm** | Node `26.15.0` LTS (`>=26.15.0 <27.0.0`), npm `11.21.3` | Toolchain runtime for strict TypeScript checking, Vite bundling, and Vitest |
| **Git & GitHub Actions** | Git CLI + Ubuntu Actions (`node 22`) | Source control (`CreatorCause` private core + `forgeflow-showcase` public CI) |

### Backend Java Frameworks & Spring Boot `4.2.0` Dependencies
*(Managed via `spring-boot-starter-parent:4.2.0` BOM: Spring Framework `7.1.0`, Spring Security `7.2.0`, Hibernate `7.4.15.Final`, Flyway `12.11.0`, JUnit Jupiter `6.1.3`, Mockito `5.24.0`, HikariCP)*
- **Core Starters:** `spring-boot-starter-webmvc`, `spring-boot-starter-data-jpa`, `spring-boot-starter-security`, `spring-boot-starter-security-oauth2-resource-server` (stateless `RS256` bearer validation only), `spring-boot-starter-validation`, `spring-boot-starter-actuator`.
- **Database & Migrations:** `spring-boot-starter-flyway`, `org.flywaydb:flyway-database-postgresql`, `org.postgresql:postgresql` (versioned `V1`–`V8` migrations).
- **Test Stack:** `spring-boot-starter-test`, `spring-boot-starter-security-test`, `spring-boot-starter-webmvc-test`, JUnit Jupiter `6.1.3`, Mockito `5.24.0`, AssertJ.

### Frontend TypeScript & Exact Pinned Packages (`package.json` Lock)
- **Runtime UI & Routing:** `react@19.3.1`, `react-dom@19.3.1`, `react-router@8.5.5`, native `fetch` (zero Axios overhead; `BroadcastChannel` tab refresh sync).
- **Build & Styling:** `typescript@7.0.2`, `vite@8.4.4`, `@vitejs/plugin-react@6.3.1`, `tailwindcss@4.3.5`, `@tailwindcss/vite@4.3.5`.
- **Visualization & Icons:** `recharts@3.11.3` (route-split lazy charts), `lucide-react@1.93.0`.
- **Frontend Test & Types:** `vitest@5.1.2`, `@testing-library/react@16.3.3`, `jsdom@31.3.0`, `@types/react@19.3.4`, `@types/react-dom@19.3.0`.

### Hardware-Constrained Resource Envelope (8 GB Laptop Target)
- Bounded JVM heap (`-Xms256m -Xmx1024m`), HikariCP max pool `<= 5`, `Flyway` migrations under a separate schema-owner role (`ddl-auto: validate`), serial Maven builds (`-T1`), and zero heavy external broker/cache services (`0` Kafka/Redis/Docker requirements).
