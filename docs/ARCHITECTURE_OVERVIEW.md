# FORGEFLOW — Architecture Overview

**FORGEFLOW** is a deterministic Manufacturing & Supply Chain Control Tower implemented as a modular monolith in **Java 21 + Spring Boot 4.2 + PostgreSQL 18.7 + React 19.3**.

> Complete backend source, React application, Flyway migrations, and full database schemas are kept in a separate private repository.

---

## 1. Modular Monolith Design

All domain capabilities run inside a single deployable backend process with strict package boundaries (`api` / `application` / `domain` / `infrastructure`). Cross-module communication happens exclusively through transactional application services—never via direct cross-module table writes.

| Domain Module | Core Responsibilities |
|---|---|
| **Identity & Access** | First-party RS256 JWT authentication, rotating refresh sessions, 9-role non-hierarchical RBAC |
| **Master Data & Suppliers** | Single-unit INR material policies, IANA-timezone warehouses, supplier offers & scorecards |
| **BOM & Production** | Single-level immutable BOM versions, approved firm demand, serialized allocation guards, shop-floor execution |
| **Inventory & Forecasting** | Append-only double-leg movement ledger, quantity-specific holds, transfers, two-pool chronological ATP |
| **Procurement & Shipments** | Immutable PO tranches, 15-bucket commitment partition, carrier-vs-custody reconciliation, QA inspections & claims |
| **Risk, Recovery & Simulation** | MVCC snapshot risk scoring, weighted ranking, freshness-gated internal execution, isolated what-if scenarios |

---

## 2. Core Engineering Patterns

### Two-Pool Time-Phased Forecasting & ATP
- Physical stock is separated into a **Reserved** pool (hard earmarks for released production orders) and a **Free** pool.
- `ATP(t)` evaluates the minimum future free-pool net balance from the proposed-demand cursor through a guaranteed terminal protection horizon, preventing unreserved demand from consuming earmarked inventory.

### Physical Custody Separation & PO Conservation
- Carrier delivery reports never fabricate warehouse stock; inventory begins only upon verified goods receipt into `QUARANTINED`, followed by explicit QA inspection.
- Each PO tranche preserves exact conservation across 15 mutually exclusive commitment buckets, while physical receipts raise `effective_dispatched_qty = max(dispatch_evidence_qty, physically_received_qty)` without double-counting late dispatch messages.

### Consistent MVCC Capture & Freshness Revalidation
- Forecasts, supplier scorecards, and risk assessments capture multi-query inputs inside a short `REPEATABLE READ, READ ONLY` transaction with canonical SHA-256 input hashing, perform pure computation outside database locks, and persist immutable snapshots.
- Recovery command execution locks contributing source records in sorted deterministic order and fails closed with `409 Conflict` if any upstream version changed.
