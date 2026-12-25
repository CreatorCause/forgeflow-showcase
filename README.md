# FORGEFLOW — Intelligent Manufacturing & Supply Chain Control Tower (Portfolio Showcase)

**Live Interactive Showcase & Demo Site:** https://creatorcause.github.io/forgeflow-showcase/  
**Author:** [`CreatorCause`](https://github.com/CreatorCause)

> **Source Code Notice:** This public repository hosts the **architecture overview, security design, verification report, interactive GitHub Pages demo, and UI walkthrough video** for hiring teams and technical interviewers. Full Java/Spring Boot source, React SPA code, OpenAPI contract, and PostgreSQL Flyway migrations reside in a **private repository** and can be demonstrated live during interviews.

---

## Executive Summary

**FORGEFLOW** is a deterministic, audit-grade modular-monolith Control Tower for manufacturing and supply chain operations—connecting supplier scorecards, warehouse inventories, single-level versioned BOMs, production orders, procurement commitments, carrier shipments, physical goods receipts, QA inspections, deterministic risk scoring, explainable recovery recommendations, and what-if simulation.

### Verified Engineering Metrics

| Dimension | Verified Result |
|---|---|
| **Backend Test Suite** | **57 / 57 passing** (JUnit Jupiter `6.1.3` + PostgreSQL `18.7` integration & concurrency tests) |
| **Frontend Build & Tests** | **7 / 7 Vitest + React Testing Library** specs passing; strict TypeScript `7.0.2` (`0` errors) |
| **Compiler Verification** | `javac -Xlint:all` **0 warnings, 0 errors** across 280 Java files |
| **Database Hardening** | **8 Flyway migrations (`V1`–`V8`)**, strict non-owner runtime DB role allowlist across 67 tables |
| **UI Modules** | **12 composite React views** with lazy-loaded Recharts visualizations |

---

## Core Engineering Highlights

1. **Two-Pool Chronological Forecast & ATP Engine** — Separates `Reserved` physical earmarks from `Free` stock so earlier unreserved demand cannot silently consume earmarked inventory; evaluates `ATP(t)` purely over future free-pool checkpoints with terminal protection horizons.
2. **15-Bucket PO Tranche Conservation & Physical Custody Floor** — Prevents pre-acceptance replacements from double-counting original supplier OTD/fulfillment, preserves accepted history under post-acceptance claims, and enforces `effective_dispatched_qty = max(dispatch_evidence_qty, physically_received_qty)`.
3. **Serialized Allocation Guards & Append-Only Inventory Ledger** — Serializes conflicting production releases under pessimistic locks, enforces per-material zero-sum ledger groups, and prevents concurrent double-reversals.
4. **MVCC Snapshot Risk Assessments & Freshness-Gated Recovery** — Captures inputs inside short `REPEATABLE READ, READ ONLY` transactions with canonical SHA-256 input hashing, computes pure risk/ranking scores outside DB locks, and revalidates sorted row versions (`409 STALE_RECOMMENDATION`) before executing internal commands.
5. **Defense-in-Depth Security** — First-party RS256 5-min JWT (`kid`-pinned `JwtDecoder`), HttpOnly refresh cookie rotation with family reuse revocation, SPA CSRF, `BCrypt(10)` + progressive lockout, non-hierarchical 9-role RBAC + separation of duties, and PostgreSQL Class 1–4 least-privilege grants.

---

## Technology Stack

- **Backend:** Java 21 LTS, Spring Boot `4.2.0` (Spring Framework `7.1.0`, Spring Security `7.2.0`, Hibernate `7.4.15.Final`), Flyway `12.11.0`, PostgreSQL `18.7`
- **Frontend:** React `19.3.1`, TypeScript `7.0.2`, Vite `8.4.4`, Tailwind CSS `4.3.5`, React Router `8.5.5`, Recharts `3.11.3`, Lucide React `1.93.0`, Vitest `5.1.2`

---

## Repository Contents

- [`index.html`](index.html), [`styles.css`](styles.css), [`app.js`](app.js) — Hosted GitHub Pages interactive showcase & Two-Pool ATP simulator
- [`assets/forgeflow.mp4`](assets/forgeflow.mp4) — Full application UI walkthrough recording
- [`docs/ARCHITECTURE_OVERVIEW.md`](docs/ARCHITECTURE_OVERVIEW.md) — Modular monolith design & core domain invariants
- [`docs/SECURITY_DESIGN.md`](docs/SECURITY_DESIGN.md) — Authentication, RBAC separation of duties & PostgreSQL hardening
- [`docs/VERIFICATION_REPORT.md`](docs/VERIFICATION_REPORT.md) — Automated test, compiler, DB privilege & build verification summary
