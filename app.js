// Menorah: live candle state from the real Hanukkah calendar, live pot balance from the chain,
// gelt check from the public holder snapshot, and the eight-night payout log.
(() => {
  const C = window.MENORAH, $ = id => document.getElementById(id);
  const DAY = 86400e3, N = C.NIGHTS;
  const lightAt = n => C.FIRST + (n - 1) * DAY;                  // n = 1..8
  // ?night=5 previews the site as it will look on that night
  const pv = +new URLSearchParams(location.search).get('night');
  const SHIFT = pv >= 1 && pv <= 8 ? lightAt(pv) + 2 * 3600e3 - Date.now() : 0;
  const now = () => Date.now() + SHIFT;
  const litCount = (t = now()) => { let k = 0; for (let n = 1; n <= N; n++) if (lightAt(n) <= t) k = n; return k; };
  const HE = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ז׳', 'ח׳'];
  const nyDate = t => new Date(t).toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' });
  const sol = l => (l / 1e9).toFixed(l >= 1e10 ? 2 : l >= 1e9 ? 3 : 4);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- menorah drawing ---------------- */
  const svg = $('menorah'), NS = 'http://www.w3.org/2000/svg';
  const XS = [60, 120, 180, 240, 300, 360, 420, 480, 540];       // index 4 = shamash
  const ORDER = [540, 480, 420, 360, 240, 180, 120, 60];         // candles are placed right to left
  const CUP = 248, CH = 72, SH_CUP = 160;
  const el = (tag, attrs, parent = svg) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.appendChild(e); return e; };

  svg.innerHTML = `<defs>
    <linearGradient id="brass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3cf7f"/><stop offset=".55" stop-color="#d9a441"/><stop offset="1" stop-color="#a8761f"/></linearGradient>
    <linearGradient id="brassH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b98428"/><stop offset=".5" stop-color="#f3cf7f"/><stop offset="1" stop-color="#b98428"/></linearGradient>
    <radialGradient id="glow"><stop offset="0" stop-color="#ffcf6b" stop-opacity=".55"/><stop offset=".4" stop-color="#ff9f3a" stop-opacity=".16"/><stop offset="1" stop-color="#ff9f3a" stop-opacity="0"/></radialGradient>
    <radialGradient id="wall" cx=".5" cy=".6" r=".6"><stop offset="0" stop-color="#ffb757" stop-opacity=".22"/><stop offset="1" stop-color="#ffb757" stop-opacity="0"/></radialGradient>
    <linearGradient id="flameG" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff8a2a"/><stop offset=".45" stop-color="#ffc24d"/><stop offset="1" stop-color="#fff1b8"/></linearGradient>
    <linearGradient id="candB" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2c55c6"/><stop offset=".5" stop-color="#4a74e6"/><stop offset="1" stop-color="#2447aa"/></linearGradient>
    <linearGradient id="candW" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e5dcc6"/><stop offset=".5" stop-color="#fbf6ea"/><stop offset="1" stop-color="#d9cfb6"/></linearGradient>
  </defs>`;
  const wall = el('ellipse', { cx: 300, cy: 230, rx: 330, ry: 220, fill: 'url(#wall)', opacity: 0 });
  const glowLayer = el('g', {});
  // body: foot, stem, curved arms (classic hanukkiah), raised shamash, cups
  el('path', { d: 'M226 432 C242 404 268 394 291 390 L309 390 C332 394 358 404 374 432 Z', fill: 'url(#brass)' });
  el('rect', { x: 292, y: CUP + 8, width: 16, height: 392 - CUP - 8, fill: 'url(#brassH)' });
  [60, 120, 180, 240].forEach(d => {
    const y = CUP + 9, h = d * .62;
    el('path', { d: `M${300 - d} ${y} C${300 - d} ${y + h} ${300 + d} ${y + h} ${300 + d} ${y}`, fill: 'none', stroke: '#b98428', 'stroke-width': 9, 'stroke-linecap': 'round' });
    el('path', { d: `M${300 - d} ${y} C${300 - d} ${y + h} ${300 + d} ${y + h} ${300 + d} ${y}`, fill: 'none', stroke: '#f0c873', 'stroke-width': 3.5, 'stroke-linecap': 'round', transform: 'translate(-1.5 -1.5)', opacity: .9 });
  });
  el('circle', { cx: 300, cy: 352, r: 12, fill: 'url(#brass)' });
  el('rect', { x: 295, y: SH_CUP + 8, width: 10, height: CUP - SH_CUP, fill: 'url(#brassH)' });
  XS.forEach((x, i) => {
    const y = i === 4 ? SH_CUP : CUP;
    el('path', { d: `M${x - 16} ${y} L${x + 16} ${y} L${x + 10} ${y + 11} L${x - 10} ${y + 11} Z`, fill: 'url(#brass)' });
  });
  const candleLayer = el('g', {}), flameLayer = el('g', {});

  const flames = [];
  function candle(x, top, fill) {
    el('rect', { x: x - 7, y: top, width: 14, height: CH, rx: 2, fill }, candleLayer);
    el('path', { d: `M${x} ${top} l0 -6`, stroke: '#2a2a2a', 'stroke-width': 1.6, 'stroke-linecap': 'round' }, candleLayer);
  }
  function flame(x, top, born) {
    const glow = el('circle', { cx: x, cy: top - 18, r: 52, fill: 'url(#glow)' }, glowLayer);
    const g = el('g', {}, flameLayer);
    el('path', { d: 'M0 0 C9 -8 11 -22 0 -40 C-11 -22 -9 -8 0 0 Z', fill: 'url(#flameG)' }, g);
    el('path', { d: 'M0 -3 C4 -7 5 -14 0 -22 C-5 -14 -4 -7 0 -3 Z', fill: '#fff8de' }, g);
    flames.push({ x, y: top - 5, g, glow, born, p: Math.random() * 10 });
  }
  let drawn = -1;
  function drawCandles(lit, animate) {
    candleLayer.innerHTML = ''; flameLayer.innerHTML = ''; glowLayer.innerHTML = ''; flames.length = 0;
    const t0 = performance.now() / 1000 + (animate ? .25 : -10);
    // shamash is lit first, then the newest candle (leftmost), moving right
    candle(300, SH_CUP - CH, 'url(#candW)'); flame(300, SH_CUP - CH, t0);
    const placed = Math.min(lit + 1, N);                         // tonight's next candle is placed, unlit
    for (let k = 0; k < placed; k++) candle(ORDER[k], CUP - CH, k % 2 ? 'url(#candW)' : 'url(#candB)');
    for (let k = lit - 1, s = 1; k >= 0; k--, s++) flame(ORDER[k], CUP - CH, t0 + s * .22);
    wall.setAttribute('opacity', Math.min(1, .25 + lit * .1));
    drawn = lit;
  }
  const ease = u => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);
  function tick(ms) {
    const t = ms / 1000;
    for (const f of flames) {
      const b = ease((t - f.born) / .55);
      const s = reduce ? 1 : 1 + .07 * Math.sin(t * 7.3 + f.p) + .04 * Math.sin(t * 13.7 + f.p * 2);
      const k = reduce ? 0 : 3.2 * Math.sin(t * 4.9 + f.p) + 1.5 * Math.sin(t * 11.3 + f.p);
      f.g.setAttribute('transform', `translate(${f.x} ${f.y}) skewX(${k.toFixed(2)}) scale(${(b * (.97 + (s - 1) * .4)).toFixed(3)} ${(b * s).toFixed(3)})`);
      f.glow.setAttribute('opacity', (b * (.85 + .15 * Math.sin(t * 6.1 + f.p))).toFixed(3));
    }
    requestAnimationFrame(tick);
  }

  /* ---------------- night sky ---------------- */
  function sky() {
    const c = $('sky'), x = c.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
    let W, H, stars = [];
    const size = () => {
      W = c.clientWidth; H = c.clientHeight; c.width = W * dpr; c.height = H * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0);
      let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      stars = Array.from({ length: Math.round(W * H / 2600) }, () => ({ x: r() * W, y: r() * H * .62, a: .25 + r() * .6, z: r() * .9 + .35, p: r() * 9 }));
    };
    size(); addEventListener('resize', size);
    const draw = ms => {
      const t = ms / 1000; x.clearRect(0, 0, W, H);
      for (const s of stars) {
        x.globalAlpha = s.a * (reduce ? 1 : .7 + .3 * Math.sin(t * .9 + s.p)) * (1 - s.y / (H * .7));
        x.fillStyle = '#f3ead6'; x.beginPath(); x.arc(s.x, s.y, s.z, 0, 7); x.fill();
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }

  /* ---------------- clock + labels ---------------- */
  const pad = n => String(n).padStart(2, '0');
  const fmt = ms => { const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400); return (d ? d + 'd ' : '') + `${pad(Math.floor(s % 86400 / 3600))}:${pad(Math.floor(s % 3600 / 60))}:${pad(s % 60)}`; };
  let potLamports = null;
  function clock() {
    const t = now(), lit = litCount(t);
    if (lit !== drawn) { drawCandles(lit, drawn !== -1 || true); renderNights(); paintPot(); }
    if (lit === 0) { $('nightLab').innerHTML = `Night 1 <em>of ${N}</em>`; $('cdLab').textContent = 'First candle in'; $('cd').textContent = fmt(lightAt(1) - t); }
    else if (lit < N) { $('nightLab').innerHTML = `Night ${lit} <em>of ${N}</em>`; $('cdLab').textContent = 'Next candle in'; $('cd').textContent = fmt(lightAt(lit + 1) - t); }
    else { $('nightLab').innerHTML = `All ${N} <em>lit</em>`; $('cdLab').textContent = 'Hanukkah'; $('cd').textContent = 'Complete'; }
  }
  // the pot is paid out a little each night: tonight = pot ÷ nights left
  const tonight = () => { const left = N - litCount(); return potLamports == null || left <= 0 ? null : potLamports / left; };
  function paintPot() { const v = tonight(); $('pot').textContent = v == null ? (litCount() >= N ? '0' : '…') : v === 0 ? '0.00' : sol(v); }

  async function rpc(method, params) {
    const r = await fetch(C.RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
    const j = await r.json(); if (j.error) throw new Error(j.error.message); return j.result;
  }
  async function loadPot() { try { potLamports = (await rpc('getBalance', [C.POT])).value; } catch (_) {} paintPot(); }

  /* ---------------- eight nights ---------------- */
  let payouts = [];
  async function loadPayouts() { try { payouts = (await fetch('payouts.json', { cache: 'no-store' }).then(r => r.json())).nights || []; } catch (_) {} renderNights(); }
  function renderNights() {
    const lit = litCount();
    $('ngrid').innerHTML = Array.from({ length: N }, (_, i) => {
      const n = i + 1, p = payouts.find(x => x.night === n), on = n <= lit, cur = n === Math.max(1, lit);
      const fl = on ? `<svg class="flame" viewBox="-12 -42 24 44"><path d="M0 0 C9 -8 11 -22 0 -40 C-11 -22 -9 -8 0 0 Z" fill="url(#flameG)"/></svg>` : '';
      const st = p ? `Paid ${sol(p.lamports)} SOL<small>to ${p.holders} holders ↗</small>`
        : on ? `Lit<small>${n === lit ? 'Gelt is being sent' : 'No payout recorded'}</small>`
        : n === lit + 1 ? `Next<small>${nyDate(lightAt(n))}, 5pm ET</small>` : `Upcoming<small>5pm ET</small>`;
      const tag = p ? 'a' : 'div', href = p ? ` href="https://solscan.io/tx/${p.sig}" target="_blank" rel="noopener"` : '';
      return `<${tag} class="nt${on ? ' lit' : ''}${cur ? ' now' : ''}${p ? ' paid' : ''}"${href}>${fl}
        <span class="nh" lang="he" dir="rtl">${HE[i]}</span><span class="nn">Night ${n}</span><span class="nd">${nyDate(lightAt(n))}</span>
        <span class="ns">${st}</span></${tag}>`;
    }).join('');
  }

  /* ---------------- my gelt ---------------- */
  let snap = null;
  async function loadSnap() { if (!C.MINT) return null; try { snap = await fetch('holders.json', { cache: 'no-store' }).then(r => r.json()); } catch (_) { snap = null; } return snap; }
  const fmtTok = n => n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : n.toFixed(0);
  async function showMine() {
    const box = $('mine'), a = window.MWallet.address;
    if (!a) return;
    box.hidden = false;
    if (!C.MINT) { box.innerHTML = `<p><b>$MENORAH hasn't launched yet.</b> Once it does, hold it in this wallet and your gelt for each night shows up here.</p>`; return; }
    box.innerHTML = '<p>Checking the holder list…</p>';
    await loadSnap();
    const amt = snap && snap.holders ? snap.holders[a] || 0 : 0;
    const t = tonight();
    if (!amt) {
      box.innerHTML = `<p><b>This wallet isn't on tonight's holder list yet.</b> Buy and hold $MENORAH, and you'll be counted at the next snapshot.</p>`;
      return;
    }
    const share = amt / snap.total, est = t == null ? null : t * share;
    const ago = Math.max(1, Math.round((Date.now() - snap.updated) / 60000));
    box.innerHTML = `
      <div class="big"><b>${est == null ? '…' : '≈ ' + sol(est)} SOL</b><span>your gelt tonight</span></div>
      <div class="row"><span>You hold</span><b>${fmtTok(amt)} $MENORAH</b></div>
      <div class="row"><span>Your share of holders</span><b>${(share * 100).toFixed(share < .001 ? 4 : 2)}%</b></div>
      <div class="row"><span>Holder list updated</span><b>${ago < 60 ? ago + ' min' : Math.round(ago / 60) + 'h'} ago</b></div>`;
  }
  $('check').addEventListener('click', () => { if (!window.MWallet.address) window.MWallet.open(); else showMine(); });
  window.MWallet.onChange(a => { if (a) showMine(); else $('mine').hidden = true; });

  /* ---------------- coin links ---------------- */
  if (C.MINT) {
    $('buy').href = 'https://pump.fun/coin/' + C.MINT;
    $('ca').hidden = false; $('caTxt').textContent = C.MINT.slice(0, 4) + '…' + C.MINT.slice(-4);
    $('ca').addEventListener('click', () => { navigator.clipboard?.writeText(C.MINT); $('ca').classList.add('ok'); $('caTxt').textContent = 'Copied'; setTimeout(() => { $('ca').classList.remove('ok'); $('caTxt').textContent = C.MINT.slice(0, 4) + '…' + C.MINT.slice(-4); }, 1400); });
  } else {
    $('buy').textContent = 'Launching soon'; $('buy').removeAttribute('href'); $('buy').style.opacity = .55; $('buy').style.pointerEvents = 'none';
  }
  $('potLink').href = 'https://solscan.io/account/' + C.POT;

  const nav = document.querySelector('.nav');
  addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 8), { passive: true });

  sky(); clock(); setInterval(clock, 1000); requestAnimationFrame(tick);
  loadPot(); setInterval(loadPot, 30e3);
  loadPayouts(); setInterval(loadPayouts, 60e3);
})();
