let S = { mov: [] };
try { localStorage.removeItem('finanzas.v1'); } catch (e) {}
const save = () => {};
const $ = id => document.getElementById(id);
const money = (n, c) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: c, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n || 0);
/* cuentas en pesos. Las claves se guardan en los movimientos (from / to): no cambiarlas */
const ACC = {
  efec: { name: 'Efectivo', ini: '$', bg: '#1d7a4d', fg: '#fff' },
  banco: { name: 'Banco / otros', ini: 'B', bg: '#5d6b79', fg: '#fff' },
  mp: { name: 'Mercado Pago', ini: 'MP', bg: '#00a5ea', fg: '#0a1f5c' },
  naranja: { name: 'Naranja X', ini: 'NX', bg: '#ff6a13', fg: '#2b0a3d' },
  personal: { name: 'Personal Pay', ini: 'PP', bg: '#3f2a9d', fg: '#fff' },
  arq: { name: 'ARQ', ini: 'ARQ', bg: '#ddd6ce', fg: '#111' },
  astro: { name: 'AstroPay', ini: 'AP', bg: '#101818', fg: '#19d3b5' },
  prex: { name: 'Prex', ini: 'PX', bg: '#a45cf0', fg: '#1c0636' }
};
const VIRT = Object.keys(ACC).filter(k => k !== 'efec');
const accIco = k => `<span class="ico" aria-hidden="true" style="background:${ACC[k].bg};color:${ACC[k].fg}">${ACC[k].ini}</span>`;
const accTag = k => ACC[k] ? `<span class="dot" style="background:${ACC[k].bg}"></span>${ACC[k].name}` : esc(k);
const CATS = ['Comida', 'Transporte', 'Facultad', 'Salidas', 'Hogar', 'Salud', 'Tecnología', 'Otros'];
const GROUPS = {
  ingreso: { label: 'Ingreso', types: ['sueldo', 'extra', 'rendimiento', 'reintegro'] },
  gasto: { label: 'Gasto', types: ['gasto'] },
  mover: { label: 'Mover', types: ['mover', 'ajuste'] },
  dolares: { label: 'Dólares', types: ['compra', 'venta'] }
};
const T = {
  sueldo: { group: 'ingreso', label: 'Sueldo', name: 'Sueldo', btn: 'sueldo', ph: 'Opcional' },
  extra: { group: 'ingreso', label: 'Extra', name: 'Ingreso extra', btn: 'ingreso extra', ph: 'Ej. Venta, regalo, freelance' },
  rendimiento: { group: 'ingreso', label: 'Rendimientos', name: 'Rendimientos', btn: 'rendimientos', ph: 'Ej. Intereses MP' },
  reintegro: { group: 'ingreso', label: 'Reintegro', name: 'Reintegro', btn: 'reintegro', ph: 'Ej. Cena con amigos, cashback' },
  gasto: { group: 'gasto', label: 'Gasto', name: 'Gasto', btn: 'gasto', ph: 'Opcional' },
  mover: { group: 'mover', label: 'Entre cuentas', name: 'Movimiento', btn: 'movimiento' },
  ajuste: { group: 'mover', label: 'Ajuste', name: 'Ajuste de saldo', btn: 'ajuste', ph: 'Ej. Saldo inicial, diferencia real' },
  compra: { group: 'dolares', label: 'Compré USD', name: 'Compra de USD', btn: 'compra de USD' },
  venta: { group: 'dolares', label: 'Vendí USD', name: 'Venta de USD', btn: 'venta de USD' }
};
const INGS = ['sueldo', 'extra', 'rendimiento'];
const FILTS = [['all', 'Todos'], ['ingreso', 'Ingresos'], ['gasto', 'Gastos'], ['mover', 'Mover'], ['dolares', 'Dólares']];
let tipo = 'sueldo', moneda = 'ARS', adjDir = 'add', listFilt = 'all';

/* ---- tema claro / oscuro con transición circular ---- */
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion:reduce)');
function paintTheme(t) {
  root.dataset.theme = t;
  ['theme', 'theme-gate'].forEach(id => { if ($(id)) $(id).setAttribute('aria-checked', t === 'dark'); });
  $('tc').content = t === 'dark' ? '#0f1820' : '#eef2f5';
}
function setTheme(t, x, y) {
  try { localStorage.setItem('finanzas.theme', t); } catch (e) {}
  if (reduce.matches) return paintTheme(t);
  if (document.startViewTransition) {
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const vt = document.startViewTransition(() => paintTheme(t));
    vt.ready.then(() => root.animate(
      { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + r + 'px at ' + x + 'px ' + y + 'px)'] },
      { duration: 700, easing: 'cubic-bezier(.22,.8,.24,1)', pseudoElement: '::view-transition-new(root)' }
    ));
  } else {
    root.classList.add('fade'); paintTheme(t); setTimeout(() => root.classList.remove('fade'), 500);
  }
}
const onThemeClick = e => {
  const b = e.currentTarget.getBoundingClientRect();
  setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark', b.left + b.width / 2, b.top + b.height / 2);
};
$('theme').onclick = onThemeClick;
if ($('theme-gate')) $('theme-gate').onclick = onThemeClick;
matchMedia('(prefers-color-scheme:dark)').onchange = e => { try { if (!localStorage.getItem('finanzas.theme')) paintTheme(e.matches ? 'dark' : 'light'); } catch (x) {} };
paintTheme(root.dataset.theme);

