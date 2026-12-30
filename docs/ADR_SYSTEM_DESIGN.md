# FORGEFLOW — Architecture Decision Records (`ADR-001` to `ADR-005`)

These Architecture Decision Records capture the highest-leverage distributed-data, domain-modeling, concurrency, and security trade-offs made while engineering **FORGEFLOW**.

---

## ADR-001: 4-Layer Modular Monolith vs. Distributed Microservices

- **Status:** Accepted (Implemented in Java 21 LTS + Spring Boot 4.2.0)
- **Context:** Manufacturing execution couples production order release, inventory reservation, PO tranche accounting, custody receipts, and audit logging across tight invariants (zero oversell, zero-sum movement lines, partition conservation) on a memory-constrained local target (`<= 1024 MB` JVM heap).
- **Decision:** Structure the backend as a **Modular Monolith** with strict package boundaries (`api` -> `application` -> `domain` <- `infrastructure`) inside one ACID PostgreSQL 18.7 database. Cross-module coordination invokes application services within a shared `PlatformTransactionManager` boundary—never ad-hoc cross-module repository queries.
- **Rejected Alternative:** Microservices + Kafka + Saga orchestrators.
- **Consequences:** Eliminates eventual-consistency windows, distributed 2PC coordination, and serialization drift on inventory conservation while staying extractable per bounded context if independent scaling is ever required.

---

## ADR-002: Chronological Two-Pool Sweepline (`FreeNet` vs `Reserved`) vs. Aggregate Netting

- **Status:** Accepted (Verified via exact acceptance cases `F-01`..`F-11`)
- **Context:** Naive aggregate netting (`ATP(t) = max(0, Net(t) - later_demand)`) either under-promises when future confirmed supply arrives before later demand, or silently allows an early unreserved order to consume stock earmarked by hard reservations for a later priority build.
- **Decision:** Model supply planning via an exact `O((D + S) log(D + S))` two-pool discrete-event sweepline separating `ReservedPhysical` from `FreeNetBalance`. Same-timestamp ties evaluate firm demand before supply; a synthetic pre-supply cursor prices new `ATP(t)` purely against future free-pool checkpoints through a terminal horizon marker (`INCOMPLETE_HORIZON` -> `null`).
- **Rejected Alternative:** Single-pool `max(0, TotalNetBalance)` curves or heuristic percentage buffers.
- **Consequences:** Guarantees hard earmarks are never violated without manual intervention, preserves exact historical shortage attribution even after later supply clears backlog, and maintains an independent total-net reconciliation identity (`ProjectedPhysical - UnreservedBacklog == TotalNetBalance`).

---

## ADR-003: Deterministic Allocation Guards & Total-Order `PESSIMISTIC_WRITE` vs. `SERIALIZABLE`

- **Status:** Accepted (Verified under multi-threaded PostgreSQL 18.7 contention suites)
- **Context:** Under PostgreSQL `READ COMMITTED`, `SELECT ... FOR UPDATE` locks existing rows only; a concurrent transaction can insert and approve an earlier-due firm order in parallel, bypassing deterministic demand priority. Conversely, holding global `SERIALIZABLE` transactions or broad table locks invites livelock retry storms under contention.
- **Decision:**
  1. Introduce dedicated per-`(warehouse_id, material_id)` rows in `demand_allocation_guards` locked before demand-priority queueing and release reservations.
  2. Enforce a strict total lock order (`table_rank`, `UUID`) in `O(M log M)` before acquiring `PESSIMISTIC_WRITE` across multi-row mutations, yielding a mathematically acyclic Wait-For Graph.
  3. Capture multi-query inputs for risk/scorecards in a short `REPEATABLE READ, READ ONLY` snapshot, compute in Java outside DB locks, and gate action execution with a sorted `FOR UPDATE` version-vector check (`409 Conflict` if stale).
- **Rejected Alternative:** Global `SERIALIZABLE` isolation retries or optimistic locking on high-contention balance tables.
- **Consequences:** Zero `AB-BA` deadlocks, zero phantom priority bypasses, zero torn multi-query snapshots, and zero long-held database locks during CPU-bound ranking.

---

## ADR-004: 15-Bucket PO Conservation & Monotonic Custody Floor vs. Single Mutable PO Quantity

- **Status:** Accepted (Verified across procurement, dispatch, receipt, inspection, and claim suites)
- **Context:** Treating carrier dispatch reports as stock receipts or overwriting original PO delivery quantities on rejections destroys supplier accountability and allows late dispatch webhooks to double-count already physically received goods.
- **Decision:**
  1. Partition every authorized PO tranche across **15 mutually exclusive buckets** (`∑ b_i = Q_auth`), routing pre-acceptance defects through remedy buckets inside the same `Q_auth`.
  2. Separate carrier evidence (`dispatch_evidence_qty`) from warehouse custody (`physically_received_qty`) via `effective_dispatched_qty = max(dispatch_evidence_qty, physically_received_qty)`.
  3. Isolate post-acceptance latent defects in a separate **10-bucket Claim Ledger** + quantity-specific **Inventory Holds**.
- **Rejected Alternative:** Mutable `open_qty` columns or adding new PO lines for replacement deliveries.
- **Consequences:** Guarantees strict quantity conservation, accurate vendor OTD scoring anchored on first physical receipt, and clean reconciliation regardless of out-of-order carrier webhooks.

---

## ADR-005: Dual-Role PostgreSQL 4-Class Allowlists & In-Memory `RS256` JWT vs. Shared Owner Roles

- **Status:** Accepted (Verified across 67 relations and role-by-endpoint `401`/`403` matrices)
- **Context:** Running Spring Boot as the PostgreSQL schema owner allows any application bug or unexpected SQL write to `UPDATE`, `DELETE`, or `TRUNCATE` immutable audit trails and inventory ledger history. Meanwhile, persisting access JWTs in `localStorage` exposes credentials to XSS.
- **Decision:**
  1. Separate a Flyway DDL **schema-owner role** from an unprivileged **non-owner runtime role** validated at startup (`MigratorRoleSeparationValidator`), partitioned into 4 SQL privilege classes (`22` append-only Class 2 relations permit only `SELECT, INSERT`; `0` tables grant `TRUNCATE`).
  2. Store short-lived `5`-min `RS256` (`kid`-pinned) JWTs strictly in JS module memory, paired with rotating `HttpOnly` refresh token families and `BroadcastChannel` multi-tab single-flight synchronization.
- **Rejected Alternative:** Single DB role running Flyway + runtime queries, hierarchical RBAC (`ADMIN` superseding operational approvals), or `localStorage` tokens.
- **Consequences:** SQL-enforced ledger immutability proven against live `UPDATE`/`DELETE`/`TRUNCATE` attempts, Separation of Duties across self-approvals, and `O(1)` indexed token-family compromise containment.
