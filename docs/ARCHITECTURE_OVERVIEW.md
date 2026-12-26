# FORGEFLOW — Systems Architecture & Domain Engineering

**FORGEFLOW** is a deterministic Manufacturing & Supply Chain Control Tower architected as a **Modular Monolith** in **Java 21 LTS + Spring Boot 4.2.0 + PostgreSQL 18.7 + React 19.3.1**.

> Complete backend source code, React TypeScript SPA, and Flyway schema migrations reside in a separate private repository.

---

## 1. Layered Modular Monolith & Dependency Boundary

Every vertical business module isolates its concerns into four strict layers (`api` → `application` → `domain` ← `infrastructure`). Modules **never** query or mutate another module's private tables or JPA repositories directly; cross-module orchestration occurs strictly through transactional `@Service` application facades inside a single ACID database boundary.

```mermaid
flowchart TB
    API["API Layer (Thin Controllers, Bean Validation, DTO Records, RFC 9457 ProblemDetail)"]
    APP["Application Layer (Use Cases, Transaction Boundaries, Total-Order Locking, Idempotency & Audit)"]
    DOM["Domain Layer (Pure BigDecimal Calculators, Finite State Automata, Invariants)"]
    INFRA["Infrastructure Layer (Encapsulated Entities, Pessimistic Lock Queries, Append-Only Writers)"]
    PG[("PostgreSQL 18.7 (Non-Owner Runtime Role)")]

    API -->|"Validated DTO + Verified RS256 Principal"| APP
    APP -->|"Pure Snapshot Inputs"| DOM
    APP -->|"Service Facades & Repositories"| INFRA
    INFRA -->|"JDBC / JPA (ddl-auto: validate)"| PG
```

### Vertical Domain Modules & Quantitative Invariants

| Module | Core Algorithms & Responsibilities | Enforced Domain Invariants |
|---|---|---|
| **Identity & Access** | First-party `RS256` 5-min JWT issuer/verifier, rotating refresh families, RBAC, progressive lockout | Non-hierarchical 9-role matrix; dual-admin `ADMIN` approval; self-role-grant ban |
| **Master Data & Suppliers** | Single-unit `NUMERIC(20,6)` precision policies, IANA timezone projection, offers, cohort scorecards | `BigDecimal`-only arithmetic; attestation-gated `INSUFFICIENT_DATA` (`0` silent weight shifts) |
| **BOM & Production** | Single-level immutable `RELEASED` BOM versions, firm demand at `APPROVED`, serialized release | Upward `CEILING` rounding on BOM explosion; overproduction rejected (`409 Conflict`) |
| **Inventory & Forecasting** | Zero-sum double-entry ledger, quantity-specific holds, internal transfers, Two-Pool ATP | `ON_HAND >= RESERVED >= 0`; `INTERNAL_TRANSIT` & `QUARANTINED` never reservable |
| **Procurement & Remedies** | Immutable PO revisions, 15-bucket tranches, pre-acceptance replacements, claims, returns | Partition sum conservation (`∑ b_i = Q_auth`); 10-bucket post-acceptance claims isolated |
| **Shipments & Custody** | Carrier event deduplication, monotonic sequence guards, custody receipts, QA inspection | Carrier events never create stock; physical receipt custody floor prevents double-counting |
| **Risk, Recovery & Simulation** | `REPEATABLE READ` MVCC risk capture, normalized ranker, what-if sandbox | Freshness version-vector lock validation; zero live mutations during simulations |

---

## 2. Precision Arithmetic & Temporal Determinism

- **Exact Decimal Arithmetic:** All persisted quantities use fixed-point `BigDecimal` mapped to PostgreSQL `NUMERIC(20,6)` and strictly validated against each material's permitted unit scale. INR monetary values use `NUMERIC(19,4)`. Floating-point `float`/`double` types are prohibited across domain and ledger calculations.
- **BOM Explosion Rounding:** Component demand is multiplied cleanly in exact decimal precision and rounded strictly upward (`RoundingMode.CEILING`) to the component's permitted scale, recording the rounding rule version alongside the requirement.
- **UTC Instants vs. Warehouse Local Dates:** All event timestamps are persisted in UTC (`TIMESTAMPTZ`), while operational planning buckets, OTD comparisons, and cohort windows project instants into each warehouse's configured IANA timezone (default `Asia/Kolkata`) to obtain deterministic local `DATE` boundaries.

---

## 3. Algorithmic Complexity & Formal Conservation Laws

### Two-Pool Discrete-Event Forecast Sweepline
- **Asymptotic Complexity:** `O((D + S) log(D + S))` time to merge and sort `D` firm production requirements and `S` committed usable supply segments chronologically, followed by a single `O(D + S)` linear sweepline pass (`O(D + S)` auxiliary space).
- **Deterministic Tie-Breaking:** At equal timestamps, firm demands precede supply (`materialNeedBy` → `priority` → `approvedAt` → `orderId`), a hypothetical unreserved demand cursor at `t` is inserted after existing demand and before same-timestamp supply, and a synthetic **terminal checkpoint** closes the protection horizon (`<= 365` days) so `min` never runs over an empty set.
- **Two-Pool Conservation:**
  - `FreeNetBalance(k) = OpeningFree - OverdueUnreserved + UsableSupply(k) - FutureUnreserved(k)`
  - `ProjectedReservedPhysical(k) = OpeningReserved - ReservedDemandProcessed(k)`
  - `ATP(t) = max(0, min { FreeNetBalance(k) | k at or after proposed cursor at t })` (or `null` when `INCOMPLETE_HORIZON`).
