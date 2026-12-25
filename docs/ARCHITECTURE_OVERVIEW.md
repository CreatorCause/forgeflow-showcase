# FORGEFLOW — Systems Architecture & Domain Engineering

**FORGEFLOW** is a deterministic Manufacturing & Supply Chain Control Tower architected as a **Modular Monolith** in **Java 21 LTS + Spring Boot 4.2 + PostgreSQL 18.7 + React 19.3**.

> Complete backend source code, React TypeScript SPA, and Flyway schema migrations reside in a separate private repository.

---

## 1. Layered Modular Monolith & Dependency Rule

Every vertical business module isolates its internal concerns into four strict layers (`api` → `application` → `domain` ← `infrastructure`). Modules **never** read or mutate another module's persistence repositories directly; cross-module orchestration occurs strictly via transactional `@Service` facades inside a single ACID transaction boundary.

```mermaid
flowchart TB
    API["API Layer (Thin Controllers, Bean Validation, DTO Records, RFC 9457 ProblemDetail)"]
    APP["Application Layer (Use Cases, Transaction Boundaries, Sorted Locking, Audit & Idempotency)"]
    DOM["Domain Layer (Pure BigDecimal Calculators, Finite State Automata, Invariants)"]
    INFRA["Infrastructure Layer (Encapsulated Entities, Pessimistic Lock Queries, Append-Only Writers)"]
    PG[("PostgreSQL 18.7")]

    API -->|"Validated DTO + Verified JWT Principal"| APP
    APP -->|"Pure Inputs"| DOM
    APP -->|"Service Facades & Repositories"| INFRA
    INFRA -->|"JDBC / JPA (ddl-auto: validate)"| PG
```

### Vertical Domain Modules

| Module | Core Algorithms & Responsibilities | Key Invariants |
|---|---|---|
| **Identity & Access** | RS256 5-min JWT issuer/verifier, rotating refresh families, RBAC, progressive lockout | Non-hierarchical roles; dual-admin approval; self-grant ban |
| **Master Data & Suppliers** | Single-unit `NUMERIC(20,6)` precision policies, IANA timezones, offers, cohort scorecards | Exact `BigDecimal` scaling; attestation-gated `INSUFFICIENT_DATA` |
| **BOM & Production** | Single-level immutable BOM versions, approved firm demand, serialized order release | `CEILING` explosion rounding; overproduction rejected (`409`) |
| **Inventory & Forecasting** | Double-entry zero-sum ledger, quantity-specific holds, transfers, Two-Pool ATP | `ON_HAND >= RESERVED >= 0`; `INTERNAL_TRANSIT` never reservable |
| **Procurement & Remedies** | Immutable PO revisions, 15-bucket tranches, pre-acceptance replacements, claims, returns | Partition sum conservation; post-acceptance claims isolated |
| **Shipments & Custody** | Carrier event ingestion, monotonic sequence guards, custody receipts, QA inspection | Carrier events never create stock; physical receipt custody floor |
| **Risk, Recovery & Simulation** | `REPEATABLE READ` snapshot risk scoring, normalized ranking, what-if sandbox | Freshness vector lock check; zero live mutations in simulations |

---

## 2. Algorithmic Complexity & Formal Conservation Laws

### Two-Pool Discrete-Event Forecast Engine
- **Time Complexity:** `O((D + S) log(D + S))` for sorting `D` firm production requirements and `S` committed usable supply segments chronologically, followed by an `O(D + S)` linear sweepline scan.
- **Deterministic Tie-Breaking:** Equal-timestamp events process firm demand before supply (`materialNeedBy` → `priority` → `approvedAt` → `orderId`), insert a pre-supply synthetic cursor for proposed demand at `t`, and append a terminal horizon checkpoint so the minimum set is never empty.
- **Two-Pool Separation:**
  - `FreeNetBalance(k) = OpeningFree - OverdueUnreserved + UsableSupply(k) - FutureUnreserved(k)`
  - `ATP(t) = max(0, min { FreeNetBalance(k) | k at or after proposed cursor at t })`

### 15-Bucket PO Tranche Finite State Machine & Custody Floor

```mermaid
stateDiagram-v2
    [*] --> OPEN_UNALLOCATED: PO Approved
    OPEN_UNALLOCATED --> ALLOCATED_NOT_DISPATCHED: Shipment Allocation
    ALLOCATED_NOT_DISPATCHED --> DISPATCHED_NOT_CARRIER_CONFIRMED: Dispatch Evidence / Receipt Floor
    DISPATCHED_NOT_CARRIER_CONFIRMED --> RECEIVED_PENDING_INSPECTION: Verified Goods Receipt
    RECEIVED_PENDING_INSPECTION --> ACCEPTED_FULFILLED: QA Acceptance
    RECEIVED_PENDING_INSPECTION --> REJECTED_PENDING_REMEDY: QA Rejection
    REJECTED_PENDING_REMEDY --> REPLACEMENT_DUE: Replacement Remedy Agreed
    REPLACEMENT_DUE --> ACCEPTED_FULFILLED: Replacement Receipt Accepted
    OPEN_UNALLOCATED --> BUYER_CANCELLED: Pre-Due Buyer Cancellation
```

- **Conservation Invariant:** Every commitment tranche strictly enforces $\sum_{i=1}^{15} b_i = Q_{\text{authorized}}$.
- **Physical Custody Floor:** When a warehouse receives stock before carrier dispatch confirmation arrives, the effective dispatched projection advances via `effective_dispatched_qty = max(dispatch_evidence_qty, physically_received_qty)`, guaranteeing that delayed dispatch notices reconcile cleanly without double-counting quantity.

---

## 3. Concurrency Control & Deadlock-Free Locking

| Contention Hotspot | Concurrency Mechanism | Guarantee |
|---|---|---|
| **Priority Order Release** | Dedicated per-(warehouse, material) serialization guard row acquired in sorted order | Prevents phantom concurrent earlier approvals from being bypassed under `READ COMMITTED` |
| **Inventory Balance & Holds** | Pessimistic row locks (`SELECT ... FOR UPDATE`) in deterministic sorted UUID order | Prevents concurrent oversell reservations and duplicate holds |
| **Ledger Reversal** | Transaction-scoped PostgreSQL advisory lock (`pg_advisory_xact_lock`) + partial unique index | Enforces at-most-once movement group reversal without requiring `UPDATE` on append-only rows |
| **Snapshot Capture** | `REPEATABLE READ, READ ONLY` isolation read phase + `READ COMMITTED` write phase | Eliminates multi-query MVCC skew across forecast, supplier scorecards, and risk scoring |
| **API Retries** | Mandatory `Idempotency-Key` bound to canonical `SHA-256` request payload digest | Replays identical response cleanly; rejects payload mutation with `409 Conflict` |
