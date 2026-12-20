/* sync.js: login obligatorio con Supabase y sincronización directa en la nube.
   Se carga DESPUÉS de script.js (usa sus variables: S, render, renderForm, esc, editId). */

const SB_URL = 'https://dfpajyofaogjjhdjljqs.supabase.co';
const SB_KEY = 'sb_publishable_wFk4k13ayy1HsjIMxoSJEQ_5-hHSh6j';
const AUTH_KEY = 'finanzas.auth';
const NET_MS = 20000, RETRY_MS = 20000; /* corte de un pedido colgado / espera antes de reintentar */
let sess = null;
try { sess = JSON.parse(localStorage.getItem(AUTH_KEY)); } catch (e) {}
if (!sess || !sess.access_token || !sess.user) sess = null;
const saveSess = s => { sess = s; try { s ? localStorage.setItem(AUTH_KEY, JSON.stringify(s)) : localStorage.removeItem(AUTH_KEY); } catch (e) {} };

const timeStr = () => new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

async function authReq(grant, body) {
  const r = await fetch(SB_URL + '/auth/v1/token?grant_type=' + grant, {
    method: 'POST',
    headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(NET_MS)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error_description || j.msg || j.message || 'Error de acceso'), { status: r.status });
  saveSess({
    access_token: j.access_token,
    refresh_token: j.refresh_token,
    expires_at: Math.floor(Date.now() / 1000) + (j.expires_in || 3600),
    user: j.user ? { id: j.user.id, email: j.user.email } : sess.user
  });
}

const login = (email, password) => authReq('password', { email, password });

async function token() {
  if (!sess) throw Object.assign(new Error('Sin sesión'), { status: 401 });
  if (sess.expires_at - 60 < Date.now() / 1000) {
    try { await authReq('refresh_token', { refresh_token: sess.refresh_token }); }
    catch (e) { if ([400, 401, 403].includes(e.status)) { saveSess(null); e.expired = true; } throw e; }
  }
  return sess.access_token;
}

async function rest(path, o = {}) {
  const t = await token();
  const r = await fetch(SB_URL + '/rest/v1/' + path, {
    method: o.method || 'GET',
    headers: Object.assign(
      { apikey: SB_KEY, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
      o.prefer ? { Prefer: o.prefer } : {}
    ),
    body: o.body ? JSON.stringify(o.body) : undefined,
    signal: AbortSignal.timeout(NET_MS)
  });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw Object.assign(new Error(j.message || ('Error ' + r.status)), { status: r.status });
  }
  return r.status === 204 ? null : r.json().catch(() => null);
}

/* local -> tabla: type=tipo, from=origen, to=destino, note=nota */
const toRow = (m, uid) => ({
  user_id: uid,
  id: m.id,
  tipo: m.type,
  ts: String(m.ts).slice(0, 16),
  ars: m.ars ?? null,
  usd: m.usd ?? null,
  origen: m.from ?? null,
  destino: m.to ?? null,
  cat: m.cat ?? null,
  nota: m.note || null
});

const fromRow = r => {
  const m = { id: r.id, type: r.tipo, ts: r.ts, sync: true };
  if (r.ars != null) m.ars = +r.ars;
  if (r.usd != null) m.usd = +r.usd;
  if (r.origen) m.from = r.origen;
  if (r.destino) m.to = r.destino;
  if (r.cat) m.cat = r.cat;
  if (r.nota) m.note = r.nota;
  return m;
};

let syncing = false, again = false, statusTxt = 'Conectado a Supabase';
let deferredPrompt = null;
let loaded = false;      /* ya se bajaron los datos al menos una vez */
let catsPend = false;    /* hay categorías sin subir */
let subsPend = false;    /* hay suscripciones sin subir */
let retryT = null;

const pendCount = () => S.mov.filter(m => !m.sync).length + (S.del || []).length + (catsPend ? 1 : 0) + (subsPend ? 1 : 0);

function setStatus(t) {
  statusTxt = t;
  const el = $('sstat');
  if (el) el.textContent = t;
}

