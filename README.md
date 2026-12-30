# FORGEFLOW — Intelligent Manufacturing & Supply Chain Control Tower

[![Showcase CI](https://github.com/CreatorCause/forgeflow-showcase/actions/workflows/showcase-verify.yml/badge.svg)](https://github.com/CreatorCause/forgeflow-showcase/actions/workflows/showcase-verify.yml)
[![Live Showcase](https://img.shields.io/badge/Live_Demo-GitHub_Pages-10b981?style=for-the-badge)](https://creatorcause.github.io/forgeflow-showcase/)
[![Java](https://img.shields.io/badge/Java-21_LTS-f97316?style=for-the-badge&logo=openjdk&logoColor=white)](docs/ARCHITECTURE_OVERVIEW.md)
[![Spring Boot](https://img.shields.io/badge/Spring_Boot-4.2.0-6db33f?style=for-the-badge&logo=springboot&logoColor=white)](docs/ARCHITECTURE_OVERVIEW.md)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18.7-336791?style=for-the-badge&logo=postgresql&logoColor=white)](docs/SECURITY_DESIGN.md)
[![React](https://img.shields.io/badge/React-19.3.1_|_TS_7.0-0ea5e9?style=for-the-badge&logo=react&logoColor=white)](docs/ARCHITECTURE_OVERVIEW.md)
[![Verification](https://img.shields.io/badge/Tests-57_Backend_|_7_Frontend-10b981?style=for-the-badge)](docs/VERIFICATION_REPORT.md)

**Interactive Portfolio Showcase, Two-Pool ATP Simulator & 15-Bucket Visualizer:** **https://creatorcause.github.io/forgeflow-showcase/**  
**Author:** [`CreatorCause`](https://github.com/CreatorCause)

![FORGEFLOW — Intelligent Manufacturing & Supply Chain Control Tower Overview](assets/forgeflow-cover.png)

> **Intellectual Property & Access Notice:** This public showcase repository hosts the **architecture specifications, formal domain invariants, concurrency & deadlock proofs, algorithmic complexity analysis, STRIDE security threat model, verification report, interactive GitHub Pages engineering demo, and full UI walkthrough video** for hiring managers and technical interviewers. The complete Java backend, React TypeScript SPA, and Flyway SQL migrations reside in a **private repository** and can be demonstrated live during technical interviews.

---

## Recruiter & Technical Reviewer Fast-Scan Index

> **Suggested Review Paths:** **2-Minute Scan:** Launch the [Live Hosted Showcase](https://creatorcause.github.io/forgeflow-showcase/) &rarr; inspect Two-Pool ATP (`F-01`..`F-08`), 15-Bucket PO FSM, and Concurrency Race Explorer &middot; **5-Minute Architectural Review:** Read the [ADRs (`ADR-001`..`ADR-005`)](docs/ADR_SYSTEM_DESIGN.md) &amp; [Architecture Overview](docs/ARCHITECTURE_OVERVIEW.md) &middot; **15-Minute Deep Audit:** Inspect the [STRIDE Security Design](docs/SECURITY_DESIGN.md), [Verification &amp; DR Report](docs/VERIFICATION_REPORT.md), and `2m 29s` [Walkthrough Recording](assets/forgeflow.mp4).

| Review Focus | What to Inspect | Link |
|---|---|---|
| **Interactive Demo & Video** | Live Two-Pool ATP step-chart (`F-01`–`F-08`), 15-Bucket PO visualizer, `O(M log M)` lock-order & race explorer, `2m 29s` walkthrough | [**Live Hosted Showcase**](https://creatorcause.github.io/forgeflow-showcase/) |
| **Requirements, 12 Modules & Stack** | Full Core V1 / V1.1 / V1.2 scope spec, all 12 domain modules + `shared`, 12 SPA views, 12-step E2E flow & pinned package BOM | [`docs/REQUIREMENTS_AND_STACK.md`](docs/REQUIREMENTS_AND_STACK.md) |
| **Architecture Decision Records** | Formal trade-off records `ADR-001`..`ADR-005` (Monolith vs Microservices, Two-Pool vs Aggregate, Guards vs Serializable, SQL Roles) | [`docs/ADR_SYSTEM_DESIGN.md`](docs/ADR_SYSTEM_DESIGN.md) |
| **Systems Architecture & Deadlock Proof** | `4`-layer modular monolith, strict total-order `PESSIMISTIC_WRITE` (`≺`), concurrency race catalog, exact `BigDecimal` & timezone rules | [`docs/ARCHITECTURE_OVERVIEW.md`](docs/ARCHITECTURE_OVERVIEW.md) |
| **Security & STRIDE Threat Model** | `RS256` JWT + refresh-token family revocation, `BroadcastChannel` tab sync, `9`-role non-hierarchical RBAC + SoD, `4`-class SQL allowlists | [`docs/SECURITY_DESIGN.md`](docs/SECURITY_DESIGN.md) |
| **Testing & Verification Evidence** | `57/57` JUnit 6 + PostgreSQL 18.7 integration/concurrency suite, `7/7` Vitest specs, `0` `javac -Xlint:all` warnings, `pg_dump`/`pg_restore` DR | [`docs/VERIFICATION_REPORT.md`](docs/VERIFICATION_REPORT.md) |
| **End-to-End Video Recording** | Direct repository playback across all 12 composite operational views | [`assets/forgeflow.mp4`](assets/forgeflow.mp4) |

---

## Engineering Problem Statement

Conventional enterprise CRUD prototypes break down under real manufacturing concurrency, partial custody events, and hard material reservations:

1. **Silent Earmark Theft in Forecasts:** Naive net-balance math (`Net(t) - later_demand`) collapses reserved and free stock into one aggregate curve, allowing an unreserved requirement to silently consume inventory already earmarked for a critical later production order.
2. **Phantom Priority Bypass under `READ COMMITTED`:** Row-level locks (`SELECT ... FOR UPDATE`) on existing rows cannot stop a concurrent transaction from committing a newly approved earlier-priority demand row in parallel.
3. **Torn Multi-Query Risk & Score Snapshots:** Aggregating cohort deliveries, QA inspections, and open demand across separate `READ COMMITTED` queries produces inconsistent inputs under concurrent writes and irreproducible decisions.
4. **Custody vs. Carrier Ambiguity & Double-Counting:** Treating carrier webhook reports as stock movements, or rewriting PO quantities on pre-acceptance rejections, breaks quantity conservation and hides vendor delays.
5. **Database Role & Token Escalation:** Letting application code connect as the PostgreSQL schema owner allows arbitrary DDL/truncation upon SQL or application bugs, while persistent `localStorage` tokens expose sessions to XSS.

**FORGEFLOW** resolves all five failure classes mathematically and architecturally inside a self-contained, local-first modular monolith engineered to run comfortably on an 8 GB RAM workstation.

---

## Key Engineering Contributions & Complexity Bounds

| Engineering Domain | Computer Science & Systems Mechanism | Asymptotic Bound / Invariant |
|---|---|---|
| **Two-Pool Discrete-Event ATP Engine** | Chronological sweepline separating `Reserved` physical stock from `FreeNetBalance` with an opening overdue partition, same-timestamp demand-before-supply cursor (`needBy > priority > approvedAt > UUID`), and terminal horizon checkpoint | `O((D + S) log(D + S))` time, `O(D + S)` space; `INCOMPLETE_HORIZON` yields `ATP = null` (never guesses over an empty set) |
| **Two-Phase MVCC Snapshot Capture** | Multi-query state capture in a short `REPEATABLE READ, READ ONLY` transaction; pure Java computation outside locks; write-time `PESSIMISTIC_WRITE` version-vector revalidation (`409 Conflict` if stale) | Zero torn multi-query snapshots; zero long-held DB locks during ranking or scorecard evaluation |
| **Deadlock-Free Total-Order Locking** | Strict total-order (`table_rank`, `UUID`) acquisition for `SELECT ... FOR UPDATE`, per-(warehouse, material) `demand_allocation_guards` phantom lock, and `pg_advisory_xact_lock` + partial unique index on reversals | Acyclic Wait-For Graph (`O(M log M)` key sort for `M` lines); at-most-once append-only movement reversal |
| **Finite-State Custody Automata** | Bijective **15-bucket PO tranche partition** (`∑ b_i = Q_auth`), **10-bucket post-acceptance claim ledger**, monotonic custody floor (`max(dispatch_evidence_qty, physically_received_qty)`), zero-sum ledger (`∑ signed_qty = 0`) | Strictly conserved mass/quantity balance across partial dispatches, early receipts, rejections, replacements, and holds |
| **Cryptographic Auth & SQL Least Privilege** | `5`-min in-memory `RS256` JWT (`kid`-pinned + startup signature challenge) + rotating `HttpOnly` refresh families + `BroadcastChannel` sync + `4`-class SQL allowlists under a non-owner runtime role | `O(1)` indexed token-family compromise revocation; `22` append-only relations enforce SQL `UPDATE`/`DELETE`/`TRUNCATE` denial |

---

## System Architecture

```mermaid
flowchart TB
    subgraph Client["Client Tier (React 19.3 + TypeScript 7.0 SPA)"]
        UI["12 Composite Operational Views (Lazy Recharts Analytics)"]
        MEM["In-Memory RS256 Access JWT & Stable Idempotency Cache"]
        BC["BroadcastChannel Single-Flight Multi-Tab Session Sync"]
    end

    subgraph Edge["Security & API Boundary (Spring Security 7.2)"]
        CORS["Explicit-Origin CORS & Security Headers"]
        CSRF["SPA Double-Submit CSRF Filter"]
        JWT["RS256 kid-Pinned Bearer Decoder"]
        RBAC["Non-Hierarchical 9-Role PreAuthorize + Separation of Duties"]
    end

    subgraph App["Modular Monolith Core (Java 21 LTS + Spring Boot 4.2.0)"]
        ID["Identity & Access"]
        MD["Master Data & Suppliers"]
        BOM["BOM & Production Demand"]
        INV["Inventory Ledger, Holds & Two-Pool ATP"]
        PROC["Procurement, Remedies & Claims"]
        SHIP["Shipments & Physical Custody"]
        RISK["MVCC Risk, Normalized Ranker & What-If Sandbox"]
    end

    subgraph DB["PostgreSQL 18.7 (Dual-Role Least Privilege)"]
        OWN["Schema Owner Role (Flyway V1–V8 DDL Only)"]
        RUN["Non-Owner Runtime Role (4-Class Allowlists)"]
        LEDGER["22 Append-Only Ledger & Evidence Relations"]
        MUT["Workflow Aggregates & Allocation Serialization Guards"]
    end

    Client -->|"HTTPS + Bearer JWT / HttpOnly Refresh Cookie"| Edge
    Edge --> App
    App -->|"TransactionTemplate + Total-Order FOR UPDATE"| RUN
    RUN -->|"SELECT, INSERT Only"| LEDGER
    RUN -->|"SELECT, INSERT, UPDATE"| MUT
    OWN -.->|"Versioned Migrations Only"| DB
```

---

## Architectural Trade-Offs & Design Decisions

| Decision Axis | Chosen Approach in FORGEFLOW | Rejected Alternative | Systems Rationale |
|---|---|---|---|
| **Service Topology** | **Modular Monolith** with strict `api` → `application` → `domain` ← `infrastructure` boundaries | Distributed Microservices + Kafka | Eliminates distributed 2PC/Saga complexity across ACID inventory/PO invariants while preserving deterministic single-transaction boundaries and low memory footprint (`<= 1 GB` JVM heap). |
| **Forecasting Semantics** | **Two-Pool Discrete-Event Sweepline** (`FreeNetBalance` vs `Reserved`) | Single aggregate `Net(t) - later_demand` | Prevents unreserved demand from consuming hard-earmarked physical stock and credits confirmed supply arriving before later unreserved requirements. |
| **Snapshot Consistency** | **Two-Phase MVCC (`REPEATABLE READ, READ ONLY`) + Write-Time Version Vector Lock** | Global `SERIALIZABLE` retries or long pessimistic read locks | Guarantees snapshot consistency across multi-table risk/scorecard queries without serialization aborts on high-write transactional tables, while blocking stale action execution via `409 Conflict`. |
| **Phantom Allocation Guard** | **Per-(Warehouse, Material) Serialization Guard Row + Sorted `PESSIMISTIC_WRITE`** | Optimistic version checks alone | `SELECT ... FOR UPDATE` on existing rows cannot lock non-existent phantom rows; acquiring the deterministic guard row forces competing order approvals/releases into a FIFO total order. |
| **Browser Auth Storage** | **In-Memory `RS256` JWT + `HttpOnly` Rotating Refresh Family + `BroadcastChannel`** | Storing JWTs in `localStorage` / `sessionStorage` | Neutralizes XSS token exfiltration while preventing multi-tab refresh race false positives through `BroadcastChannel` single-flight coordination. |

> Full context, considered alternatives, and formal consequences are documented in [`docs/ADR_SYSTEM_DESIGN.md`](docs/ADR_SYSTEM_DESIGN.md) (`ADR-001`–`ADR-005`).

### Capacity & Resource Envelope (8 GB Target Host)
- **JVM & Connection Budget:** Verified end-to-end execution within `-Xms256m -Xmx1024m` heap bounds, HikariCP pool capped at `<= 5`, `67` Flyway-managed PostgreSQL `18.7` relations (`V1`–`V8`), serial `-T1` Maven runs, and lazy route-split `Recharts` bundles.

---

## Functional Scope, 12 Vertical Modules & Software Bill of Materials

- **Release Scope (`Core V1`, `V1.1`, `V1.2`):** Core V1 delivers Identity & 9-Role SoD RBAC, Master Data/Suppliers, Immutable BOMs, Firm Demand & Release Reservations, Two-Pool ATP Sweepline, PO Revisions/15-Bucket Tranches, Shipments/Custody Floor/QA, MVCC Scorecards, Risk/Normalized Ranking/Execution, and JSONB Audit. V1.1 adds Production Execution/Variance Closure, Pre/Post-Acceptance Remedies & 10-Bucket Claims, Quantity-Specific Inventory Holds, Internal Transfers, Exceptions, Notifications, Analytics & Admin Viewer. V1.2 adds Snapshot-Isolated What-If Simulations. (Zero fake external ERP/MES/carrier integrations.)
- **12 Domain Modules + Shared Kernel:** `identity`, `masterdata`, `supplier`, `bom`, `production`, `inventory`, `procurement`, `shipment`, `risk`, `simulation`, `operations`, `audit`, `shared` — mapped across **12 Composite SPA Views** (*Login, Dashboard, Master Data, BOM & Production, Inventory & Two-Pool Forecast, Procurement & Claims, Logistics & Custody, Production Execution, Risk & Recovery, Exceptions & Notifications, Analytics, Admin & Audit*).

| Layer | Exact Software, Frameworks & Pinned Packages |
|---|---|
| **Runtime & Build** | Eclipse Temurin **JDK `21.0.13.1`** LTS, **Apache Maven Wrapper `3.10.3`** (`-T1`), **PostgreSQL `18.7`**, **Node.js `26.15.0`** LTS (`npm 11.21.3`), Git, GitHub Actions CI |
| **Backend (`Spring Boot 4.2.0` BOM)** | Spring Framework `7.1.0`, Spring Security `7.2.0`, Hibernate `7.4.15.Final`, Flyway `12.11.0`, HikariCP; Starters: `webmvc`, `data-jpa`, `security`, `security-oauth2-resource-server` (`RS256` validation), `validation`, `actuator`, `flyway`, `flyway-database-postgresql`, `postgresql`; Tests: JUnit Jupiter `6.1.3`, Mockito `5.24.0`, AssertJ |
| **Frontend (Exact `package.json` Pins)** | `react@19.3.1`, `react-dom@19.3.1`, `react-router@8.5.5`, `typescript@7.0.2`, `vite@8.4.4`, `@vitejs/plugin-react@6.3.1`, `tailwindcss@4.3.5`, `@tailwindcss/vite@4.3.5`, `recharts@3.11.3`, `lucide-react@1.93.0`, native `fetch` + `BroadcastChannel`, `vitest@5.1.2`, `@testing-library/react@16.3.3`, `jsdom@31.3.0` |

> Full functional specification, release boundaries, 12-step end-to-end flow, and module matrix: [`docs/REQUIREMENTS_AND_STACK.md`](docs/REQUIREMENTS_AND_STACK.md).

---

## Two-Pool Discrete-Event ATP & Snapshot Pipeline

```mermaid
flowchart LR
    OPEN["Opening Available Stock"] --> SPLIT{"Partition by Hard Earmarks"}
    SPLIT -->|"Active Reservations"| RESV["Reserved Physical Pool"]
    SPLIT -->|"Available - Reserved"| FREE["Free Physical Pool"]
    DEM["Firm Production Demand"] -->|"Earmarked Portion"| RESV
    DEM -->|"Unreserved Remainder"| FREE
    SUP["Supplier-Confirmed Supply"] -->|"Clears Oldest Unreserved Backlog First"| FREE
    FREE -->|"min FreeNetBalance at or after t"| ATP["ATP(t) Safe Promise"]
    RESV -->|"No Auto Re-Pegging in V1"| INVAR["Reserved Integrity Verified"]
```

```mermaid
sequenceDiagram
    autonumber
    actor Planner as Production / Supply Planner
    participant API as Risk & Recovery Engine
    participant RO as "PostgreSQL (REPEATABLE READ, READ ONLY)"
    participant Engine as Pure Deterministic Ranker
    participant RW as "PostgreSQL (READ COMMITTED + FOR UPDATE)"

    Planner->>API: Trigger Risk Assessment / Recommendation Generation
    API->>RO: Capture multi-query state from single MVCC snapshot
    RO-->>API: Canonical input payload + sorted entity version vector
    API->>Engine: Evaluate feasibility gates & 0–100 ranking (zero DB locks held)
    Engine-->>API: Ranked candidates + cost_normalization_scale vs hard budget gate
    API->>RW: Persist immutable snapshot + SHA-256 canonical digest
    Note over Planner,RW: Later Execution Stage
    Planner->>API: Execute Accepted Action (+ Mandatory Idempotency-Key)
    API->>RW: Acquire PESSIMISTIC_WRITE locks in total order (table, UUID)
    alt Any source entity version differs
        RW-->>Planner: 409 Conflict (Stale Recommendation Vector)
    else All versions match & RBAC authority verified
        RW-->>Planner: Execute internal command + append audit log
    end
```

---

## Procurement Custody Automata & Post-Acceptance Isolation

```mermaid
stateDiagram-v2
    [*] --> OPEN_UNALLOCATED: PO Tranche Approved
    OPEN_UNALLOCATED --> ALLOCATED_NOT_DISPATCHED: Shipment Allocation
    ALLOCATED_NOT_DISPATCHED --> DISPATCHED_NOT_CARRIER_CONFIRMED: Dispatch Evidence / Physical Receipt Floor
    DISPATCHED_NOT_CARRIER_CONFIRMED --> RECEIVED_PENDING_INSPECTION: Verified Goods Receipt (Quarantined)
    RECEIVED_PENDING_INSPECTION --> ACCEPTED_FULFILLED: QA Acceptance (Available)
    RECEIVED_PENDING_INSPECTION --> REJECTED_PENDING_REMEDY: QA Rejection (Within Q_auth)
    REJECTED_PENDING_REMEDY --> REPLACEMENT_DUE: Pre-Acceptance Replacement Agreed
    REPLACEMENT_DUE --> ACCEPTED_FULFILLED: Replacement Accepted
    OPEN_UNALLOCATED --> BUYER_CANCELLED: Pre-Due Buyer Cancellation

    note right of ACCEPTED_FULFILLED
      Post-acceptance latent defects never mutate
      ACCEPTED_FULFILLED; they enter a separate
      10-bucket Supplier Claim Ledger & Return Hold.
    end note
```

---

## Verification & Quality Highlights

| Metric | Result | Reference |
|---|---|---|
| **Backend Integration, Concurrency & Unit Suite** | **57 / 57 Passing** (`0` failures, `0` errors, `0` skipped) against live PostgreSQL `18.7` | [`docs/VERIFICATION_REPORT.md`](docs/VERIFICATION_REPORT.md) |
| **Frontend SPA Build & Workflow Tests** | **7 / 7 Passing** (Vitest + React Testing Library); strict TypeScript (`0` errors) | [`docs/VERIFICATION_REPORT.md`](docs/VERIFICATION_REPORT.md) |
| **Compiler Strictness** | `javac -Xlint:all` across `280` Java files (`262` main + `18` test): **0 Warnings, 0 Errors** | [`docs/VERIFICATION_REPORT.md`](docs/VERIFICATION_REPORT.md) |
| **Database Privilege Verification** | Verified `UPDATE` / `DELETE` / `TRUNCATE` denial across all `22` Class 2 append-only relations; `0` `TRUNCATE` grants | [`docs/SECURITY_DESIGN.md`](docs/SECURITY_DESIGN.md) |
| **Disaster Recovery & Packaging Hygiene** | Verified `pg_dump -Fc` -> `pg_restore` schema/balance parity; `0` secrets or local configs in packaged JAR | [`docs/VERIFICATION_REPORT.md`](docs/VERIFICATION_REPORT.md) |

---

## Walkthrough & Live Interactive Demo

- **Hosted Interactive Site (Two-Pool ATP Simulator, 15-Bucket Visualizer, Total-Order Concurrency Explorer & Architecture Diagrams):** https://creatorcause.github.io/forgeflow-showcase/
- **UI Walkthrough Video:** [`assets/forgeflow.mp4`](assets/forgeflow.mp4) (2m 29s end-to-end recording across Master Data, Two-Pool Forecast, Procurement Tranches, Logistics Custody Timeline, Risk & Recovery, and Analytics).
