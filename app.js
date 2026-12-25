const PRESETS = {
  f01: { opening: 100, d10u: 15, s15: 0, d20: 20, d20r: 20, atpDay: 10 },
  f02: { opening: 100, d10u: 15, s15: 20, d20: 20, d20r: 0, atpDay: 10 },
  f03: { opening: 10, d10u: 15, s15: 10, d20: 20, d20r: 0, atpDay: 10 },
  f08: { opening: 100, d10u: 15, s15: 20, d20: 20, d20r: 20, atpDay: 10 },
};

const el = (id) => document.getElementById(id);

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
    return;
  }
  warn.classList.add('hidden');

  const d20u = d20 - d20r;
  let freeNet = opening - d20r;
  let reservedPhys = d20r;

  const checkpoints = [
    { day: 0, label: 'Opening State', freeNet, freePhys: Math.max(0, freeNet), reservedPhys, backlog: Math.max(0, -freeNet) },
  ];

  // Day 10 unreserved demand
  freeNet -= d10u;
  checkpoints.push({
    day: 10,
    label: `Unreserved Demand (-${d10u})`,
    freeNet,
    freePhys: Math.max(0, freeNet),
    reservedPhys,
    backlog: Math.max(0, -freeNet),
  });

  // Day 15 confirmed usable supply (clears backlog first; never auto-releases reserved pool)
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

  // Day 20 demand: reserved portion draws reserved pool, unreserved draws free pool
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

  // Terminal horizon checkpoint (Day 30)
  checkpoints.push({
    day: 30,
    label: 'Horizon End (Terminal)',
    freeNet,
    freePhys: Math.max(0, freeNet),
    reservedPhys,
    backlog: Math.max(0, -freeNet),
  });

  // ATP(t): min FreeNet across checkpoints at or after target day (demand-before-supply tie rule)
  const relevant = checkpoints.filter((c) => c.day >= atpDay);
  const minNet = Math.min(...relevant.map((c) => c.freeNet));
  const atp = Math.max(0, minNet);

  el('out-free').textContent = String(opening - d20r);
  el('out-res').textContent = String(d20r);
  el('out-atp').textContent = String(atp);
  el('out-backlog').textContent = String(Math.max(0, -freeNet));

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

document.querySelectorAll('.btn-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.btn-chip').forEach((b) => b.classList.remove('active'));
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

['inp-opening', 'inp-d10u', 'inp-s15', 'inp-d20', 'inp-d20r', 'inp-atp-day'].forEach((id) => {
  el(id).addEventListener('input', computeTwoPoolForecast);
  el(id).addEventListener('change', computeTwoPoolForecast);
});

computeTwoPoolForecast();