- **Dual Reconciliation Check:** An independent aggregate check verifies `ProjectedPhysicalOnHand(k) - ProjectedUnreservedBacklog(k) == TotalNetBalance(k)` at every checkpoint without allowing unreserved demand to consume reserved stock.

### 15-Bucket PO Tranche Conservation & Physical Custody Floor
Every PO tranche tracks its authorized quantity `Q_auth` across **15 mutually exclusive, collectively exhaustive state buckets**:
`∑_{i=1}^{15} b_i = Q_auth`
- Pre-acceptance rejections transition within `Q_auth` (`REJECTED_PENDING_REMEDY` → `REPLACEMENT_DUE` → `ACCEPTED_FULFILLED`), preventing duplicate supply or inflation of original PO obligations.
- When physical warehouse receiving occurs before delayed carrier dispatch webhooks arrive, custody advances deterministically via the **Monotonic Physical Custody Floor**:
  `effective_dispatched_qty = max(dispatch_evidence_qty, physically_received_qty)`
  When late dispatch notices finally arrive, `dispatch_evidence_qty` catches up cleanly without decrementing open allocations twice.
- Post-acceptance latent defects never rewrite historical fulfilment; instead, they open isolated obligations in a separate **10-bucket Supplier Claim Ledger** and quantity-specific **Inventory Holds**.

### Normalized 0–100 Recovery Ranker & Feasibility Gates
- Candidates must pass hard deterministic **feasibility gates** (authority scope, active material/offer eligibility, valid target window, and optional `approved_budget_limit_INR`) before scoring.
- Scoring normalizes cost cleanly against an explicit reference parameter **`cost_normalization_scale_INR`**, deliberately decoupled from `approved_budget_limit_INR`, and applies fixed weights to rankable candidates. Missing essential inputs fail closed as `NOT_RANKABLE` rather than fabricating synthetic estimates.

---

## 4. Concurrency Control & Deadlock-Freedom Proof

### Formal Total-Order Lock Acquisition (`≺`)
Whenever an operation touches multiple rows (e.g., BOM component reservations during order release, multi-line inventory transfers, or multi-entity recommendation execution), FORGEFLOW assigns a strict total order `≺` defined lexicographically by `(entity_type_rank, UUID)`:
1. For any set of required lock targets $L = \{r_1, r_2, \dots, r_m\}$, transactions first sort $L$ in `O(M log M)` under `≺` before issuing `PESSIMISTIC_WRITE` (`SELECT ... FOR UPDATE`).
2. Suppose for contradiction a cycle exists in the PostgreSQL Wait-For Graph: $T_1 \to T_2 \to \dots \to T_k \to T_1$. Each wait edge $T_i \to T_j$ implies $T_i$ requested a resource $x$ held by $T_j$ after already holding some resource $y \prec x$. Since $T_j$ only acquires resources strictly greater under `≺` than all resources it currently holds, resource ranks along the cycle must strictly increase: $\text{rank}(r_1) < \text{rank}(r_2) < \dots < \text{rank}(r_1)$ — a contradiction. Therefore, the Wait-For Graph is strictly **acyclic**, guaranteeing **deadlock freedom**.

### Concurrency Race Catalog & Mitigations

| Contention Race Scenario | Root Database Hazard | FORGEFLOW Engineering Control |
|---|---|---|
| **Phantom Earlier-Priority Order Release** | Under `READ COMMITTED`, `FOR UPDATE` locks existing rows but cannot prevent a parallel transaction from inserting an earlier-due firm order | Dedicated per-`(warehouse_id, material_id)` row in `demand_allocation_guards` locked before demand-priority checks and atomic reservations |
| **Concurrent Available Stock Oversell** | Two releases reading `on_hand - reserved` concurrently could both approve non-overlapping shares exceeding physical stock | Deterministic sorted `PESSIMISTIC_WRITE` lock on `inventory_balances` row + ledger + check constraints |
| **Double Reversal on Append-Only Ledger** | Runtime role lacks `UPDATE` privilege on movement groups, so status flags cannot simply be toggled | Transaction-scoped advisory lock (`pg_advisory_xact_lock`) keyed by original group UUID + unique partial index (`uq_single_movement_reversal`) |
| **Torn Multi-Query Risk / Score Snapshot** | Multi-table reads under `READ COMMITTED` observe different committed states mid-evaluation | **Two-Phase MVCC**: read everything inside one short `REPEATABLE READ, READ ONLY` transaction; compute in Java outside DB locks |
| **Stale Recommendation Execution** | Operational state (stock, tranche balance, demand qty, assessment) changes between ranking and user execution | Write-time `PESSIMISTIC_WRITE` re-lock compares current version vectors (`ASSESSMENT`, `DEMAND_REQ`, `PRODUCTION_ORDER`, `PO`, `PO_TRANCHE_BAL`), failing closed with `409 Conflict` |
| **Duplicate / Tampered Network Retries** | Retried POST commands either double-book stock or silently alter parameters | Mandatory `Idempotency-Key` bound to canonical `SHA-256` payload digest; exact replay on match, `409 Conflict` on mismatch |
