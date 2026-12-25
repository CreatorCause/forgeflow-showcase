# FORGEFLOW — Intelligent Manufacturing & Supply Chain Control Tower

[![Live Showcase](https://img.shields.io/badge/Live_Demo-GitHub_Pages-10b981?style=for-the-badge)](https://creatorcause.github.io/forgeflow-showcase/)
[![Java](https://img.shields.io/badge/Java-21_LTS-f97316?style=for-the-badge&logo=openjdk&logoColor=white)](docs/ARCHITECTURE_OVERVIEW.md)
[![Spring Boot](https://img.shields.io/badge/Spring_Boot-4.2.0-6db33f?style=for-the-badge&logo=springboot&logoColor=white)](docs/ARCHITECTURE_OVERVIEW.md)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18.7-336791?style=for-the-badge&logo=postgresql&logoColor=white)](docs/SECURITY_DESIGN.md)
[![React](https://img.shields.io/badge/React-19.3.1_|_TS_7.0-0ea5e9?style=for-the-badge&logo=react&logoColor=white)](docs/ARCHITECTURE_OVERVIEW.md)
[![Verification](https://img.shields.io/badge/Tests-57_Backend_|_7_Frontend-10b981?style=for-the-badge)](docs/VERIFICATION_REPORT.md)

**Interactive Portfolio Showcase & Live Two-Pool ATP Simulator:** **https://creatorcause.github.io/forgeflow-showcase/**  
**Author:** [`CreatorCause`](https://github.com/CreatorCause)

> **Intellectual Property & Access Notice:** This public showcase repository hosts the **architecture specifications, formal domain invariants, algorithmic complexity notes, security design, interactive GitHub Pages engineering demo, and full UI walkthrough video** for hiring managers and engineering interviewers. The complete Java backend, React TypeScript SPA, and Flyway SQL migrations reside in a **private repository** and can be demonstrated live during technical interviews.

---

## Executive Overview

**FORGEFLOW** is a deterministic, audit-grade **Modular Monolith Control Tower** built for manufacturing and supply chain execution. Rather than treating inventory, procurement, logistics, and production as disconnected CRUD tables, FORGEFLOW enforces **strict mathematical conservation laws**, **MVCC snapshot reproducibility**, **deadlock-free pessimistic locking**, and **defense-in-depth PostgreSQL privilege isolation**.

### Key Engineering Contributions

| Engineering Area | Computer Science & Systems Concept Applied | Verified Guarantee |
|---|---|---|
| **Discrete-Event Forecast & ATP** | Chronological Two-Pool Sweepline Engine in `O((D + S) log(D + S))` with Demand-Before-Supply Tie Cursor | Hard reservations cannot be consumed by unreserved demand; terminal horizon prevents empty-set `ATP` bugs |
| **Snapshot & Risk Pipeline** | Two-Phase MVCC Capture (`REPEATABLE READ, READ ONLY`) + Pure Compute + `409 Conflict` Freshness Vector Check | Zero torn multi-query snapshots; deterministic canonical `SHA-256` replay |
| **Concurrency & Idempotency** | Deterministic Sorted Lock Acquisition + Per-Key Allocation Serialization + Advisory Transaction Locks | Zero oversell races; single movement reversal enforced atomically; safe retries via `SHA-256` payload digest |
| **Custody & Procurement Automata** | 15-State Mutually Exclusive Conservation Partition (`sum = Q_auth`) + Monotonic Custody Floor | Carrier events never create stock; late dispatch events never double-count verified physical receipts |
| **Cryptographic & DB Security** | Stateless `5`-min RS256 JWT (`kid`-pinned) + Rotating Refresh Token Families + 4-Class SQL Role Allowlists | `O(1)` token-family compromise revocation; PostgreSQL denies `UPDATE`/`DELETE`/`TRUNCATE` on immutable ledgers |

---

## System Architecture

```mermaid
flowchart TB
    subgraph Client["Client Tier (React 19.3 + TypeScript 7.0 SPA)"]
        UI["12 Composite Operational Views"]
        MEM["In-Memory Access JWT & Idempotency Slot Cache"]
        BC["BroadcastChannel Multi-Tab Session Sync"]
    end

    subgraph Edge["Security & API Boundary (Spring Security 7.2)"]
        CORS["Explicit-Origin CORS & Headers"]
        CSRF["SPA Double-Submit CSRF Filter"]
        JWT["RS256 kid-Pinned Bearer Decoder"]
        RBAC["Non-Hierarchical 9-Role PreAuthorize + SoD"]
    end

    subgraph App["Modular Monolith Core (Java 21 + Spring Boot 4.2)"]
        ID["Identity & Access"]
        MD["Master Data & Suppliers"]
        BOM["BOM & Production"]
        INV["Inventory Ledger & Two-Pool ATP"]
        PROC["Procurement & Remedies"]
        SHIP["Shipments & Custody"]
        RISK["MVCC Risk, Ranking & Simulation"]
    end

    subgraph DB["PostgreSQL 18.7 (Dual-Role Least Privilege)"]
        OWN["Schema Owner Role (Flyway DDL Only)"]
        RUN["Non-Owner Runtime Role (4-Class Allowlists)"]
        LEDGER["22 Append-Only Ledger & Evidence Relations"]
        MUT["Workflow Aggregates & Allocation Guards"]
    end

    Client -->|"HTTPS + Bearer JWT / HttpOnly Cookie"| Edge
    Edge --> App
    App -->|"TransactionTemplate + Pessimistic Locks"| RUN
    RUN -->|"SELECT, INSERT Only"| LEDGER
    RUN -->|"SELECT, INSERT, UPDATE"| MUT
    OWN -.->|"Schema Migrations Only"| DB
```

---

## Two-Pool Discrete-Event ATP & Snapshot Pipeline

Standard naive net-balance forecasts (`Net(t) - later_demand`) fail under hard earmarks and ties. FORGEFLOW splits physical stock and firm demand into non-overlapping **Reserved** and **Free** pools:

```mermaid
flowchart LR
    OPEN["Opening Available Stock"] --> SPLIT{"Partition by Hard Earmarks"}
    SPLIT -->|"Active Reservations"| RESV["Reserved Physical Pool"]
    SPLIT -->|"Available - Reserved"| FREE["Free Physical Pool"]
    DEM["Firm Production Demand"] -->|"Earmarked Portion"| RESV
    DEM -->|"Unreserved Remainder"| FREE
    SUP["Supplier-Confirmed Supply"] -->|"Clears Oldest Unreserved Backlog First"| FREE
    FREE -->|"min FreeNetBalance at or after t"| ATP["ATP(t) Safe Promise"]
    RESV -->|"No Auto Re-Pegging"| INVAR["Reserved Integrity Verified"]
```

```mermaid
sequenceDiagram
    autonumber
    actor Planner as Production / Supply Planner
    participant API as Risk & Recovery API
    participant RO as "PostgreSQL (REPEATABLE READ, READ ONLY)"
    participant Engine as Pure Deterministic Ranker
    participant RW as "PostgreSQL (READ COMMITTED + FOR UPDATE)"

    Planner->>API: Trigger Risk Assessment / Recommendation Generation
    API->>RO: Capture multi-query state from single MVCC snapshot
    RO-->>API: Canonical input payload + sorted entity version vector
    API->>Engine: Compute risk factors & 0-100 ranking (zero DB locks held)
    Engine-->>API: Ranked candidates + feasibility gates + explanation
    API->>RW: Persist immutable snapshot + SHA-256 canonical digest
    Note over Planner,RW: Later Execution Stage
    Planner->>API: Execute Accepted Action (+ Mandatory Idempotency-Key)
    API->>RW: Lock source records in deterministic sorted UUID order
    alt Any source entity version differs
        RW-->>Planner: 409 Conflict (Stale Recommendation Vector)
    else All versions match & authority verified
        RW-->>Planner: Commit internal command + audit log entry
    end
```

---

## Verification & Quality Highlights

| Metric | Result | Reference |
|---|---|---|
| **Backend Integration, Concurrency & Unit Suite** | **57 / 57 Passing** (`0` failures, `0` errors, `0` skipped) | [Verification Report](docs/VERIFICATION_REPORT.md) |
| **Frontend SPA Build & Workflow Tests** | **7 / 7 Passing** (Vitest + React Testing Library); strict TS (`0` errors) | [Verification Report](docs/VERIFICATION_REPORT.md) |
| **Compiler Strictness** | `javac -Xlint:all` across 280 files: **0 Warnings, 0 Errors** | [Verification Report](docs/VERIFICATION_REPORT.md) |
| **Database Privilege Verification** | Verified `UPDATE` / `DELETE` / `TRUNCATE` denial across 22 append-only relations | [Security Design](docs/SECURITY_DESIGN.md) |
| **Architecture & Domain Deep Dives** | Modular monolith, invariants, transaction patterns | [Architecture Overview](docs/ARCHITECTURE_OVERVIEW.md) |

---

## Walkthrough & Live Interactive Demo

- **Hosted Interactive Site (Two-Pool ATP Simulator + 15-Bucket Visualizer + Architecture Diagrams):** https://creatorcause.github.io/forgeflow-showcase/
- **UI Walkthrough Video:** [`assets/forgeflow.mp4`](assets/forgeflow.mp4) (2m 29s end-to-end showcase recording across Master Data, Two-Pool Forecast, Procurement Tranches, Logistics Custody Timeline, Risk & Recovery, and Analytics).
