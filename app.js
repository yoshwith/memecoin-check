/* Memecoin Check — analizador de memecoins 8/12 (todo en el navegador)
   APIs: DexScreener, GoPlus Security, CoinGecko. Sin servidores. */

'use strict';

/* =================== LOS 12 CRITERIOS =================== */

const CRITERIOS = [
  { n: 1,  titulo: 'Capitalizacion < $20M USD',      tipo: 'auto',   desc: 'Market cap de la pareja mas liquida debe estar por debajo de 20 millones de dolares.' },
  { n: 2,  titulo: 'Liquidez bloqueada',             tipo: 'auto',   desc: 'Los tokens de LP no estan en manos del creador y no hay senales de rug pull inminente.' },
  { n: 3,  titulo: 'Distribucion sana',              tipo: 'auto',   desc: 'Ninguna wallet individual concentra mas del ~10% del supply fuera del LP.' },
  { n: 4,  titulo: 'Mas de 5.000 holders',           tipo: 'auto',   desc: 'La red cuenta con mas de 5.000 direcciones con saldo del token.' },
  { n: 5,  titulo: 'Comunidad activa',               tipo: 'auto',   desc: 'Presencia social (Telegram/X/Web) y actividad de transacciones reciente.' },
  { n: 6,  titulo: 'Narrativa fuerte',               tipo: 'manual', desc: 'Historia o tema que conecta: viral, meme reconocible, proposito claro. Lo evaluas vos.' },
  { n: 7,  titulo: 'Volumen creciente',              tipo: 'auto',   desc: 'El volumen de 24h es mayor que el de 6h y el de 1h (tendencia alcista).' },
  { n: 8,  titulo: 'Listada en CoinGecko',           tipo: 'auto',   desc: 'El token aparece en el indice de CoinGecko (busqueda por simbolo).' },
  { n: 9,  titulo: 'Desarrollo activo',              tipo: 'auto',   desc: 'Contrato abierto y verificable, con documentacion o repositorio publico.' },
  { n: 10, titulo: 'Sin funciones peligrosas',       tipo: 'auto',   desc: 'No honeypot, no mint, no owner que cambie balance, no pausa de transferencias, impuestos bajos.' },
  { n: 11, titulo: 'Smart money acumulando',         tipo: 'auto',   desc: 'Presion compradora reciente: ratio buys/sells alto o entrada de wallets grandes.' },
  { n: 12, titulo: 'Proximos catalizadores',         tipo: 'manual', desc: 'Listings, CEX, eventos, roadmap. Lo evaluas vos con informacion externa.' },
];

/* =================== ESTADO =================== */

const state = {
  addr: null,
  pair: null,        // pareja DexScreener elegida
  goplus: null,      // respuesta GoPlus
  coingecko: null,   // resultado busqueda CoinGecko
  items: new Map(),  // n -> { estado: 'ok'|'fail'|'probable'|'revisar', evidencia }
};

const $ = (id) => document.getElementById(id);

/* =================== HELPERS =================== */

function fmtNum(v) {
  if (v === null || v === undefined || isNaN(v)) return '—';
  if (v >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
  if (v >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M';
  if (v >= 1e3) return '$' + (v / 1e3).toFixed(1) + 'K';
  return '$' + v.toFixed(2);
}

function fmtAddr(a) {
  if (!a) return '';
  return a.length > 20 ? a.slice(0, 10) + '…' + a.slice(-8) : a;
}

function parseAddr(addr) {
  addr = (addr || '').trim();
  if (!addr) return null;
  if (/^0x[0-9a-fA-F]{40}$/.test(addr)) return { addr, chain: 'evm' };
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr)) return { addr, chain: 'solana' };
  return null;
}

