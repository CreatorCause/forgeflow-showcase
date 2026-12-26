const PRESETS = {
  f01: { opening: 100, d10u: 15, s15: 0, d20: 20, d20r: 20, atpDay: 10 },
  f02: { opening: 100, d10u: 15, s15: 20, d20: 20, d20r: 0, atpDay: 10 },
  f03: { opening: 10, d10u: 15, s15: 10, d20: 20, d20r: 0, atpDay: 10 },
  f08: { opening: 100, d10u: 15, s15: 20, d20: 20, d20r: 20, atpDay: 10 },
};

const PO_SCENARIOS = {
  open: {
    sumText: '10 / 10 Conserved',
    floorText: 'max(0 evid, 0 recv) = 0',
    otdText: 'Pending First Receipt',
    explain:
      'Initial approved PO tranche places all 10 units in OPEN_UNALLOCATED. None of the quantity can appear as physical warehouse inventory until a goods receipt posts.',
    segments: [{ label: 'OPEN_UNALLOCATED (10)', qty: 10, color: '#38bdf8' }],
  },
  floor: {
    sumText: '10 / 10 Conserved',
    floorText: 'max(0 evid, 6 recv) = 6',
    otdText: 'First Receipt Anchored (6)',
    explain:
      'Warehouse physically posts 6 units into QUARANTINED before carrier dispatch evidence arrives. Physical custody automatically sets effective_dispatched_qty = max(0, 6) = 6 and logs DISPATCH_EVIDENCE_MISSING; when late carrier evidence for 6 arrives later, effective dispatch stays 6 (no double-count).',
    segments: [
      { label: 'OPEN_UNALLOCATED (4)', qty: 4, color: '#38bdf8' },
      { label: 'RECEIVED_PENDING_QA (6)', qty: 6, color: '#fbbf24' },
    ],
  },
  remedy: {
    sumText: '10 / 10 Conserved',
    floorText: 'max(10 evid, 10 recv) = 10',
    otdText: 'Original OTD Locked (Replacements Excluded)',
    explain:
      'QA accepts 7 units into ACCEPTED_FULFILLED and rejects 3 into REJECTED_PENDING_REMEDY, transitioning to REPLACEMENT_DUE. Pre-acceptance replacements cycle within the original 10-unit partition without repairing the original OTD metric.',
    segments: [
      { label: 'ACCEPTED_FULFILLED (7)', qty: 7, color: '#34d399' },
      { label: 'REPLACEMENT_DUE (3)', qty: 3, color: '#fb7185' },
    ],
  },
  claim: {
    sumText: '10 / 10 Conserved',
    floorText: 'max(10 evid, 10 recv) = 10',
    otdText: 'Original History Preserved',
    explain:
      'A post-acceptance latent defect claim (2 units) is recorded in the separate Supplier Claim ledger and restated Quality scorecards without rolling back ACCEPTED_FULFILLED (10) on the original PO tranche.',
    segments: [
      { label: 'ACCEPTED_FULFILLED (10)', qty: 10, color: '#34d399' },
      { label: 'SEPARATE CLAIM LEDGER (2)', qty: 2, color: '#a78bfa' },
    ],
  },
};

const SVG_NS = 'http://www.w3.org/2000/svg';
const el = (id) => document.getElementById(id);

function svgNode(tag, attrs) {
  const node = document.createElementNS(SVG_NS, tag);
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
  return node;
}