function showGate(loading = false, err = '', retry = false) {
  $('wdlg').close();
  $('sdlg').close();
  $('app').hidden = true;
  $('login-gate').hidden = false;
  $('gate-loading').hidden = !loading;
  $('gate-retry').hidden = !retry;
  $('lf').hidden = loading || retry;
  $('lbtn').disabled = false;
  $('lerr').textContent = err;
}

function showApp() {
  $('login-gate').hidden = true;
  $('app').hidden = false;
  renderCuenta();
  if (!editId) renderForm();
  render();
}

/* Los cambios solo se anotan como pendientes; syncNow es el único que escribe en la nube,
   de a una pasada por vez, así no se pisan entre ellos. */
function saveMovement(m, newCat) {
  if (newCat) catsPend = true;
  syncNow();
}

function deleteMovement(id) {
  S.del = (S.del || []).concat(id);
  syncNow();
}

function saveSubs() {
  subsPend = true;
  syncNow();
}

function replaceAllCloud(delIds) {
  const ids = new Set(S.mov.map(m => m.id));
  S.del = [...new Set((S.del || []).concat(delIds))].filter(id => !ids.has(id));
  catsPend = Array.isArray(S.cats) && S.cats.length > 0;
  subsPend = true;
  syncNow();
}

/* actualiza solo el selector de categorías, sin borrar lo que se esté escribiendo */
function refreshCats() {
  const c = $('cat');
  if (!c) return;
  const v = c.value;
  c.innerHTML = catOpts(v === '__new' ? '' : v);
  c.value = v;
}

async function syncNow() {
  if (!sess) return;
  if (syncing) { again = true; return; }
  clearTimeout(retryT);
  syncing = true;
  if (!loaded) showGate(true);
  setStatus(pendCount() ? 'Guardando en Supabase…' : 'Sincronizando…');
  try {
    if (navigator.onLine === false) throw new Error('sin conexión');
    const uid = sess.user.id;
    for (const id of [...(S.del || [])]) {
      await rest('movimientos?user_id=eq.' + uid + '&id=eq.' + encodeURIComponent(id), { method: 'DELETE' });
      S.del = (S.del || []).filter(x => x !== id);
    }
    const pend = S.mov.filter(m => !m.sync);
    for (let i = 0; i < pend.length; i += 200) {
      const chunk = pend.slice(i, i + 200);
      await rest('movimientos?on_conflict=user_id,id', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: chunk.map(m => toRow(m, uid))
      });
      chunk.forEach(m => { m.sync = true; });
    }
    if (catsPend) {
      catsPend = false;
      try {
        await rest('ajustes?on_conflict=user_id', {
          method: 'POST',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: { user_id: uid, categorias: S.cats }
        });
      } catch (e) { if (sess || e.expired) catsPend = true; throw e; }
    }
    if (subsPend) {
      subsPend = false;
      try {
        await rest('ajustes?on_conflict=user_id', {
          method: 'POST',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: { user_id: uid, suscripciones: S.subs || [] }
        });
      } catch (e) { if (sess || e.expired) subsPend = true; throw e; }
    }
    const cloud = [];
    for (let off = 0; ; off += 1000) {
      const rows = await rest('movimientos?select=*&order=ts.asc,id.asc&limit=1000&offset=' + off);
      cloud.push(...rows);
      if (rows.length < 1000) break;
    }
    const aj = await rest('ajustes?select=categorias,suscripciones');
    if (!Array.isArray(aj)) throw new Error('respuesta incompleta');
    if (!sess || sess.user.id !== uid) return; /* se cerró la sesión mientras bajaba */

    /* lo cargado, editado o borrado mientras bajaba le gana a lo que vino de la nube */
    const local = S.mov.filter(m => !m.sync);
    const skip = new Set(local.map(m => m.id).concat(S.del || []));
    S.mov = cloud.filter(r => !skip.has(r.id)).map(fromRow).concat(local);

    if (!catsPend) {
      const cl = aj[0] && Array.isArray(aj[0].categorias) ? aj[0].categorias : [];
      const before = JSON.stringify(S.cats);
      if (cl.length) S.cats = cl;
      else delete S.cats;
      if (JSON.stringify(S.cats) !== before) refreshCats();
    }

    if (!subsPend) S.subs = aj[0] && Array.isArray(aj[0].suscripciones) ? aj[0].suscripciones : [];

    loaded = true;
    setStatus('Sincronizado · ' + timeStr());
    if ($('app').hidden) showApp();
    else render();
  } catch (e) {
    if (!sess) {
      if (e.expired) showGate(false, 'Tu sesión venció. Volvé a iniciar sesión.');
      return;
    }
    const why = e.status ? e.message : 'sin conexión';
    const n = pendCount();
    setStatus(n
      ? 'Sin guardar: ' + n + (n === 1 ? ' cambio' : ' cambios') + ' (' + why + '). No cierres la app, se reintenta solo.'
      : 'No se pudo sincronizar (' + why + '). Se reintenta solo.');
    if (!loaded) showGate(false, '', true);
    else if ($('app').hidden) showApp();
    else render();
    retryT = setTimeout(syncNow, RETRY_MS);
  } finally {
    syncing = false;
    if (again) { again = false; syncNow(); }
  }
}