async function fetchJson(url) {
  const r = await fetch(url, { headers: { 'Accept': 'application/json' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

/* =================== FUENTES DE DATOS =================== */

// --- DexScreener: pares y metricas ---
async function fetchDexScreener(addr) {
  const data = await fetchJson('https://api.dexscreener.com/latest/dex/tokens/' + encodeURIComponent(addr));
  const pairs = (data && data.pairs) || [];
  if (!pairs.length) return null;
  // elegir la pareja con mas liquidez (mas representativa)
  pairs.sort((a, b) => (b.liquidity && b.liquidity.usd || 0) - (a.liquidity && a.liquidity.usd || 0));
  return pairs[0];
}

// --- GoPlus: seguridad del contrato ---
async function fetchGoPlus(parsed) {
  let url;
  if (parsed.chain === 'solana') {
    url = 'https://api.gopluslabs.io/api/v1/solana/token_security?contract_addresses=' + parsed.addr;
  } else {
    // EVM: probar ethereum primero; si no hay datos, intentar bsc
    const chains = ['1', '56', '137', '43114', '10', '42161', '8453', '250'];
    for (const chainId of chains) {
      const u = 'https://api.gopluslabs.io/api/v1/token_security/' + chainId + '?contract_addresses=' + parsed.addr;
      const j = await fetchJson(u);
      const res = (j && j.result) || {};
      // GoPlus normaliza la clave a minusculas — buscar case-insensitive
      const key = Object.keys(res).find(k => k.toLowerCase() === parsed.addr.toLowerCase());
      if (key && res[key]) {
        res[key].__chainId = chainId;
        return res[key];
      }
    }
    return null;
  }
  const j = await fetchJson(url);
  const res = (j && j.result) || {};
  const key = Object.keys(res).find(k => k.toLowerCase() === parsed.addr.toLowerCase());
  return (key && res[key]) || null;
}

// --- CoinGecko: listada o no (por simbolo) ---
async function fetchCoinGecko(symbol) {
  if (!symbol) return null;
  const q = encodeURIComponent(symbol.replace(/[^a-zA-Z0-9]/g, '').toLowerCase());
  if (!q) return null;
  try {
    const j = await fetchJson('https://api.coingecko.com/api/v3/search?query=' + q);
    const coins = (j && j.coins) || [];
    if (!coins.length) return null;
    // buscar match exacto de simbolo (case-insensitive)
    return coins.find(c => c.symbol && c.symbol.toLowerCase() === q) || coins[0];
  } catch (e) {
    return null; // CoinGecko puede rate-limitear; no matamos el reporte
  }
}

/* =================== EVALUACION DE CRITERIOS =================== */

function evaluar(pair, gp, cg) {
  const items = new Map();
  const p = pair || {};
  const liq = (p.liquidity && p.liquidity.usd) || 0;
  const mc = p.marketCap || 0;
  const vol = (p.volume || {});
  const v1 = vol.h1 || 0, v6 = vol.h6 || 0, v24 = vol.h24 || 0;
  const txns = (p.txns || {});
  const buys = ((txns.h24 && txns.h24.buys) || 0);
  const sells = ((txns.h24 && txns.h24.sells) || 0);
  const createdAt = p.pairCreatedAt || null;
  const edadDias = createdAt ? (Date.now() - createdAt) / 86400000 : null;

  const num = (v, dflt) => (v === undefined || v === null || isNaN(v) ? dflt : v);
  const bt = num(gp && gp.buy_tax, 0);
  const st = num(gp && gp.sell_tax, 0);

  /* 1 — Cap < $20M */
  items.set(1, {
    estado: mc > 0 && mc < 20e6 ? 'ok' : 'fail',
    evidencia: mc > 0
      ? 'Market cap: <strong>' + fmtNum(mc) + '</strong>' + (mc >= 20e6 ? ' — supera los $20M' : ' — debajo del limite')
      : 'Sin dato de market cap.',
  });

  /* 2 — Liquidez bloqueada (heuristica) */
  const lpRiesgo = gp && (gp.can_take_back_ownership === '1' || gp.owner_change_balance === '1');
  const liqOk = liq > 5000;
  let lpResumen = null;
  if (gp && Array.isArray(gp.lp_holders) && gp.lp_holders.length) {
    const topLp = gp.lp_holders.slice().sort((a, b) => parseFloat(b.percent) - parseFloat(a.percent))[0];
    lpResumen = gp.lp_holders.length + ' wallets · top ' + (topLp && topLp.percent != null ? parseFloat(topLp.percent).toFixed(1) + '%' : '?');
  } else if (gp && gp.lp_holders != null && gp.lp_holders !== '') {
    lpResumen = String(gp.lp_holders);
  }
  items.set(2, {
    estado: liqOk && !lpRiesgo ? 'ok' : lpRiesgo ? 'fail' : 'probable',
    evidencia: [
      'Liquidez: <strong>' + fmtNum(liq) + '</strong>' + (liq <= 5000 ? ' (baja)' : ''),
      lpResumen ? 'LP: <strong>' + lpResumen + '</strong>' : null,
      lpRiesgo ? '<strong class="bad">Owner puede mover el balance</strong>' : null,
      !gp ? 'GoPlus sin datos — revisar manualmente' : null,
    ].filter(Boolean).join(' · '),
  });

  /* 3 — Distribucion sana (heuristica top holders) */
  let topConcentracion = null;
  if (gp && Array.isArray(gp.holders) && gp.holders.length) {
    const top = gp.holders.slice().sort((a, b) => parseFloat(b.percent) - parseFloat(a.percent));
    const fueraLP = top.filter(h => !/lp|pair|v2|v3|amm/i.test(h.address || h.tag || ''));
    if (fueraLP.length) topConcentracion = parseFloat(fueraLP[0].percent);
  }
  items.set(3, {
    estado: topConcentracion === null ? 'probable' : topConcentracion <= 10 ? 'ok' : 'fail',
    evidencia: topConcentracion === null
      ? 'Sin detalle de top holders (GoPlus).'
      : 'Mayor holder fuera de LP: <strong>' + topConcentracion.toFixed(1) + '%</strong>' + (topConcentracion > 10 ? ' — concentracion alta' : ' — distribuido'),
  });

  /* 4 — >5.000 holders */
  const holders = gp ? parseInt(gp.holder_count || gp.holders_count || 0, 10) : 0;
  items.set(4, {
    estado: holders >= 5000 ? 'ok' : holders > 0 ? 'fail' : 'probable',
    evidencia: holders > 0
      ? 'Holders: <strong>' + holders.toLocaleString('es') + '</strong>' + (holders >= 5000 ? '' : ' — por debajo de 5.000')
      : 'Sin dato de holders.',
  });

  /* 5 — Comunidad activa (heuristica) */
  const socials = (p.info && (p.info.socials || [])) || [];
  const webs = (p.info && (p.info.websites || [])) || [];
  const actividad = buys + sells;
  const comunidadOk = (socials.length + webs.length) > 0 && actividad > 100;
  items.set(5, {
    estado: comunidadOk ? 'ok' : (socials.length + webs.length) > 0 || actividad > 0 ? 'probable' : 'fail',
    evidencia: [
      socials.length ? 'Socials: <strong>' + socials.length + '</strong>' : null,
      webs.length ? 'Web: <strong>' + webs.length + '</strong>' : null,
      actividad > 0 ? 'Tx 24h: <strong>' + actividad.toLocaleString('es') + '</strong>' : 'Sin transacciones',
    ].filter(Boolean).join(' · '),
  });

  /* 6 — Narrativa fuerte (MANUAL) */
  items.set(6, { estado: 'revisar', evidencia: 'Confirmalo vos: el meme/narrativa conecta y tiene potencial de viralizar.' });

  /* 7 — Volumen creciente */
  const creciente = v24 > 0 && v24 >= v6 && v6 >= v1;
  items.set(7, {
    estado: creciente ? 'ok' : 'fail',
    evidencia: 'Vol 24h: <strong>' + fmtNum(v24) + '</strong> · 6h: <strong>' + fmtNum(v6) + '</strong> · 1h: <strong>' + fmtNum(v1) + '</strong>',
  });

  /* 8 — Listada en CoinGecko */
  items.set(8, {
    estado: cg ? 'ok' : 'fail',
    evidencia: cg
      ? 'Encontrada: <strong>' + cg.name + '</strong>' + (cg.market_cap_rank ? ' · rank #' + cg.market_cap_rank : '')
      : 'No aparece en CoinGecko (o rate limit).',
  });

  /* 9 — Desarrollo activo (heuristica) */
  const openSource = gp && (gp.is_open_source === '1');
  const docs = (p.info && (p.info.docs || [])) || [];
  const devOk = openSource && docs.length > 0;
  items.set(9, {
    estado: devOk ? 'ok' : openSource ? 'probable' : 'probable',
    evidencia: [
      gp ? 'Open source: <strong>' + (openSource ? 'si' : 'no / sin dato') + '</strong>' : 'Sin datos de contrato',
      docs.length ? 'Docs: <strong>' + docs.length + '</strong>' : null,
    ].filter(Boolean).join(' · '),
  });

  /* 10 — Sin funciones peligrosas */
  const peligros = [];
  if (gp) {
    if (gp.is_honeypot === '1') peligros.push('honeypot');
    if (gp.can_take_back_ownership === '1') peligros.push('owner recupera ownership');
    if (gp.owner_change_balance === '1') peligros.push('owner cambia balance');
    if (gp.transfer_pausable === '1') peligros.push('transferencias pausables');
    if (gp.is_blacklisted === '1') peligros.push('blacklist activa');
    if (gp.is_mintable === '1') peligros.push('minteable');
    if (bt > 10 || st > 10) peligros.push('impuestos altos (buy ' + bt + '% / sell ' + st + '%)');
  }
  items.set(10, {
    estado: gp ? (peligros.length ? 'fail' : 'ok') : 'probable',
    evidencia: gp
      ? (peligros.length ? 'Riesgos: <strong class="bad">' + peligros.join(', ') + '</strong>' : 'Contrato limpio: <strong>sin funciones peligrosas</strong>')
      : 'Sin datos de GoPlus.',
  });

  /* 11 — Smart money acumulando (heuristica buys/sells) */
  const ratio = sells > 0 ? buys / sells : (buys > 0 ? 99 : 0);
  const smart = ratio >= 1.3 && buys >= 50;
  items.set(11, {
    estado: smart ? 'ok' : 'probable',
    evidencia: 'Buys 24h: <strong>' + buys.toLocaleString('es') + '</strong> · Sells: <strong>' + sells.toLocaleString('es') + '</strong> · ratio ' + (ratio === 99 ? '∞' : ratio.toFixed(2)),
  });

  /* 12 — Proximos catalizadores (MANUAL) */
  items.set(12, { estado: 'revisar', evidencia: 'Confirmalo vos: listings, CEX, eventos o roadmap a corto plazo.' });

  return items;
}

/* =================== RENDER =================== */

function renderCriteriosLanding() {
  const g = $('criterios');
  g.innerHTML = CRITERIOS.map(c =>
    '<div class="crit"><span class="n">' + c.n + '</span>' +
    '<span>' + c.titulo + '</span>' +
    '<span class="tipo ' + c.tipo + '">' + (c.tipo === 'auto' ? 'auto' : 'manual') + '</span></div>'
  ).join('');
}

function renderItem(c, it) {
  const manual = c.tipo === 'manual';
  const div = document.createElement('div');
  div.className = 'item' + (manual && it.estado === 'ok' ? ' checked' : '');
  div.dataset.n = c.n;

  let stateHtml;
  if (manual) {
    stateHtml = '<label class="manual-check"><input type="checkbox" ' + (it.estado === 'ok' ? 'checked' : '') + '> cumple</label>';
  } else {
    const labels = { ok: 'OK', fail: 'NO', probable: 'PROBABLE', revisar: 'REVISAR' };
    stateHtml = '<span class="state ' + it.estado + '">' + labels[it.estado] + '</span>';
  }

  div.innerHTML =
    '<div class="item-head"><span class="item-num">' + c.n + '/12</span>' +
    '<span class="item-title">' + c.titulo + '</span>' + stateHtml + '</div>' +
    '<div class="evidencia">' + it.evidencia + '</div>';

  if (manual) {
    const chk = div.querySelector('input');
    chk.addEventListener('change', () => {
      it.estado = chk.checked ? 'ok' : 'revisar';
      div.classList.toggle('checked', chk.checked);
      actualizarScore();
    });
  }
  return div;
}

function actualizarScore() {
  let score = 0;
  for (const [n, it] of state.items) if (it.estado === 'ok') score++;
  const ring = $('ring'), verdict = $('verdict');
  $('score-num').textContent = score + '/12';
  ring.className = 'ring ' + (score >= 8 ? 'pass' : score >= 6 ? 'warn' : 'fail');
  verdict.className = 'verdict ' + (score >= 8 ? 'pass' : score >= 6 ? 'warn' : 'fail');
  verdict.textContent = score >= 8 ? 'Pasa el filtro' : score >= 6 ? 'Borde' : 'No pasa';
}

function renderReporte(pair, gp, cg) {
  const p = pair || {};
  const liq = (p.liquidity && p.liquidity.usd) || 0;

  $('r-nombre').textContent = (p.baseToken && p.baseToken.name) || 'Token';
  $('r-cadena').textContent = ((p.chainId || '') + ' · ' + (p.dexId || '')).trim();
  $('r-addr').textContent = state.addr;
  $('r-precio').textContent = p.priceUsd ? '$' + parseFloat(p.priceUsd).toPrecision(6) : '—';
  $('r-cap').textContent = fmtNum(p.marketCap);
  $('r-vol').textContent = fmtNum(p.volume && p.volume.h24);
  $('r-liq').textContent = fmtNum(liq);
  $('r-creada').textContent = p.pairCreatedAt ? new Date(p.pairCreatedAt).toLocaleDateString('es') : '—';

  // links
  const links = $('r-links');
  links.innerHTML = '';
  const addLink = (txt, url) => {
    if (!url) return;
    const a = document.createElement('a');
    a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = txt;
    links.appendChild(a);
  };
  addLink('DexScreener', p.url);
  if (p.info) {
    (p.info.websites || []).forEach(w => addLink('Web', w));
    (p.info.socials || []).forEach(s => addLink(s.label || s.type, s.url));
    (p.info.docs || []).forEach(d => addLink('Docs', d));
  }

  // grid de items
  const grid = $('grid');
  grid.innerHTML = '';
  for (const c of CRITERIOS) {
    const it = state.items.get(c.n);
    if (it) grid.appendChild(renderItem(c, it));
  }

  // vista
  $('view-landing').hidden = true;
  $('view-report').hidden = false;
  $('report-header').hidden = false;
  actualizarScore();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* =================== FLUJO PRINCIPAL =================== */

function mostrarError(msg) {
  const box = $('view-report').hidden ? $('error-box') : $('error-box-report');
  box.textContent = msg;
  box.hidden = false;
  if ($('view-report').hidden) {
    $('loading').hidden = true;
  }
}

async function analizar(rawAddr) {
  const parsed = parseAddr(rawAddr);
  $('error-box').hidden = true;
  $('error-box-report').hidden = true;
  $('loading').hidden = false;

  if (!parsed) {
    $('loading').hidden = true;
    mostrarError('Direccion invalida. Pega un contrato 0x... (EVM) o base58 (Solana).');
    return;
  }

  state.addr = parsed.addr;
  state.items = new Map();

  try {
    const [pair, gp] = await Promise.all([
      fetchDexScreener(parsed.addr).catch(() => null),
      fetchGoPlus(parsed).catch(() => null),
    ]);
    if (!pair && !gp) {
      $('loading').hidden = true;
      mostrarError('No se encontro el token en DexScreener ni GoPlus. Verifica la direccion.');
      return;
    }
    const cg = await fetchCoinGecko(pair && pair.baseToken && pair.baseToken.symbol);
    state.pair = pair;
    state.goplus = gp;
    state.coingecko = cg;
    state.items = evaluar(pair, gp, cg);
    $('loading').hidden = true;
    renderReporte(pair, gp, cg);
  } catch (e) {
    $('loading').hidden = true;
    mostrarError('Error analizando: ' + e.message);
  }
}

function submitLanding(e) {
  e.preventDefault();
  analizar($('dir').value);
  return false;
}

function submitNav(e) {
  e.preventDefault();
  const navhint = $('navhint');
  const v = $('navdir').value.trim();
  if (!v) { navhint.textContent = 'Pega una direccion primero.'; return false; }
  navhint.textContent = '';
  analizar(v);
  return false;
}

function copiarDir() {
  const txt = state.addr || '';
  if (navigator.clipboard) {
    navigator.clipboard.writeText(txt).then(() => {
      const b = document.querySelector('.btn-copy');
      b.textContent = 'copiado';
      setTimeout(() => b.textContent = 'copiar', 1500);
    }).catch(() => {});
  }
}

/* =================== INIT =================== */

document.addEventListener('DOMContentLoaded', () => {
  renderCriteriosLanding();

  // botones de ejemplo
  document.querySelectorAll('[data-ejemplo]').forEach(btn => {
    btn.addEventListener('click', () => {
      $('dir').value = btn.dataset.ejemplo;
      analizar(btn.dataset.ejemplo);
    });
  });

  // nav: volver al inicio si el campo esta vacio + Enter
  $('navdir').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      $('navdir').value = '';
      $('navhint').textContent = '';
    }
  });

  // deep link: ?addr=0x... analiza al cargar
  const params = new URLSearchParams(location.search);
  const addrParam = params.get('addr');
  if (addrParam) {
    $('dir').value = addrParam;
    analizar(addrParam);
  }
});