function renderForecastChart(checkpoints, atp, maxCap) {
  const svg = el('sim-chart-svg');
  if (!svg) return;
  if (!checkpoints || checkpoints.length === 0) {
    svg.replaceChildren();
    return;
  }

  const W = 600;
  const H = 185;
  const padL = 36;
  const padR = 20;
  const padT = 18;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const topY = Math.max(maxCap, 10);

  const nodes = [];
  // Gridlines
  [0, 0.25, 0.5, 0.75, 1].forEach((frac) => {
    const y = padT + plotH * (1 - frac);
    nodes.push(
      svgNode('line', {
        x1: padL,
        y1: y.toFixed(1),
        x2: W - padR,
        y2: y.toFixed(1),
        stroke: '#1e293b',
        'stroke-width': 1,
      }),
    );
    const label = svgNode('text', {
      x: padL - 6,
      y: (y + 3).toFixed(1),
      'text-anchor': 'end',
      fill: '#64748b',
      'font-size': 9,
    });
    label.textContent = String(Math.round(topY * frac));
    nodes.push(label);
  });

  const xAt = (idx) => {
    if (checkpoints.length <= 1) return padL;
    return padL + (idx / (checkpoints.length - 1)) * plotW;
  };
  const yAt = (val) => padT + plotH * (1 - Math.max(0, Math.min(val, topY)) / topY);

  // ATP Horizontal Floor Line
  const atpY = yAt(atp);
  nodes.push(
    svgNode('line', {
      x1: padL,
      y1: atpY.toFixed(1),
      x2: W - padR,
      y2: atpY.toFixed(1),
      stroke: '#fbbf24',
      'stroke-width': 1.5,
      'stroke-dasharray': '5 4',
    }),
  );

  // Backlog bars
  checkpoints.forEach((c, idx) => {
    if (c.backlog > 0) {
      const cx = xAt(idx);
      const bh = (Math.min(c.backlog, topY) / topY) * plotH;
      nodes.push(
        svgNode('rect', {
          x: (cx - 8).toFixed(1),
          y: (padT + plotH - bh).toFixed(1),
          width: 16,
          height: bh.toFixed(1),
          rx: 3,
          fill: 'rgba(251, 113, 133, 0.35)',
          stroke: '#fb7185',
        }),
      );
    }
  });

  // Polyline paths for Free & Reserved Physical
  const freePts = checkpoints.map((c, idx) => `${xAt(idx).toFixed(1)},${yAt(c.freePhys).toFixed(1)}`).join(' ');
  const resPts = checkpoints.map((c, idx) => `${xAt(idx).toFixed(1)},${yAt(c.reservedPhys).toFixed(1)}`).join(' ');

  nodes.push(
    svgNode('polyline', {
      points: resPts,
      fill: 'none',
      stroke: '#38bdf8',
      'stroke-width': 2,
      'stroke-dasharray': '4 3',
    }),
  );
  nodes.push(
    svgNode('polyline', {
      points: freePts,
      fill: 'none',
      stroke: '#34d399',
      'stroke-width': 2.5,
    }),
  );

  // Checkpoint dots & X labels
  checkpoints.forEach((c, idx) => {
    const cx = xAt(idx);
    const cy = yAt(c.freePhys);
    nodes.push(
      svgNode('circle', {
        cx: cx.toFixed(1),
        cy: cy.toFixed(1),
        r: 4,
        fill: '#34d399',
        stroke: '#020617',
        'stroke-width': 1.5,
      }),
    );
    const valLbl = svgNode('text', {
      x: cx.toFixed(1),
      y: Math.max(11, cy - 7).toFixed(1),
      'text-anchor': 'middle',
      fill: '#a7f3d0',
      'font-size': 9,
    });
    valLbl.textContent = String(c.freePhys);
    nodes.push(valLbl);

    const xLbl = svgNode('text', {
      x: cx.toFixed(1),
      y: H - 8,
      'text-anchor': 'middle',
      fill: '#94a3b8',
      'font-size': 9,
    });
    xLbl.textContent = `D${c.day}`;
    nodes.push(xLbl);
  });

  svg.replaceChildren(...nodes);
}