/* ---- formulario ---- */
let editId = null;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nowLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const accSel = (id, lbl, v) => {
  const sel = v && ACC[v] ? v : 'efec';
  return `<div class="pick" role="group" aria-label="${lbl}"><span>${lbl}</span><input type="hidden" id="${id}" value="${esc(sel)}"><div class="accs">${Object.keys(ACC).map(k => `<button type="button" data-acc="${k}" aria-pressed="${k === sel}">${accIco(k)}<span>${ACC[k].name}</span></button>`).join('')}</div></div>`;
};
/* montos con puntos de mil mientras escribís: punto = miles (automático), coma = decimales */
const fmtAmount = raw => {
  const s = String(raw).replace(/[^\d,]/g, ''), i = s.indexOf(',');
  let int = (i < 0 ? s : s.slice(0, i)).replace(/,/g, '');
  const dec = i < 0 ? null : s.slice(i + 1).replace(/,/g, '').slice(0, 2);
  int = int.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return dec === null ? int : (int || '0') + ',' + dec;
};
const parseAmount = s => parseFloat(String(s).replace(/\./g, '').replace(',', '.'));
function liveMoney(el) {
  const keep = el.value.slice(0, el.selectionStart).replace(/[^\d,]/g, '').length;
  el.value = fmtAmount(el.value);
  let n = 0, i = 0;
  while (i < el.value.length && n < keep) { if (/[\d,]/.test(el.value[i])) n++; i++; }
  el.setSelectionRange(i, i);
}
const num = (id, lbl, v) => `<label>${lbl}<input id="${id}" type="text" inputmode="decimal" autocomplete="off" data-money required value="${v == null ? '' : fmtAmount(String(v).replace('.', ','))}"></label>`;

const catOpts = sel => { const l = [...(S.cats || CATS)]; if (sel && !l.includes(sel)) l.push(sel); return l.map(c => `<option value="${esc(c)}"${c === sel ? ' selected' : ''}>${esc(c)}</option>`).join('') + '<option value="__new">＋ Agregar categoría…</option>'; };
const subSeg = types => `<div class="subseg">${types.map(k => `<button type="button" data-sub="${k}" aria-pressed="${k === tipo}">${T[k].label}</button>`).join('')}</div>`;
const curSeg = () => `<div class="subseg cur" role="group" aria-label="Moneda">${['ARS', 'USD'].map(c => `<button type="button" data-cur="${c}" aria-pressed="${c === moneda}">${c}</button>`).join('')}</div>`;
const dirSeg = () => `<div class="subseg cur" role="group" aria-label="Tipo de ajuste"><button type="button" data-dir="add" aria-pressed="${adjDir === 'add'}">Sumar (+)</button><button type="button" data-dir="sub" aria-pressed="${adjDir === 'sub'}">Restar (−)</button></div>`;
const catField = (sel, lbl = 'Categoría') => `<label>${lbl}<select id="cat">${catOpts(sel)}</select></label><label id="newcatw" hidden>Nueva categoría<input id="newcat" type="text" maxlength="30" placeholder="Ej. Mascotas"></label>`;

function formDraft() {
  const d = {};
  if ($('ars')) { const a = parseAmount($('ars').value); if (a > 0) d.ars = a; }
  if ($('usd')) { const u = parseAmount($('usd').value); if (u > 0) d.usd = u; }
  if ($('from')) d.from = $('from').value;
  if ($('to')) d.to = $('to').value;
  if ($('acc')) d[adjDir === 'add' ? 'to' : 'from'] = $('acc').value;
  if ($('cat') && $('cat').value !== '__new') d.cat = $('cat').value;
  if ($('note')) d.note = $('note').value;
  if ($('ts')) d.ts = $('ts').value;
  return d;
}

function updateAdjPreview() {
  const el = $('adj-prev');
  if (!el) return;
  const base = balances(editId ? S.mov.filter(x => x.id !== editId) : S.mov);
  const curBal = moneda === 'USD' ? base.usd : (base[$('acc') ? $('acc').value : 'efec'] || 0);
  const val = parseAmount(moneda === 'USD' ? ($('usd') ? $('usd').value : '') : ($('ars') ? $('ars').value : ''));
  const after = curBal + (adjDir === 'add' ? val : -val);
  el.textContent = 'Saldo actual: ' + money(curBal, moneda) + (val > 0 ? ' → Quedaría en: ' + money(after, moneda) : '');
}