function renderCuenta() {
  if (!sess) return;
  const instBtn = deferredPrompt ? '<button class="ghost" type="button" data-act="inst">Instalar app</button>' : '';
  $('cuenta').innerHTML = `<div class="acct"><div style="flex:1 1 200px"><strong>${esc(sess.user.email)}</strong><div class="mute" id="sstat" role="status" aria-live="polite">${esc(statusTxt)}</div></div>${instBtn}<button type="button" data-act="sync">Sincronizar</button><button class="ghost" type="button" data-act="out">Salir</button></div>`;
}

$('lf').onsubmit = async e => {
  e.preventDefault();
  $('lbtn').disabled = true;
  $('lerr').textContent = '';
  try {
    await login($('lmail').value.trim(), $('lpass').value);
    $('lpass').value = '';
    showGate(true);
    syncNow();
  } catch (x) {
    $('lerr').textContent = x.status === 400 ? 'Mail o contraseña incorrectos.' : 'No pude conectar. Revisá tu internet.';
    $('lbtn').disabled = false;
  }
};

$('cuenta').onclick = async e => {
  const b = e.target.closest('button');
  if (!b || !b.dataset.act) return;
  if (b.dataset.act === 'sync') syncNow();
  if (b.dataset.act === 'out') logout();
  if (b.dataset.act === 'inst' && deferredPrompt) {
    deferredPrompt.prompt();
    await deferredPrompt.userChoice.catch(() => {});
    deferredPrompt = null;
    renderCuenta();
  }
};

function logout() {
  if (pendCount()) {
    if (!confirm('Hay cambios que todavía no se guardaron en Supabase. ¿Salir igual?')) return;
  }
  fetch(SB_URL + '/auth/v1/logout', {
    method: 'POST',
    headers: { apikey: SB_KEY, Authorization: 'Bearer ' + sess.access_token }
  }).catch(() => {});
  saveSess(null);
  S = { mov: [] };
  loaded = catsPend = subsPend = again = false;
  clearTimeout(retryT);
  editId = null;
  statusTxt = 'Conectado a Supabase';
  showGate(false);
}

addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredPrompt = e;
  renderCuenta();
});
addEventListener('appinstalled', () => {
  deferredPrompt = null;
  renderCuenta();
});

$('gretry').onclick = syncNow;

/* los pendientes viven solo en memoria: avisar antes de cerrar o recargar */
addEventListener('beforeunload', e => { if (pendCount()) { e.preventDefault(); e.returnValue = ''; } });

addEventListener('online', () => { if (sess) syncNow(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && sess) syncNow(); });

if (sess) syncNow();
else showGate(false);
