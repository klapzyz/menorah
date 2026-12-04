// Real Solana wallet connect via the Wallet Standard (the same protocol Phantom, MetaMask,
// Solflare and Backpack all speak). No library needed: wallets announce themselves to the page.
(function () {
  const KNOWN = [
    { name: 'Phantom',  icon: 'assets/wallets/phantom.svg',  url: 'https://phantom.com/download' },
    { name: 'MetaMask', icon: 'assets/wallets/metamask.svg', url: 'https://metamask.io/download' },
    { name: 'Solflare', icon: 'assets/wallets/solflare.svg', url: 'https://solflare.com/download' },
    { name: 'Backpack', icon: 'assets/wallets/backpack.png', url: 'https://backpack.app/download' },
  ];
  const found = new Map();            // name -> wallet object from the extension
  let wallet = null, account = null;
  const subs = new Set();
  const emit = () => subs.forEach(f => f(account));

  const isSolana = w => (w.chains || []).some(c => c.startsWith('solana:')) && w.features && w.features['standard:connect'];
  const api = { register(...ws) { ws.forEach(w => isSolana(w) && found.set(w.name, w)); render(); return () => {}; } };
  addEventListener('wallet-standard:register-wallet', e => { try { e.detail(api); } catch (_) {} });
  try { dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: api })); } catch (_) {}

  /* ---------- modal ---------- */
  const m = document.createElement('div');
  m.className = 'wm'; m.hidden = true;
  m.innerHTML = `
    <div class="wm-bg" data-close></div>
    <div class="wm-box" role="dialog" aria-modal="true" aria-label="Connect a wallet">
      <div class="wm-h"><b>Connect a wallet</b><button class="wm-x" data-close aria-label="Close">×</button></div>
      <p class="wm-p">Use any Solana wallet. Menorah only reads your public address to check your gelt. It never asks you to sign anything.</p>
      <div class="wm-list" id="wmList"></div>
      <p class="wm-err" id="wmErr" hidden></p>
    </div>`;
  document.body.appendChild(m);
  m.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

  function render() {
    const list = document.getElementById('wmList'); if (!list) return;
    const names = [...KNOWN.map(k => k.name), ...[...found.keys()].filter(n => !KNOWN.some(k => k.name === n))];
    list.innerHTML = names.map(n => {
      const k = KNOWN.find(k => k.name === n), w = found.get(n);
      const icon = (w && w.icon) || k.icon;
      return w
        ? `<button class="wm-w" data-w="${n}"><img src="${icon}" alt=""><span>${n}</span><em>Detected</em></button>`
        : `<a class="wm-w off" href="${k.url}" target="_blank" rel="noopener"><img src="${icon}" alt=""><span>${n}</span><em>Install ↗</em></a>`;
    }).join('');
  }
  m.addEventListener('click', async e => {
    const b = e.target.closest('[data-w]'); if (!b) return;
    const err = document.getElementById('wmErr'); err.hidden = true;
    b.classList.add('busy');
    try { await connect(b.dataset.w); close(); }
    catch (x) { err.textContent = x && x.message ? x.message : 'Connection was cancelled.'; err.hidden = false; }
    b.classList.remove('busy');
  });
  function open() { render(); m.hidden = false; requestAnimationFrame(() => m.classList.add('on')); }
  function close() { m.classList.remove('on'); setTimeout(() => m.hidden = true, 160); }

  /* ---------- connect / disconnect ---------- */
  async function connect(name, silent) {
    const w = found.get(name); if (!w) throw new Error(`${name} is not installed.`);
    const res = await w.features['standard:connect'].connect(silent ? { silent: true } : undefined);
    const acc = (res && res.accounts && res.accounts[0]) || w.accounts[0];
    if (!acc) throw new Error('No account was shared.');
    wallet = w; account = acc;
    try { localStorage.setItem('menorah-wallet', name); } catch (_) {}
    w.features['standard:events']?.on('change', ({ accounts }) => {
      if (accounts) { account = accounts[0] || null; if (!account) wallet = null; emit(); paint(); }
    });
    emit(); paint();
    return acc.address;
  }
  async function disconnect() {
    try { await wallet?.features['standard:disconnect']?.disconnect(); } catch (_) {}
    wallet = null; account = null;
    try { localStorage.removeItem('menorah-wallet'); } catch (_) {}
    emit(); paint();
  }

  /* ---------- top-bar button ---------- */
  const short = a => `${a.slice(0, 4)}…${a.slice(-4)}`;
  function paint() {
    document.querySelectorAll('[data-wallet-btn]').forEach(b => {
      if (account) { b.innerHTML = `<img src="${wallet.icon}" alt="">${short(account.address)}`; b.classList.add('is-on'); }
      else { b.textContent = 'Connect wallet'; b.classList.remove('is-on'); }
    });
  }
  const menu = document.createElement('div');
  menu.className = 'wmenu'; menu.hidden = true;
  menu.innerHTML = `<button data-copy>Copy address</button><button data-disc>Disconnect</button>`;
  document.body.appendChild(menu);
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-wallet-btn]');
    if (b) {
      e.preventDefault();
      if (!account) return open();
      const r = b.getBoundingClientRect();
      menu.style.top = r.bottom + 8 + 'px'; menu.style.right = innerWidth - r.right + 'px';
      menu.hidden = !menu.hidden; return;
    }
    if (e.target.closest('[data-copy]')) { navigator.clipboard?.writeText(account.address); }
    if (e.target.closest('[data-disc]')) { disconnect(); }
    menu.hidden = true;
  });

  // reconnect quietly to the wallet used last time
  setTimeout(() => {
    let last = null; try { last = localStorage.getItem('menorah-wallet'); } catch (_) {}
    if (last && found.has(last)) connect(last, true).catch(() => {});
    paint();
  }, 300);

  /* ---------- public API for launch / claim ---------- */
  window.MWallet = {
    open, connect, disconnect,
    get address() { return account ? account.address : null; },
    get wallet() { return wallet; },
    onChange(f) { subs.add(f); return () => subs.delete(f); },
    // signs and sends a serialized transaction (Uint8Array) through the wallet
    async signAndSend(txBytes, chain = 'solana:mainnet') {
      if (!account) { open(); throw new Error('Connect a wallet first.'); }
      const f = wallet.features['solana:signAndSendTransaction'];
      if (!f) throw new Error(`${wallet.name} can't send transactions.`);
      const [out] = await f.signAndSendTransaction({ account, transaction: txBytes, chain });
      return out.signature;            // Uint8Array
    },
  };
})();