function computeTwoPoolForecast() {
  const opening = Math.max(0, Number(el('inp-opening').value) || 0);
  const d10u = Math.max(0, Number(el('inp-d10u').value) || 0);
  const s15 = Math.max(0, Number(el('inp-s15').value) || 0);
  const d20 = Math.max(0, Number(el('inp-d20').value) || 0);
  const d20r = Math.max(0, Number(el('inp-d20r').value) || 0);
  const atpDay = Number(el('inp-atp-day').value) || 0;

  const warn = el('sim-warning');
  if (d20r > d20 || d20r > opening) {
    warn.textContent =
      d20r > d20
        ? 'Integrity Error: Hard reservation cannot exceed Day 20 firm demand.'
        : 'Integrity Error: Hard reservations cannot exceed Opening AVAILABLE on-hand.';
    warn.classList.remove('hidden');
    el('out-free').textContent = 'ERR';
    el('out-res').textContent = String(d20r);
    el('out-atp').textContent = 'null';
    el('out-backlog').textContent = '-';
    el('sim-tbody').replaceChildren();
    renderForecastChart([], 0, 100);
    return;
  }
  warn.classList.add('hidden');

  const d20u = d20 - d20r;
  let freeNet = opening - d20r;
  let reservedPhys = d20r;

  const checkpoints = [
    { day: 0, label: 'Opening State', freeNet, freePhys: Math.max(0, freeNet), reservedPhys, backlog: Math.max(0, -freeNet) },
  ];

  freeNet -= d10u;
  checkpoints.push({
    day: 10,
    label: `Unreserved Demand (-${d10u})`,
    freeNet,
    freePhys: Math.max(0, freeNet),
    reservedPhys,
    backlog: Math.max(0, -freeNet),
  });

  if (s15 > 0) {
    checkpoints.push({
      day: 15,
      label: 'Pre-Supply Tie Cursor',
      freeNet,
      freePhys: Math.max(0, freeNet),
      reservedPhys,
      backlog: Math.max(0, -freeNet),
    });
    freeNet += s15;
    checkpoints.push({
      day: 15,
      label: `Confirmed Supply (+${s15})`,
      freeNet,
      freePhys: Math.max(0, freeNet),
      reservedPhys,
      backlog: Math.max(0, -freeNet),
    });
  }

  reservedPhys -= d20r;
  freeNet -= d20u;
  checkpoints.push({
    day: 20,
    label: `Demand (-${d20r} Resv, -${d20u} Free)`,
    freeNet,
    freePhys: Math.max(0, freeNet),
    reservedPhys,
    backlog: Math.max(0, -freeNet),
  });

  checkpoints.push({
    day: 30,
    label: 'Horizon End (Terminal)',
    freeNet,
    freePhys: Math.max(0, freeNet),
    reservedPhys,
    backlog: Math.max(0, -freeNet),
  });

  const relevant = checkpoints.filter((c) => c.day >= atpDay);
  const minNet = Math.min(...relevant.map((c) => c.freeNet));
  const atp = Math.max(0, minNet);

  el('out-free').textContent = String(opening - d20r);
  el('out-res').textContent = String(d20r);
  el('out-atp').textContent = String(atp);
  el('out-backlog').textContent = String(Math.max(0, -freeNet));

  const maxCap = Math.max(
    opening + s15,
    ...checkpoints.map((c) => Math.max(c.freePhys, c.reservedPhys, c.backlog)),
    10,
  );
  renderForecastChart(checkpoints, atp, maxCap);

  const tbody = el('sim-tbody');
  tbody.replaceChildren(
    ...checkpoints.map((c) => {
      const tr = document.createElement('tr');
      [
        `Day ${c.day}`,
        c.label,
        String(c.freeNet),
        String(c.freePhys),
        String(c.reservedPhys),
        String(c.backlog),
      ].forEach((val) => {
        const td = document.createElement('td');
        td.textContent = val;
        tr.appendChild(td);
      });
      return tr;
    }),
  );
}

function renderPoScenario(key) {
  const sc = PO_SCENARIOS[key];
  if (!sc || !el('po-bar')) return;

  el('po-sum-badge').textContent = sc.sumText;
  el('po-floor-badge').textContent = sc.floorText;
  el('po-otd-badge').textContent = sc.otdText;
  el('po-explain').textContent = sc.explain;

  const totalUnits = sc.segments.reduce((acc, s) => acc + s.qty, 0) || 1;
  const bar = el('po-bar');
  const legend = el('po-legend');

  bar.replaceChildren(
    ...sc.segments.map((s) => {
      const div = document.createElement('div');
      div.className = 'po-seg';
      div.style.width = `${(s.qty / totalUnits) * 100}%`;
      div.style.background = s.color;
      div.textContent = String(s.qty);
      return div;
    }),
  );

  legend.replaceChildren(
    ...sc.segments.map((s) => {
      const item = document.createElement('span');
      item.className = 'po-legend-item';
      const sw = document.createElement('i');
      sw.className = 'dot';
      sw.style.background = s.color;
      const txt = document.createTextNode(s.label);
      item.appendChild(sw);
      item.appendChild(txt);
      return item;
    }),
  );
}