function renderForm(d = {}) {
  const grp = T[tipo].group;
  let h = '';
  if (grp === 'ingreso') {
    const arsLbl = tipo === 'sueldo' ? 'Pesos recibidos' : tipo === 'reintegro' ? 'Reintegro en pesos' : tipo === 'rendimiento' ? 'Rendimiento en pesos' : 'Monto en pesos';
    h = subSeg(GROUPS.ingreso.types) +
      `<div class="subbar"><span class="mute">Moneda</span>${curSeg()}</div>` +
      (moneda === 'ARS' ? num('ars', arsLbl, d.ars) + accSel('to', 'Entra a', d.to || d.from) : num('usd', 'Monto en dólares', d.usd) + '<p class="mute" style="margin:0">Se suma a Dólares en efectivo.</p>') +
      (tipo === 'reintegro' ? catField(d.cat, 'Descontar de categoría') + '<p class="mute" style="margin:0">Resta de lo gastado en esa categoría (no suma a Ingresos).</p>' : '') +
      `<label>Detalle<input id="note" type="text" placeholder="${T[tipo].ph}" value="${esc(d.note)}"></label>`;
  }
  if (grp === 'gasto') {
    h = `<div class="subbar"><span class="mute">Moneda</span>${curSeg()}</div>` +
      (moneda === 'ARS' ? num('ars', 'Monto en pesos', d.ars) + accSel('from', 'Pagué con', d.from || d.to) : num('usd', 'Monto en dólares', d.usd) + '<p class="mute" style="margin:0">Se descuenta de Dólares en efectivo.</p>') +
      catField(d.cat) + `<label>Detalle<input id="note" type="text" placeholder="${T.gasto.ph}" value="${esc(d.note)}"></label>`;
  }
  if (grp === 'mover') {
    const mf = d.from && ACC[d.from] ? d.from : (d.to && ACC[d.to] ? d.to : 'efec');
    const mt = d.to && ACC[d.to] && d.to !== mf ? d.to : (mf === 'banco' ? 'efec' : 'banco');
    h = subSeg(GROUPS.mover.types) + (tipo === 'mover'
      ? num('ars', 'Pesos a mover', d.ars) + accSel('from', 'Desde', mf) + accSel('to', 'Hacia', mt)
      : `<div class="subbar">${dirSeg()}${curSeg()}</div>` +
        (moneda === 'ARS' ? num('ars', 'Monto en pesos', d.ars) + accSel('acc', 'Cuenta', d.to || d.from || 'efec') : num('usd', 'Monto en dólares', d.usd) + '<p class="mute" style="margin:0">Ajusta Dólares en efectivo.</p>') +
        `<p class="mute" id="adj-prev" style="margin:0"></p><label>Motivo<input id="note" type="text" placeholder="${T.ajuste.ph}" value="${esc(d.note)}"></label>`);
  }
  if (grp === 'dolares') {
    h = subSeg(GROUPS.dolares.types) + (tipo === 'compra'
      ? `<div class="two">${num('ars', 'Pesos que di', d.ars)}${num('usd', 'Dólares que recibí', d.usd)}</div>${accSel('from', 'Pagué con', d.from || d.to)}<p class="mute" id="imp-rate" style="margin:0"></p>`
      : `<div class="two">${num('usd', 'Dólares que di', d.usd)}${num('ars', 'Pesos que recibí', d.ars)}</div>${accSel('to', 'Recibí en', d.to || d.from)}<p class="mute" id="imp-rate" style="margin:0"></p>`);
  }
  h += `<label>Fecha y hora<input id="ts" type="datetime-local" value="${d.ts || nowLocal()}" required></label><div class="tools"><button type="submit">${editId ? 'Guardar cambios' : 'Guardar ' + T[tipo].btn}</button>${editId ? '<button type="button" class="ghost" id="cancelEdit">Cancelar</button>' : ''}</div>`;
  $('f').innerHTML = h;
  $('ftitle').textContent = editId ? 'Editar movimiento' : 'Cargar movimiento';
  if ($('ars') && $('usd')) { const u = () => { const a = parseAmount($('ars').value), dv = parseAmount($('usd').value); $('imp-rate').textContent = a > 0 && dv > 0 ? 'Cotización de esta operación: ' + money(a / dv, 'ARS') + ' por dólar' : ''; }; $('ars').oninput = $('usd').oninput = u; u(); }
  updateAdjPreview();
  if (editId) $('cancelEdit').onclick = () => { editId = null; moneda = 'ARS'; adjDir = 'add'; renderForm(); };
  if ($('cat')) $('cat').onchange = () => { const n = $('cat').value === '__new'; $('newcatw').hidden = !n; if (n) $('newcat').focus(); };
  $('seg').innerHTML = Object.entries(GROUPS).map(([g, v]) => `<button type="button" aria-pressed="${g === grp}" data-g="${g}">${v.label}</button>`).join('');
}
$('seg').onclick = e => {
  const g = e.target.dataset.g;
  if (g) { const d = formDraft(); tipo = GROUPS[g].types[0]; if (g === 'mover' || g === 'dolares') moneda = 'ARS'; renderForm(d); }
};
$('f').addEventListener('click', e => {
  const sub = e.target.closest('[data-sub]');
  if (sub) { const d = formDraft(); tipo = sub.dataset.sub; if (tipo === 'mover') moneda = 'ARS'; renderForm(d); return; }
  const cur = e.target.closest('[data-cur]');
  if (cur) { const d = formDraft(); moneda = cur.dataset.cur; renderForm(d); return; }
  const dir = e.target.closest('[data-dir]');
  if (dir) {
    adjDir = dir.dataset.dir;
    $('f').querySelectorAll('[data-dir]').forEach(x => x.setAttribute('aria-pressed', x === dir));
    updateAdjPreview();
    return;
  }
  const b = e.target.closest('[data-acc]'); if (!b) return;
  const p = b.closest('.pick');
  p.querySelector('input').value = b.dataset.acc;
  p.querySelectorAll('[data-acc]').forEach(x => x.setAttribute('aria-pressed', x === b));
  updateAdjPreview();
});
$('f').addEventListener('input', e => {
  if (e.target.dataset.money !== undefined) {
    liveMoney(e.target);
    updateAdjPreview();
  }
});

$('f').onsubmit = e => {
  e.preventDefault();
  const g = id => $(id) ? $(id).value : undefined;
  const m = { id: editId || Date.now() + Math.random().toString(36).slice(2, 6), type: tipo, ts: g('ts') };
  if ($('ars')) m.ars = parseAmount(g('ars'));
  if ($('usd')) m.usd = parseAmount(g('usd'));
  if (tipo === 'ajuste') {
    const target = moneda === 'USD' ? 'usd' : g('acc');
    if (adjDir === 'add') m.to = target;
    else m.from = target;
  } else {
    if ($('from')) m.from = g('from');
    if ($('to')) m.to = g('to');
  }
  if (tipo === 'gasto' || tipo === 'reintegro') m.cat = g('cat');
  if ($('note')) { const nt = g('note').trim(); if (nt) m.note = nt; }
  const valid = tipo === 'compra' || tipo === 'venta'
    ? m.ars > 0 && m.usd > 0
    : ($('ars') ? m.ars > 0 : m.usd > 0);
  if (!valid) { alert('Ingresá un monto mayor a 0.'); return; }
  if (tipo === 'mover' && m.from === m.to) { alert('Elegí cuentas distintas.'); return; }
  let newCat = false;
  if (m.cat === '__new') {
    const n = g('newcat').trim();
    if (!n) { alert('Escribí el nombre de la categoría.'); return; }
    const l = S.cats || (S.cats = [...CATS]), ex = l.find(c => c.toLowerCase() === n.toLowerCase());
    if (ex) m.cat = ex; else { l.push(n); m.cat = n; newCat = true; }
  }
  if (editId) S.mov = S.mov.map(x => x.id === editId ? m : x); else S.mov.push(m);
  if (listFilt !== 'all' && T[m.type] && T[m.type].group !== listFilt) listFilt = 'all';
  editId = null; moneda = 'ARS'; adjDir = 'add'; $('mes').value = m.ts.slice(0, 7);
  renderForm(); render();
  if (typeof saveMovement === 'function') saveMovement(m, newCat);
};

/* ---- cálculos y pantalla ---- */
function balances(list) {
  const b = { usd: 0 };
  Object.keys(ACC).forEach(k => { b[k] = 0; });
  const add = (k, n) => { if (k) b[k] = (b[k] || 0) + n; };
  list.forEach(m => {
    if (INGS.includes(m.type) || m.type === 'reintegro') { if (m.ars) add(m.to, m.ars); if (m.usd) b.usd += m.usd; }
    else if (m.type === 'gasto') { if (m.ars) add(m.from, -m.ars); if (m.usd) b.usd -= m.usd; }
    else if (m.type === 'mover') { add(m.from, -m.ars); add(m.to, m.ars); }
    else if (m.type === 'ajuste') { const s = m.to ? 1 : -1; if (m.ars) add(m.to || m.from, s * m.ars); if (m.usd) b.usd += s * m.usd; }
    else if (m.type === 'compra') { add(m.from, -m.ars); b.usd += m.usd; }
    else if (m.type === 'venta') { b.usd -= m.usd; add(m.to, m.ars); }
  });
  return b;
}
const row = (l, v, cls, sub, k) => `<div class="${k || 'row'}"><div>${l}${sub ? `<div class="mute">${sub}</div>` : ''}</div><div class="big ${cls || ''}">${v}</div></div>`;
const stat = (l, v, cls, sub) => row(l, v, cls, sub, 'stat');
const MESES = Array.from({ length: 12 }, (_, i) => { const n = new Date(2026, i, 1).toLocaleString('es-AR', { month: 'long' }); return n[0].toUpperCase() + n.slice(1); });
const neto = m => INGS.includes(m.type) || m.type === 'reintegro' || m.type === 'venta'
  ? (m.ars || 0)
  : m.type === 'gasto' || m.type === 'compra'
    ? -(m.ars || 0)
    : m.type === 'ajuste' && m.ars
      ? (m.to ? m.ars : -m.ars)
      : 0;