document.querySelectorAll('#atp-sim .btn-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#atp-sim .btn-chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const p = PRESETS[btn.dataset.preset];
    if (!p) return;
    el('inp-opening').value = p.opening;
    el('inp-d10u').value = p.d10u;
    el('inp-s15').value = p.s15;
    el('inp-d20').value = p.d20;
    el('inp-d20r').value = p.d20r;
    el('inp-atp-day').value = String(p.atpDay);
    computeTwoPoolForecast();
  });
});

document.querySelectorAll('#po-presets .btn-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#po-presets .btn-chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    renderPoScenario(btn.dataset.po);
  });
});

['inp-opening', 'inp-d10u', 'inp-s15', 'inp-d20', 'inp-d20r', 'inp-atp-day'].forEach((id) => {
  el(id).addEventListener('input', computeTwoPoolForecast);
  el(id).addEventListener('change', computeTwoPoolForecast);
});

const RACE_CASES = {
  phantom: {
    hazard:
      'Under PostgreSQL READ COMMITTED, SELECT ... FOR UPDATE only locks existing demand rows—a concurrent transaction can still insert and approve an earlier-due order while a later order is reserving stock.',
    primitive:
      'Per-(warehouse_id, material_id) guard rows in demand_allocation_guards acquired via PESSIMISTIC_WRITE before priority queue checks (needBy > priority > approvedAt > UUID).',
    guarantee:
      'Forces competing order releases on the same stock pool into a strict FIFO queue, eliminating priority inversions cleanly without global SERIALIZABLE retry storms.',
  },
  oversell: {
    hazard:
      'Two parallel threads releasing distinct production orders concurrently read on_hand - reserved = 50 and each attempt to commit a 35-unit reservation, over-committing physical inventory.',
    primitive:
      'Collect all affected (location, material, condition) rows, sort strictly by total order (table_rank, UUID), and acquire SELECT ... FOR UPDATE sequentially inside one ACID transaction.',
    guarantee:
      'Sorting in O(M log M) ensures a strictly acyclic Wait-For Graph (no AB-BA deadlocks) while DB CHECK constraints enforce on_hand >= reserved >= 0.',
  },
  reversal: {
    hazard:
      'Because the application runtime role has zero UPDATE privileges on Class 2 append-only ledger groups, two concurrent reversal requests cannot serialize on a mutable status column.',
    primitive:
      'Transaction-scoped PostgreSQL advisory lock (pg_advisory_xact_lock) keyed on the original movement group UUID, paired with partial unique index uq_single_movement_reversal.',
    guarantee:
      'Guarantees at-most-once exact inverse compensating group creation while preserving PostgreSQL-enforced immutability on historical movement tables.',
  },
  stale: {
    hazard:
      'A recommendation generated from a clean MVCC snapshot at t0 can become unsafe if stock is consumed or a PO tranche shrinks before a user clicks Execute at t1.',
    primitive:
      'Write-time PESSIMISTIC_WRITE locks across the entire persisted version vector (assessment, demand requirement, production order, PO, and tranche balance).',
    guarantee:
      'Compares live database versions under lock before executing any mutation, failing closed with HTTP 409 Conflict whenever upstream truth has shifted.',
  },
};

function renderRaceCase(key) {
  const c = RACE_CASES[key];
  if (!c || !el('race-hazard')) return;
  el('race-hazard').textContent = c.hazard;
  el('race-primitive').textContent = c.primitive;
  el('race-guarantee').textContent = c.guarantee;
}

document.querySelectorAll('#race-presets .btn-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#race-presets .btn-chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    renderRaceCase(btn.dataset.race);
  });
});

computeTwoPoolForecast();
renderPoScenario('open');
renderRaceCase('phantom');