const netoUsd = m => m.type === 'compra' || INGS.includes(m.type) || m.type === 'reintegro'
  ? (m.usd || 0)
  : m.type === 'venta' || m.type === 'gasto'
    ? -(m.usd || 0)
    : m.type === 'ajuste' && m.usd
      ? (m.to ? m.usd : -m.usd)
      : 0;
const cierre = ym => S.mov.filter(m => m.ts.slice(0, 7) <= ym).reduce((a, m) => a + neto(m), 0);
const apertura = ym => S.mov.filter(m => m.ts.slice(0, 7) < ym).reduce((a, m) => a + neto(m), 0);
const sum = (t, k, l) => l.filter(m => m.type === t).reduce((a, m) => a + (m[k] || 0), 0);
function shiftMes(n) {
  const [y, m] = ($('mes').value || nowLocal().slice(0, 7)).split('-').map(Number), d = new Date(y, m - 1 + n, 1);
  $('mes').value = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); render();
}

function render() {
  const b = balances(S.mov), virt = VIRT.reduce((a, k) => a + b[k], 0);
  $('saldos').innerHTML =
    stat('Efectivo ARS', money(b.efec, 'ARS'), 'ars' + (b.efec < 0 ? ' neg' : '')) +
    `<button type="button" class="stat tap" data-wal aria-haspopup="dialog"><span>Banco / virtual ARS <span class="mute">›</span></span><span class="big ars${virt < 0 ? ' neg' : ''}">${money(virt, 'ARS')}</span></button>` +
    stat('Dólares en efectivo', money(b.usd, 'USD'), 'usd' + (b.usd < 0 ? ' neg' : '')) +
    stat('Total en pesos', money(b.efec + virt, 'ARS'), '');
  $('wtot').textContent = money(virt, 'ARS');
  $('wlist').innerHTML = VIRT.map(k => `<div class="wal">${accIco(k)}<span>${ACC[k].name}</span><b${b[k] < 0 ? ' class="neg"' : ''}>${money(b[k], 'ARS')}</b></div>`).join('');

  if (!$('mes').value) $('mes').value = nowLocal().slice(0, 7);
  const mes = $('mes').value, ms = S.mov.filter(m => m.ts.startsWith(mes));
  const ing = INGS.reduce((a, t) => a + sum(t, 'ars', ms), 0);
  const gas = sum('gasto', 'ars', ms) - sum('reintegro', 'ars', ms);
  const cambiado = sum('compra', 'ars', ms) - sum('venta', 'ars', ms), usdNeto = sum('compra', 'usd', ms) - sum('venta', 'usd', ms);
  const aju = ms.filter(m => m.type === 'ajuste' && m.ars).reduce((a, m) => a + (m.to ? m.ars : -m.ars), 0);
  const usdDir = ms.filter(m => m.type !== 'compra' && m.type !== 'venta' && m.usd).reduce((a, m) => a + netoUsd(m), 0);
  const hasUsdDir = ms.some(m => m.type !== 'compra' && m.type !== 'venta' && m.usd);
  const ape = apertura(mes), cie = ape + ing - gas - cambiado + aju;
  const bc = {};
  ms.forEach(m => {
    if (m.type === 'gasto' && m.ars) bc[m.cat] = (bc[m.cat] || 0) + m.ars;
    if (m.type === 'reintegro' && m.ars && m.cat) bc[m.cat] = (bc[m.cat] || 0) - m.ars;
  });
  const cs = Object.entries(bc).filter(([, v]) => v > 0).sort((a, c) => c[1] - a[1]);
  const totalCat = cs.reduce((a, [, v]) => a + v, 0);
  $('resumen').innerHTML =
    row('Saldo que traías', money(ape, 'ARS'), ape < 0 ? 'neg' : '', 'Lo que quedó de los meses anteriores') +
    row('Ingresos', money(ing, 'ARS')) +
    row('Gastado', money(gas, 'ARS'), gas < 0 ? 'ars' : 'neg') +
    row('Cambié a USD', money(cambiado, 'ARS'), 'usd', 'Neto: ' + money(usdNeto, 'USD')) +
    (hasUsdDir ? row('Movimientos en USD', (usdDir > 0 ? '+' : '') + money(usdDir, 'USD'), usdDir < 0 ? 'neg' : 'usd', 'Ingresos, gastos o ajustes directo en USD') : '') +
    row('Te queda para gastar', money(cie, 'ARS'), cie < 0 ? 'neg' : 'ars', 'Pasa al mes siguiente', 'row fin') +
    (cs.length ? '<h3 class="sub">A dónde fue la plata</h3>' + cs.map(([c, v]) => { const p = totalCat > 0 ? Math.round(v / totalCat * 100) : 0; return `<div class="cat"><div class="ch"><span>${esc(c)} <span class="mute">${p}%</span></span><b>${money(v, 'ARS')}</b></div><div class="track"><i style="width:${p}%"></i></div></div>`; }).join('') : '');

  if ($('lfilt')) $('lfilt').innerHTML = FILTS.map(([k, l]) => `<button type="button" data-filt="${k}" aria-pressed="${k === listFilt}">${l}</button>`).join('');
  const flt = listFilt === 'all' ? ms : ms.filter(m => T[m.type] && T[m.type].group === listFilt);
  const lst = flt.slice().sort((a, c) => c.ts.localeCompare(a.ts));
  $('lista').innerHTML = lst.length ? lst.map(m => {
    const f = new Date(m.ts).toLocaleString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    let d = '', amt = '', cls = '';
    if (INGS.includes(m.type)) {
      d = (m.ars ? 'Entró a ' + accTag(m.to) : 'Dólares en efectivo') + (m.note ? ' · ' + esc(m.note) : '');
      amt = '+' + (m.ars ? money(m.ars, 'ARS') : money(m.usd, 'USD'));
      cls = m.ars ? 'ars' : 'usd';
    } else if (m.type === 'reintegro') {
      d = (m.cat ? esc(m.cat) + ' · ' : '') + (m.note ? esc(m.note) + ' · ' : '') + (m.ars ? 'Entró a ' + accTag(m.to) : 'Dólares en efectivo');
      amt = '+' + (m.ars ? money(m.ars, 'ARS') : money(m.usd, 'USD'));
      cls = m.ars ? 'ars' : 'usd';
    } else if (m.type === 'gasto') {
      d = esc(m.cat) + (m.note ? ' · ' + esc(m.note) : '') + ' · ' + (m.ars ? accTag(m.from) : 'Dólares en efectivo');
      amt = '-' + (m.ars ? money(m.ars, 'ARS') : money(m.usd, 'USD'));
      cls = 'neg';
    } else if (m.type === 'mover') {
      d = accTag(m.from) + ' a ' + accTag(m.to);
      amt = money(m.ars, 'ARS');
    } else if (m.type === 'ajuste') {
      const add = !!m.to, target = m.to || m.from;
      d = (target === 'usd' ? 'Dólares en efectivo' : accTag(target)) + (m.note ? ' · ' + esc(m.note) : '');
      amt = (add ? '+' : '-') + (m.ars ? money(m.ars, 'ARS') : money(m.usd, 'USD'));
      cls = add ? (m.ars ? 'ars' : 'usd') : 'neg';
    } else if (m.type === 'compra') {
      d = 'Di ' + money(m.ars, 'ARS') + ' a ' + money(m.ars / m.usd, 'ARS') + ' c/u · ' + accTag(m.from);
      amt = '+' + money(m.usd, 'USD');
      cls = 'usd';
    } else if (m.type === 'venta') {
      d = 'Recibí ' + money(m.ars, 'ARS') + ' a ' + money(m.ars / m.usd, 'ARS') + ' c/u · ' + accTag(m.to);
      amt = '-' + money(m.usd, 'USD');
      cls = 'usd';
    }
    const title = T[m.type] ? T[m.type].name : esc(m.type);
    return `<div class="mov"><div><strong>${title}</strong><small>${f} · ${d}${m.sync ? '' : ' · <span class="neg">Sin guardar</span>'}</small></div><div class="${cls}" style="font-weight:600">${amt}</div><button class="x" data-edit="${m.id}" aria-label="Editar movimiento">✎</button><button class="x" data-del="${m.id}" aria-label="Borrar movimiento">×</button></div>`;
  }).join('') : `<p class="mute" style="margin:0">${ms.length ? 'No hay movimientos de este tipo este mes.' : 'No hay movimientos este mes. Cargá el primero.'}</p>`;

  const y = mes.slice(0, 4), nowYM = nowLocal().slice(0, 7);
  const ys = MESES.map((n, i) => {
    const ym = y + '-' + String(i + 1).padStart(2, '0'), l = S.mov.filter(m => m.ts.startsWith(ym));
    return {
      ym, n, has: l.length > 0,
      i: INGS.reduce((a, t) => a + sum(t, 'ars', l), 0),
      g: sum('gasto', 'ars', l) - sum('reintegro', 'ars', l),
      u: l.reduce((a, m) => a + netoUsd(m), 0),
      c: cierre(ym)
    };
  });
  const TT = ys.reduce((a, x) => ({ i: a.i + x.i, g: a.g + x.g, u: a.u + x.u }), { i: 0, g: 0, u: 0 });
  renderSubs();
  $('anual').innerHTML = `<div class="yhead"><button class="ghost" data-y="-1" aria-label="Año anterior">‹</button><strong>${y}</strong><button class="ghost" data-y="1" aria-label="Año siguiente">›</button></div><div class="tbl"><table><thead><tr><th>Mes</th><th>Ingresos</th><th>Gastos</th><th>Ahorré</th><th>USD netos</th><th>Saldo al cierre</th></tr></thead><tbody>${ys.map(x => `<tr${x.ym === mes ? ' class="sel"' : ''}><td><button class="lk" data-m="${x.ym}">${x.n}</button></td><td>${x.has ? money(x.i, 'ARS') : '—'}</td><td>${x.has ? money(x.g, 'ARS') : '—'}</td><td>${x.has ? money(x.i - x.g, 'ARS') : '—'}</td><td>${x.has ? money(x.u, 'USD') : '—'}</td><td>${x.has || x.ym <= nowYM ? money(x.c, 'ARS') : '—'}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total ${y}</td><td>${money(TT.i, 'ARS')}</td><td>${money(TT.g, 'ARS')}</td><td>${money(TT.i - TT.g, 'ARS')}</td><td>${money(TT.u, 'USD')}</td><td></td></tr></tfoot></table></div>`;
}
/* ---- suscripciones (solo para tenerlas presentes; no generan movimientos) ---- */
const SUBC = { spotify: '#1db954', claude: '#c96442', gemini: '#4285f4', chatgpt: '#10a37f', rappi: '#ff441f', netflix: '#e50914', youtube: '#ff0033', disney: '#113ccf', max: '#5822b4', hbo: '#5822b4', prime: '#00a8e1', amazon: '#00a8e1', icloud: '#3693f3', google: '#4285f4', xbox: '#107c10', playstation: '#0070d1' };
const subColor = n => {
  const k = n.toLowerCase(), f = Object.keys(SUBC).find(x => k.includes(x));
  if (f) return SUBC[f];
  let h = 0; for (const c of k) h = (h * 31 + c.charCodeAt(0)) % 360;
  return 'hsl(' + h + ' 55% 42%)';
};
function nextPay(s) {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const at = (y, m) => new Date(y, m, Math.min(s.day, new Date(y, m + 1, 0).getDate()));
  let d = s.freq === 'anual' ? at(t.getFullYear(), s.mon) : at(t.getFullYear(), t.getMonth());
  if (d < t) d = s.freq === 'anual' ? at(t.getFullYear() + 1, s.mon) : at(t.getFullYear(), t.getMonth() + 1);
  return { d, n: Math.round((d - t) / 864e5) };
}
function renderSubs() {
  const l = (S.subs || []).map(s => Object.assign({ s }, nextPay(s))).sort((a, c) => a.d - c.d);
  const mensual = l.reduce((a, x) => a + (x.s.freq === 'anual' ? x.s.ars / 12 : x.s.ars), 0);
  $('subs').innerHTML = l.length ? l.map(({ s, d, n }) => {
    const when = n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : 'En ' + n + ' días';
    return `<div class="srow"><span class="ico" aria-hidden="true" style="background:${subColor(s.name)};color:#fff">${esc(s.name.trim()[0].toUpperCase())}</span><div><strong>${esc(s.name)}</strong><small><span${n <= 3 ? ' class="soon"' : ''}>${when}</span> · ${d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}${s.freq === 'anual' ? ' · anual' : ''}</small></div><b>${money(s.ars, 'ARS')}</b><button class="x" type="button" data-sedit="${esc(s.id)}" aria-label="Editar ${esc(s.name)}">✎</button></div>`;
  }).join('') + row('Por mes, aprox.', money(mensual, 'ARS'), '', l.some(x => x.s.freq === 'anual') ? 'Las anuales cuentan dividido 12' : '', 'row fin')
    : '<p class="mute" style="margin:0">Todavía no cargaste suscripciones. Tocá ＋ Agregar.</p>';
}
let subEdit = null;
$('smon').innerHTML = MESES.map((n, i) => `<option value="${i}">${n}</option>`).join('');
function openSub(s) {
  subEdit = s ? s.id : null;
  $('stitle').textContent = s ? 'Editar suscripción' : 'Nueva suscripción';
  $('sname').value = s ? s.name : '';
  $('sars').value = s ? fmtAmount(String(s.ars).replace('.', ',')) : '';
  $('sfreq').value = s ? s.freq : 'mensual';
  $('sday').value = s ? s.day : '';
  $('smon').value = s && s.freq === 'anual' ? s.mon : new Date().getMonth();
  $('smonw').hidden = $('sfreq').value !== 'anual';
  $('sdel').hidden = !s;
  $('sdlg').showModal();
}
$('sadd').onclick = () => openSub();
$('subs').onclick = e => { const b = e.target.closest('[data-sedit]'); if (b) openSub((S.subs || []).find(s => s.id === b.dataset.sedit)); };
$('sfreq').onchange = () => { $('smonw').hidden = $('sfreq').value !== 'anual'; };
$('sf').addEventListener('input', e => { if (e.target.dataset.money !== undefined) liveMoney(e.target); });
$('sdlg').onclick = e => { if (e.target === $('sdlg') || e.target.closest('#sclose')) $('sdlg').close(); };
$('sf').onsubmit = e => {
  e.preventDefault();
  const name = $('sname').value.trim(), ars = parseAmount($('sars').value), day = +$('sday').value;
  if (!name) { alert('Escribí el nombre.'); return; }
  if (!(ars > 0)) { alert('Ingresá un monto mayor a 0.'); return; }
  if (!Number.isInteger(day) || day < 1 || day > 31) { alert('El día tiene que ser del 1 al 31.'); return; }
  const s = { id: subEdit || 's' + Date.now() + Math.random().toString(36).slice(2, 6), name, ars, freq: $('sfreq').value, day };
  if (s.freq === 'anual') s.mon = +$('smon').value;
  const l = (S.subs || []).filter(x => x.id !== s.id);
  S.subs = l.concat(s);
  $('sdlg').close(); renderSubs();
  if (typeof saveSubs === 'function') saveSubs();
};
$('sdel').onclick = () => {
  if (!confirm('¿Borrar esta suscripción?')) return;
  S.subs = (S.subs || []).filter(x => x.id !== subEdit);
  $('sdlg').close(); renderSubs();
  if (typeof saveSubs === 'function') saveSubs();
};

$('saldos').onclick = e => { if (e.target.closest('[data-wal]')) $('wdlg').showModal(); };
if ($('lfilt')) $('lfilt').onclick = e => { const b = e.target.closest('[data-filt]'); if (b) { listFilt = b.dataset.filt; render(); } };
$('wdlg').onclick = e => { if (e.target === $('wdlg') || e.target.closest('#wclose')) $('wdlg').close(); };
$('mes').onchange = render;
$('mp').onclick = () => shiftMes(-1);
$('mn').onclick = () => shiftMes(1);
$('anual').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.y) shiftMes(+b.dataset.y * 12);
  if (b.dataset.m) { $('mes').value = b.dataset.m; render(); $('mes').scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'center' }); }
};
$('lista').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.del && confirm('¿Borrar este movimiento?')) {
    const id = b.dataset.del;
    if (editId === id) editId = null;
    S.mov = S.mov.filter(m => m.id !== id);
    renderForm(); render();
    if (typeof deleteMovement === 'function') deleteMovement(id);
  }
  if (b.dataset.edit) { const m = S.mov.find(x => x.id === b.dataset.edit); if (!m) return; editId = m.id; tipo = T[m.type] ? m.type : 'sueldo'; moneda = m.usd && !m.ars ? 'USD' : 'ARS'; adjDir = m.from ? 'sub' : 'add'; renderForm(m); $('f').scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'center' }); }
};

$('exp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ mov: S.mov.map(({ sync, ...m }) => m), cats: S.cats, subs: S.subs })], { type: 'application/json' })); a.download = 'finanzas-' + nowLocal().slice(0, 10) + '.json'; a.click(); };
$('impb').onclick = () => $('imp').click();
$('imp').onchange = async e => {
  try {
    const d = JSON.parse(await e.target.files[0].text());
    if (!Array.isArray(d.mov)) throw 0;
    if (confirm('Esto reemplaza tus datos actuales en Supabase. ¿Seguir?')) {
      const old = S.mov.map(m => m.id);
      S = { mov: d.mov.map(({ sync, ...m }) => m), cats: d.cats, del: S.del, subs: Array.isArray(d.subs) ? d.subs : S.subs };
      if (!S.cats) delete S.cats;
      const delIds = old.filter(id => !S.mov.some(m => m.id === id));
      editId = null; renderForm(); render();
      if (typeof replaceAllCloud === 'function') replaceAllCloud(delIds);
    }
  } catch (x) { alert('El archivo no es válido.'); }
};

$('mes').value = nowLocal().slice(0, 7);