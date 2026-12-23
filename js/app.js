{
const $ = i => document.getElementById(i), ta = $('code'), PAL = ['#ff4f45', '#16c79a', '#2b8cff', '#ff9416', '#ff66a8', '#25c4e8'], NEU = "#8ea2c9";
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), md = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
const view = window.THREE ? makeView($('stage'), $('tags'), $('pop'), () => innerWidth < 680 && document.activeElement === ta ? [$('say').offsetHeight + 8, 6, 0] : [$('say').offsetHeight + $('say').offsetTop, $('dock').offsetHeight + 14, $('say').offsetLeft], o => link(o, true)) : null;
const wide = matchMedia('(min-width:1000px)');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const fmtN = v => typeof v === 'number' ? (Number.isInteger(v) ? v : +v.toFixed(2)).toLocaleString('es-MX') : v == null ? 'NULL' : String(v);
// tus tablas: se guardan solo en este navegador
const mine = SETS.find(x => x.id === 'mio'); let csv = [];
const addT = t => { TABLES[t.name] = { cols: t.cols, rows: t.rows }; if (!mine.t.includes(t.name)) mine.t.push(t.name); };
const setCsv = l => { mine.t.splice(0).forEach(n => delete TABLES[n]); csv = (Array.isArray(l) ? l : []).filter(t => t && /^[a-z_][a-z0-9_]*$/.test(t.name) && !TABLES[t.name] && Array.isArray(t.cols) && t.cols.every(c => /^[a-z_][a-z0-9_]*$/.test(c)) && Array.isArray(t.rows)); csv.forEach(addT); };
const keepCsv = () => { try { localStorage.setItem('bloques_csv', JSON.stringify(csv)); return true; } catch (e) { return false; } };
try { setCsv(JSON.parse(localStorage.getItem('bloques_csv') || '[]')); } catch (e) {}
let st = { lang: 'sql', ex: { sql: 0, python: 0 }, code: {}, v: 2, tab: 'res', set: 'ventas', view: 'todo' }, R = null, ix = 0, timer = 0, wait = 0, settle = 0, seen = null, seenC = '';
// cada ejemplo arranca con lo mínimo para que haya algo en escena; lo demás lo escribe la persona sobre la guía gris
const goal = () => EX[st.lang][st.ex[st.lang]][1], seed = (l, i) => { const L = EX[l][i][1].split('\n'), n = l === 'sql' ? L.findIndex(x => (/^WITH/.test(L[0]) ? /^\s*FROM/ : /^FROM/).test(x)) + 1 : 1, m = l === 'sql' && !/^(SELECT|WITH)/.test(L[0]); if (m) return L[0] + '\n'; return l === 'sql' && n >= L.length ? 'SELECT ' : L.slice(0, n).join('\n') + '\n'; };
const ghost = () => { const g = goal(), v = ta.value, eq = st.lang === 'sql' ? g.slice(0, v.length).toLowerCase() === v.toLowerCase() : g.startsWith(v); return eq ? g.slice(v.length) : ''; };
for (const l in EX) st.code[l] = seed(l, 0);
// un estado guardado por una versión anterior (o dañado) se completa antes de usarlo
const fix = s => {
  if (!s || typeof s !== 'object' || !s.code || !s.ex) return st;
  const o = { lang: EX[s.lang] ? s.lang : 'sql', ex: {}, code: {}, v: 2, tab: s.tab === 'res' || SETS.some(x => x.id === s.tab) ? s.tab : 'res', set: SETS.some(x => x.id === s.set) ? s.set : 'ventas', view: ['todo', 'd3', 'tablas'].includes(s.view) ? s.view : 'todo' };
  for (const l in EX) { let i = (+s.ex[l] || 0) + (!s.v && l === 'sql' ? 1 : 0); if (!EX[l][i]) i = 0; o.ex[l] = i; o.code[l] = typeof s.code[l] !== 'string' || (!s.v && s.code[l] === EX[l][i][1]) ? seed(l, i) : s.code[l]; }
  return o;
};
try { st = fix(JSON.parse(localStorage.getItem('bloques') || 'null')); } catch (e) {}
const save = () => { try { localStorage.setItem('bloques', JSON.stringify(st)); } catch (e) {} };

// ---------- SQL: de etapa a bloques ----------
let colorOf = new Map(), idCol = new Map(), curQ = null;
const colName = (sc, i) => sc[i]?.n;
function sqlScene(f) {
  const blocks = [], labels = [], raw = !!f.rows, sc = f.schema || [];
  const Q = f.q, fr0 = Q !== curQ; curQ = Q;
  const lastS = Q.frames.filter(x => x.schema).pop()?.schema || [];
  let mc = Q.aggCol != null && Q.aggCol < sc.length && f.name !== 'SELECT' ? Q.aggCol : sc.findIndex(s => SQLLab.PREF.includes(s.n));
  const sm = Q.aggCol == null && Q.frames.find(x => x.name === 'SELECT')?.metric; if (sm && sc.some(q => q.n === sm)) mc = sc.findIndex(q => q.n === sm); // la altura usa la columna elegida desde el principio
  const rowsAll = raw ? f.rows : f.units.flatMap(u => u.rows || []);
  const isNum = i => rowsAll.some(r => typeof r.v[i] === 'number');
  if (mc < 0 || !isNum(mc)) { mc = -1; sc.forEach((s, i) => { if (mc < 0 && !/(^|_)id$/.test(s.n) && isNum(i)) mc = i; }); }
  let kc = Q.colorKey; if (kc == null) kc = lastS.findIndex((s, i) => { const all = Q.frames.flatMap(x => x.rows || []).map(r => r.v[i]).filter(x => x !== undefined), d = new Set(all); return typeof [...d][0] === 'string' && d.size > 1 && d.size <= 6 && !d.has(null); });
  if (fr0 || !colorOf.size) { colorOf = new Map(); idCol = new Map(); Q.frames.flatMap(x => x.rows || x.units.flatMap(u => u.rows || [])).forEach(r => { const v = r.v[kc]; if (v != null && !colorOf.has(v)) colorOf.set(v, 0); }); [...colorOf.keys()].sort((a, b) => a > b ? 1 : -1).forEach((v, i) => colorOf.set(v, PAL[i % PAL.length])); }
  const tint = r => { const c = kc >= 0 && r.v[kc] != null ? colorOf.get(r.v[kc]) || NEU : NEU; idCol.set(r.id, c); return c; };
  const tip = r => sc.map((s, i) => `${sc.some((q, j) => j !== i && q.n === s.n) ? s.t + '.' : ''}${s.n}: ${r.v[i] ?? 'NULL'}`).join('\n');
  const units = raw ? f.rows.map(r => ({ ids: [r.id], rows: [r], out: r.out, cap: r.cap, why: r.why, val: r.v[mc], label: '' })) : f.units.map(u => 'val' in u ? u : { ...u, val: null });
  const sum = u => { const v = (u.rows || []).map(r => Math.abs(+r.v[mc] || 0)); return v.reduce((a, b) => a + b, 0); };
  const big = u => 'row' in u ? Math.abs(+u.val || 0) : u.ids.length > 1 || !raw ? sum(u) : Math.abs(+u.val || 0);
  const tower = !raw && (Q.keyLabels || f.grouped || units.some(u => u.ids.length > 1)), max = Math.max(...units.map(big), 1e-9), top = tower ? 5 : 2.3;
  const wl = f.lanes ? Math.max(...units.map(u => u.pos)) : 0, N = units.length, line = f.line_up && N <= 24, cols = tower ? (N <= 8 ? N : Math.ceil(Math.sqrt(N * 2))) : line ? N : Math.ceil(Math.sqrt(N * Math.max(1.9, Math.min(5, (view?.aspect() || 1.6) * 1.5)))), gx = tower ? 1.75 : 1.25, gz = tower ? 1.9 : 1.75;
  const metric = 'cols' in f ? f.metric : colName(sc, mc);
  // con latitud y longitud, cada bloque va en su lugar del mapa; los que se encimarían se separan un poco
  const la = sc.findIndex(s => s.n === 'lat'), lo = sc.findIndex(s => s.n === 'lon'), geo = la >= 0 && lo >= 0 && !tower && !f.line_up, ct = geo ? sc.findIndex(s => s.n === 'ciudad') : -1;
  if (geo && !Q.geo) { const pt = Q.frames.find(q => q.rows && q.schema === sc || q.rows && q.schema.some(s => s.n === 'lat')).rows.filter(q => typeof q.v[la] === 'number' && typeof q.v[lo] === 'number').map(q => ({ id: q.id, x: (q.v[lo] + 50) * .115, z: -(q.v[la] - 3) * .115 })); for (let k = 0; k < 80; k++) pt.forEach((a, i) => pt.slice(i + 1).forEach(b => { let dx = a.x - b.x || .01, dz = a.z - b.z || .01; const d = Math.hypot(dx, dz), m = (1.3 - d) / 2; if (m > 0) { dx *= m / d; dz *= m / d; a.x += dx; a.z += dz; b.x -= dx; b.z -= dz; } })); Q.geo = new Map(pt.map(q => [q.id, q])); }
  units.forEach((u, i) => {
    const gp = geo && Q.geo.get(u.ids[0]), x = f.lanes ? (u.pos - wl / 2) * gx : gp ? gp.x : (i % cols - (cols - 1) / 2) * gx, z = f.lanes ? u.lane * gz : gp ? gp.z : Math.floor(i / cols) * gz + (geo ? 8 : 0); let y = 0; const n = u.ids.length, flat = u.out;
    const same = 'row' in u;
    u.ids.forEach((id, j) => {
      const r = u.rows?.find(q => q.id === id), v = u.val; let h = 'row' in u ? (u.val == null ? .45 : Math.abs(u.val) / max * top) / n : (Math.abs(+r?.v[mc] || 0) / max) * top;
      if (same && n > 1 && r && u.val != null && Math.abs(sum(u) - Math.abs(u.val)) < 1e-6 && sum(u)) h = Math.abs(+r.v[mc] || 0) / max * top;
      if (mc < 0 && !('row' in u)) h = .6; h = Math.max(.15, h); if (flat) h = .15;
      blocks.push({ id, from: r?.from, x, y, z, w: 1, h: Math.max(.15, h - (n > 1 ? .03 : 0)), color: r ? tint(r) : idCol.get(id) || PAL[0], ghost: flat, tip: r ? (u.why ? (u.why.r === undefined ? `${u.why.t} → ${fmtN(u.res)}\n\n` : `¿${f.cond}?\n${u.why.t} → ${u.why.r === true ? 'sí' : u.why.r === false ? 'no' : 'NULL'}\n\n`) : '') + tip(r) : null, o: r?.o });
      y += h;
      if (u.cap != null && u.cap >= 0 && !flat && raw) { blocks.push({ id: id + '#', x, y: y + .05, z, w: 1, h: .2, color: PAL[(u.cap + 4) % 6] === idCol.get(id) ? '#fff' : PAL[(u.cap + 4) % 6], tip: tip(r), o: r.o }); y += .25; }
    });
    if (f.lanes) { labels.push({ cls: 'v', text: fmtN(u.res), x, y, z, on: n === 1 ? u.ids[0] : null }); if (!u.pos && u.label) labels.push({ cls: 'name', text: u.label, x: x - 1, y: .1, z }); }
    else if (!flat || tower) labels.push(tower ? { cls: 'g', text: u.label || 'Todas', sub: 'row' in u ? (f.metric ? fmtN(u.val) : '') : `${n} ${n === 1 ? 'fila' : 'filas'}`, x, y: y + .1, z } : u.label && N <= 7 ? { cls: 'g', text: u.label, sub: u.val == null ? '' : fmtN(u.val), x, y: y + .1, z } : { cls: 'v', text: gp && ct >= 0 ? u.rows[0].v[ct] : u.val == null ? (metric ? 'NULL' : u.label || '') : fmtN(u.val), x, y, z, on: u.cap >= 0 && raw ? u.ids[0] + '#' : n === 1 ? u.ids[0] : null });
  });
  const vals = [...new Set(blocks.map(b => b.color))];
  const key = `<span>Altura: ${metric ? `<code>${esc(metric)}</code>` : 'igual para todas'}</span>` + (kc >= 0 && lastS[kc] && kc < sc.length ? [...colorOf].filter(([, c]) => vals.includes(c)).slice(0, 6).map(([v, c]) => `<span><i style="background:${c}"></i>${esc(v)}</span>`).join('') : '');
  return { blocks, labels, pad: f.lanes && units[0]?.label ? 2.4 : .5, key: key + (f.lanes ? '<span>Etiqueta: resultado de la ventana</span>' : '') + (geo ? '<span>Posición: latitud y longitud</span>' : '') };
}
function sqlTable(f) {
  const cols = f.cols || (f.schema || []).map(s => s.n), src = f.cols ? f.units : f.rows, rows = src && src.map(u => f.cols ? u.row : u.v), del = src && src.map(u => u.out);
  if (!rows) { const u = f.units; const k = f.q.keyLabels || ['grupo']; return tbl([...k, 'filas dentro'], u.map(x => [...(f.q.keyLabels ? x.kv : ['todas']), x.rows.length]), u.map(x => x.out), u, f.cond); }
  return tbl(cols, rows, del, src, f.cond);
}
const org = u => [...new Set(u.o || (u.rows || []).flatMap(q => q.o || []))].join(' ');
const verdict = w => w && w.r === undefined ? `<td class="wy">${esc(w.t)}</td>` : w ? `<td class="wy ${w.r === true ? 'si' : 'no'}"><b>${w.r === true ? 'Sí' : w.r === false ? 'No' : 'NULL'}</b> ${esc(w.t)}</td>` : '<td></td>';
const tbl = (c, r, del = [], src = [], cond) => { // tacha lo que sale y resalta lo que entra respecto al paso anterior
  const num = c.map((_, i) => r.some(q => typeof q[i] === 'number')), old = seen, was = seenC, sig = q => c.join() + JSON.stringify(q); seenC = c.join(); seen = new Set(r.filter((_, i) => !del[i]).map(sig)); const left = r.length - del.filter(Boolean).length;
  return `<table><thead><tr>${cond ? `<th scope="col" class="wy">${src[0]?.why?.r === undefined ? esc(cond) : `¿${esc(cond)}?`}</th>` : ''}${c.map((x, i) => `<th scope="col"${num[i] ? ' class="num"' : ''}>${esc(x)}</th>`).join('')}</tr></thead><tbody>${r.slice(0, 60).map((q, k) => `<tr data-k="${esc(src[k]?.id ?? src[k]?.ids?.[0] ?? k)}" data-o="${src[k] ? org(src[k]) : ''}" class="${del[k] ? 'del' : old && was === c.join() && !old.has(sig(q)) ? 'nw' : ''}">${cond ? verdict(src[k]?.why) : ''}${q.map((v, i) => `<td class="${num[i] ? 'num' : ''}${v == null ? ' nul' : ''}">${v == null ? 'NULL' : esc(typeof v === 'number' && !Number.isInteger(v) ? +v.toFixed(4) : v)}</td>`).join('')}</tr>`).join('')}${left ? '' : `<tr><td colspan="${c.length + (cond ? 1 : 0)}" class="nul">Ninguna fila cumple las condiciones</td></tr>`}</tbody></table>`; };

// ---------- explorador: la tabla original y lo que el código le hace ----------
function explorer(f) {
  const sql = st.lang === 'sql', set = SETS.find(x => x.id === (wide.matches ? st.set : st.tab)), uses = t => new RegExp('\\b' + t + '\\b', 'i').test(ta.value), word = c => new RegExp('(?<![\\p{L}\\p{N}_])' + c + '(?![\\p{L}\\p{N}_])', 'iu').test(ta.value);
  return [...set.t].sort((a, b) => uses(b) - uses(a)).map(t => {
    const T = TABLES[t]; let rows = T.rows.map((v, i) => ({ v, k: '' })), info = pl2(T.rows.length, 'fila', 'filas');
    if (sql && f?.db) {
      const D = f.db[t], at = new Map(D.ids.map((id, i) => [id, D.rows[i]])), used = f.srcs?.includes(t), alive = new Map();
      if (used) (f.rows || f.units.flatMap(u => (u.rows || []).map(q => ({ ...q, out: u.out })))).forEach(q => { if (!q.out) (q.o || []).forEach(o => alive.set(o, idCol.get(q.id))); });
      const all = [...T.rows.map((v, i) => [t + ':' + i, v]), ...D.ids.filter(id => id.includes(':n')).map(id => [id, null])];
      rows = all.map(([id, o]) => { const v = at.get(id); return !v ? { v: o, k: 'del', id } : { v, o, id, k: !o ? 'add' : used && !alive.has(id) ? 'off' : '', c: used && alive.get(id) }; });
      const n = rows.filter(q => q.k !== 'del' && q.k !== 'off').length, dl = rows.filter(q => q.k === 'del').length, ch = rows.filter(q => q.o && q.k !== 'del' && q.v.some((x, i) => x !== q.o[i])).length;
      info = [used ? `${n} de ${rows.length - dl} filas en uso` : pl2(rows.length - dl, 'fila', 'filas'), dl && pl2(dl, 'borrada', 'borradas'), ch && pl2(ch, 'modificada', 'modificadas'), rows.some(q => q.k === 'add') && pl2(rows.filter(q => q.k === 'add').length, 'nueva', 'nuevas')].filter(Boolean).join(', ');
    } else if (!sql && f?.tabs?.[t]) {
      const hot = new Set(f.hot.filter(h => h[0] === t).map(h => h[1])), cur = f.tabs[t];
      const at = f.vars.map(q => q.src).find(q => q && q[0] === t); rows = cur.map((q, i) => ({ v: q.v, o: T.rows[q.i], k: hot.has(i) || at && at[1] === q.i ? 'now' : q.i == null ? 'add' : '' })); const ch = rows.filter(q => q.o && q.v.some((x, i) => x !== q.o[i])).length;
      info = pl2(rows.length, 'fila', 'filas') + (ch ? `, ${pl2(ch, 'modificada', 'modificadas')}` : '');
    }
    const num = T.cols.map((_, i) => T.rows.some(q => typeof q[i] === 'number')), inUse = sql ? word(t) : word(t);
    return `<div class="tb"><div class="th"><h3>${t}</h3><span>${info}</span>${set.id === 'mio' ? `<button data-del="${t}">Quitar</button>` : ''}<button data-use="${t}">Usar en el código</button></div><div class="scx"><table><thead><tr>${T.cols.map((c, i) => `<th scope="col" class="${num[i] ? 'num ' : ''}${inUse && word(c) ? 'use' : ''}">${c}</th>`).join('')}</tr></thead><tbody>${rows.map(q => `<tr class="${q.k}"${q.id ? ` data-o="${q.id}"` : ''}${q.c ? ` style="--c:${q.c}"` : ''}>${q.v.map((v, i) => { const m = q.o && q.k !== 'del' && v !== q.o[i]; return `<td class="${num[i] ? 'num' : ''}${v == null ? ' nul' : ''}${m ? ' mod' : ''}">${m ? `<s>${esc(q.o[i] ?? 'NULL')}</s> ` : ''}${v == null ? 'NULL' : esc(typeof v === 'number' && !Number.isInteger(v) ? +v.toFixed(2) : v)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></div>`;
  }).join('') + `<p class="nt">${set.note}</p>`;
}
const pl2 = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const setOf = () => SETS.filter(x => x.t.some(t => new RegExp('\\b' + t + '\\b', 'i').test(ta.value)));
function tabs() { const u = setOf(), on = wide.matches ? st.set : st.tab; $('tabs2').innerHTML = [['res', st.lang === 'sql' ? 'Resultado' : 'Consola'], ...SETS.map(x => [x.id, x.name])].map(([i, n]) => `<button data-t="${i}" aria-pressed="${on === i}">${n}${u.some(x => x.id === i) ? '<i title="En uso"></i>' : ''}</button>`).join(''); }
function result(o, f) { // las filas se deslizan a su nuevo lugar: así ORDER BY se ve también en la tabla
  const sql = st.lang === 'sql', was = new Map([...o.querySelectorAll('tr[data-k]')].map(t => [t.dataset.k, t.offsetTop]));
  o.innerHTML = sql ? (f ? sqlTable(f) : '') : '<pre></pre>'; if (!sql) { o.querySelector('pre').textContent = f?.out || 'Sin salida todavía. Usa print(…) para escribir aquí.'; return; }
  if (!calm) for (const t of o.querySelectorAll('tr[data-k]')) { const y = was.get(t.dataset.k); if (y != null && Math.abs(y - t.offsetTop) > 2) t.animate([{ transform: `translateY(${y - t.offsetTop}px)` }, { transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.3,.9,.3,1)' }); }
}
$('csvd').open = !csv.length;
let codeSet = '';
const onMine = () => (wide.matches ? st.set : st.tab) === 'mio';
function data(f) {
  const o = $('dat'), sql = st.lang === 'sql', W = wide.matches, y = o.scrollTop, u = setOf()[0]?.id || ''; if (u && u !== codeSet) st.set = u; codeSet = u; tabs(); $('csv').hidden = !onMine(); $('dat').hidden = onMine() && !mine.t.length; $('csv').classList.toggle('few', mine.t.length > 0);
  const key = st.lang + (W ? st.set : st.tab);
  if (W || st.tab !== 'res') { o.innerHTML = explorer(f); o.scrollTop = o.k === key ? y : 0; const n = !sql && o.querySelector('.now'); if (n) { const d = n.getBoundingClientRect(), b = o.getBoundingClientRect(); if (d.top < b.top + 40 || d.bottom > b.bottom) o.scrollTop += d.top - b.top - 70; } }
  else result(o, f);
  if (W) { result($('dat2'), f); $('rh').firstChild.textContent = sql ? 'Resultado' : 'Consola'; $('rh').children[1].textContent = !sql || !f ? '' : `después de ${f.name}`; }
  o.k = key;
}
// una fila y su bloque son lo mismo: señalar uno resalta el otro
function link(o, fromScene) {
  const s = new Set(o || []); let top = null; for (const t of document.querySelectorAll('#out tr[data-o]')) { const on = s.size > 0 && t.dataset.o.split(' ').some(z => s.has(z)); t.classList.toggle('hl', on); if (on && fromScene) { const b = t.closest('#dat,#dat2'); if (top !== b) { top = b; const d = t.getBoundingClientRect(), r = b.getBoundingClientRect(); if (d.top < r.top + 36) b.scrollTop -= r.top + 36 - d.top; else if (d.bottom > r.bottom) b.scrollTop += d.bottom - r.bottom + 6; } } }
  if (!fromScene) view?.focus(o);
}

// ---------- Python: variables como carriles ----------
function prepPy() { // identidad de cada elemento, para que un intercambio se vea como dos bloques que cambian de lugar
  const prev = new Map(); let uid = 0; const colr = new Map();
  R.frames.forEach(f => f.vars.forEach(v => {
    if (!colr.has(v.id)) colr.set(v.id, PAL[colr.size % PAL.length]); v.color = colr.get(v.id);
    const p = prev.get(v.id) || [], sig = q => (q.key ?? '') + '|' + q.s, ids = Array(v.it.length).fill(null), used = new Set();
    v.it.forEach((q, i) => { if (p[i] && p[i].sig === sig(q)) { ids[i] = p[i].id; used.add(ids[i]); } });
    v.it.forEach((q, i) => { if (ids[i] == null) { const m = p.find(z => !used.has(z.id) && z.sig === sig(q)); if (m) { ids[i] = m.id; used.add(m.id); } } });
    v.it.forEach((q, i) => { if (ids[i] == null) { if (p[i] && !used.has(p[i].id)) ids[i] = p[i].id; else ids[i] = v.id + '#' + uid++; used.add(ids[i]); } });
    v.ids = ids; prev.set(v.id, v.it.map((q, i) => ({ id: ids[i], sig: sig(q) })));
  }));
  // una sola escala para todo el programa: así dos alturas siempre se pueden comparar
  R.max = Math.max(1e-9, ...R.frames.flatMap(f => f.vars.flatMap(v => v.it.map(q => q.n == null ? 0 : Math.abs(q.n)))));
}
function pyScene(f) {
  // si una variable es una fila de una tabla, dibuja solo las columnas que el código menciona
  const uses = k => new RegExp(`["']${k}["']`).test(ta.value), blocks = [], labels = [], vs = f.vars.slice(-9).map(v => { if (!v.src?.[0]) return v; const at = v.it.map((_, i) => i).filter(i => uses(v.it[i].key)); return at.length ? { ...v, it: at.map(i => v.it[i]), ids: at.map(i => v.ids[i]), at } : v; });
  // listas, una por carril; las variables sueltas comparten carril al frente
  const lanes = []; let solo = null; vs.forEach(v => { if (v.k === 'one') { if (!solo || solo.length >= 4) lanes.push(solo = []); solo.push(v); } else lanes.push([v]); });
  lanes.sort((a, b) => (a[0].k === 'one') - (b[0].k === 'one'));
  const long = Math.max(1, ...lanes.map(l => l[0].k === 'one' ? l.length * 1.9 : l[0].it.length * 1.25)), x0 = -long / 2 + .6;
  const depth = 2.5, shift = lanes.some(l => l[0].k !== 'one') ? 1.7 : 0; // deja libre el nombre de la lista
  lanes.forEach((l, li) => {
    const z = li * depth, one = l[0].k === 'one';
    if (!one) labels.push({ cls: 'name', text: l[0].name, sub: l[0].scope ? 'en ' + l[0].scope : l[0].len ? '' : 'vacía', x: x0 - .8, y: .1, z });
    if (!one && !l[0].len) blocks.push({ id: l[0].id + '∅', x: x0, y: 0, z, w: 1, h: .15, color: '#ffffff', ghost: true });
    l.forEach((v, vi) => v.it.forEach((q, i) => {
      const x = x0 + (one ? vi * 1.9 + shift : i * 1.25), h = q.n != null ? Math.max(.2, Math.abs(q.n) / R.max * 2.8) : q.b === true ? 1 : q.b === false ? .2 : .55, hot = f.hot.some(([nm, j]) => nm === v.name && (j === (v.at ? v.at[i] : i) || one)) || (one && f.line >= 0 && changed(f, v));
      blocks.push({ id: v.ids[i], x, y: 0, z, w: 1, h, color: q.b === false ? '#ff4f45' : q.b === true ? '#16c79a' : q.n < 0 ? '#3a4256' : v.color, hot, tip: `${v.name}${one ? '' : `[${q.key != null ? q.key : i}]`} = ${q.s}` });
      labels.push(one ? { cls: 'g', text: v.name + (v.scope ? ` (${v.scope})` : ''), sub: q.s, x, y: h, z, on: v.ids[i], pri: 1 } : q.key != null && v.k !== 'set' ? { cls: 'g', text: q.key, sub: q.s, x, y: h, z, on: v.ids[i] } : { cls: 'v', text: q.s, x, y: h, z, on: v.ids[i] });
    }));
  });
  labels.sort((a, b) => (b.pri || 0) - (a.pri || 0) || (b.cls === 'name') - (a.cls === 'name') || (b.cls === 'g') - (a.cls === 'g'));
  return { blocks, labels, pad: lanes.some(l => l[0].k !== 'one') ? Math.min(4, 1.2 + Math.max(...lanes.filter(l => l[0].k !== 'one').map(l => l[0].name.length)) * .22) : .5, key: blocks.length ? '<span>Altura: el valor de cada número</span><span><i style="background:#ffd60a"></i>lo que usa esta línea</span>' : '' };
}
const changed = (f, v) => { const p = R.frames[R.frames.indexOf(f) - 1]; const o = p?.vars.find(q => q.id === v.id); return !o || o.r !== v.r; };

// ---------- editor ----------
const color = (s, lang) => { const re = lang === 'sql' ? /(--[^\n]*)|('(?:[^'\n]|'')*'?)|(\d+\.?\d*)|([\p{L}_][\p{L}\p{N}_]*)/gu : /(#[^\n]*)|([fF]?"(?:[^"\\\n]|\\.)*"?|[fF]?'(?:[^'\\\n]|\\.)*'?)|(\d+\.?\d*)|([\p{L}_][\p{L}\p{N}_]*)/gu;
  let o = '', l = 0, m; while ((m = re.exec(s))) { o += esc(s.slice(l, m.index)); l = re.lastIndex; const c = m[1] ? 'c' : m[2] ? 's' : m[3] ? 'n' : (lang === 'sql' ? SQLLab.KW.has(m[4].toUpperCase()) || SQLLab.AGG.has(m[4].toUpperCase()) || SQLLab.WIN.has(m[4].toUpperCase()) || /^(partition|rows|preceding|following|unbounded)$/i.test(m[4]) : PyLab.KW.includes(m[4])) ? 'k' : ''; o += c ? `<span class="${c}">${esc(m[0])}</span>` : esc(m[0]); } return o + esc(s.slice(l)); };
function paint() { try { draw(); ta.classList.remove('raw'); $('hl').style.visibility = ''; } catch (e) { console.error(e); ta.classList.add('raw'); $('hl').style.visibility = 'hidden'; } }
function draw() {
  const L = ta.value.split('\n'), f = R?.frames[ix], bad = new Set(ghost() ? [] : R?.notes.map(n => n.line)), an = {};
  if (R) if (st.lang === 'sql') R.frames.forEach((q, i) => { if (q.ann && !(q.sub && R.frames.some(o => !o.sub && o.ann && o.last === q.last))) an[q.last] = an[q.last] && q.name === 'DISTINCT' ? q.ann : an[q.last] && q.last !== q.line ? q.ann : an[q.last] ? an[q.last] + ', ' + q.ann : q.ann; }); else for (const q of R.frames.slice(0, ix + 1)) if (q.note !== undefined) an[q.line] = q.note;
  const gh = ghost(), gl = gh.split('\n'), end = L.length - 1; let gn = L.length;
  const on = i => f && i >= f.line && i <= (f.last ?? f.line);
  $('hl').innerHTML = L.map((s, i) => `<div class="ln${on(i) ? ' cur' : ''}${bad.has(i) ? ' bad' : ''}"><span class="src">${color(s, st.lang) || ''}</span>${gh && i === end ? `<span class="caret"></span><span class="gh">${esc(gl[0])}</span>` : ''}${an[i] ? `<span class="an">${esc(an[i])}</span>` : ''}</div>`).join('') + (gh ? gl.slice(1).map(x => `<div class="ln gh">${esc(x)}</div>`).join('') : '');
  if (gh) gn += gl.length - 1;
  $('gut').innerHTML = Array.from({ length: gn }, (_, i) => `<div class="${on(i) ? 'cur ' : ''}${bad.has(i) ? 'bad' : ''}">${i + 1}</div>`).join('');
}
function show(i, snap) {
  ix = Math.max(0, Math.min(R.frames.length - 1, i)); paint();
  try { stage(snap); } catch (e) { console.error(e); }
}
function stage(snap) {
  const n = R.frames.length, f = R.frames[ix], sql = st.lang === 'sql';
  const s = f ? (sql ? sqlScene(f) : pyScene(f)) : { blocks: [], labels: [], key: '' }; view?.set(s, snap);
  $('txt').innerHTML = f ? `<b>${sql ? (f.sub ? 'Subconsulta: ' : '') + esc(f.name) : `Línea ${f.line + 1}`}</b><p>${md(f.say)}</p>` : `<b>Escribe y observa</b><p>${sql ? 'Empieza con <code>SELECT * FROM ventas</code>.' : 'Empieza con <code>x = 5</code>.'}</p>`;
  $('keyline').innerHTML = s.key;
  $('empty').style.display = !view || !s.blocks.length ? 'grid' : 'none'; $('empty').textContent = !view ? 'Tu navegador no pudo abrir la escena 3D. El editor, los pasos y los resultados siguen funcionando.' : f ? 'Todavía no hay variables que dibujar' : 'Aquí aparecerán tus bloques';
  const bar = $('steps');
  if (sql) bar.innerHTML = R.frames.map((q, k) => `<button data-i="${k}" class="${k < ix ? 'past' : ''}"${k === ix ? ' aria-current="step"' : ''}>${q.sub ? '<span class="in">(</span>' : ''}${esc(q.name)}</button>`).join('');
  else { if (!bar.querySelector('input')) bar.innerHTML = '<input type="range" id="scrub" min="0" aria-label="Paso del programa">'; const r = bar.firstChild; r.max = Math.max(0, n - 1); r.value = ix; }
  const cs = bar.querySelector('[aria-current]'); if (cs) bar.scrollLeft = cs.offsetLeft - bar.offsetLeft - 40;
  $('cnt').textContent = sql || !n ? '' : `${ix + 1} / ${n}`; $('prev').disabled = $('next').disabled = $('play').disabled = !n;
  data(f);
  // al reproducir, sigue la línea del paso; al escribir, nunca pierde de vista la del cursor
  const typing = document.activeElement === ta && !timer; if (typing || (timer && f)) { const y = (typing ? ta.value.slice(0, ta.selectionStart).split('\n').length - 1 : f.line) * 30, e = $('ed'); if (y < e.scrollTop) e.scrollTop = Math.max(0, y - 10); else if (y + 30 > e.scrollTop + e.clientHeight - 24) e.scrollTop = y + 60 - e.clientHeight; }
}
function notes() { $('msg').innerHTML = ghost() ? '' : R.notes.slice(0, 2).map(n => `Línea ${n.line + 1}: ${n.kind && !['Bucle', 'SyntaxError'].includes(n.kind) ? `<code>${n.kind}</code>. ` : ''}${md(n.msg)}`).join('<br>'); }
function run(snap, keep) {
  stop(); const sql = st.lang === 'sql', r = sql ? SQLLab.run(ta.value, TABLES) : PyLab.run(ta.value, TABLES); R = r; colorOf = new Map(); curQ = null; if (!sql) prepPy();
  notes(); tip(); chips();
  // al escribir, la escena enseña primero lo que hace la línea del cursor y luego pasa al resultado final
  const line = ta.value.slice(0, ta.selectionStart).split('\n').length - 1, end = R.frames.length - 1, k = keep && sql ? R.frames.findLastIndex(f => line >= f.line && line <= f.last) : -1;
  show(k >= 0 ? k : end, snap); if (k >= 0 && k < end) settle = setTimeout(() => show(end), 2200);
}
const stop = () => { clearTimeout(timer); clearTimeout(settle); timer = 0; $('play').textContent = 'Reproducir'; };
function play(from) {
  if (!R.frames.length) return; stop(); $('play').textContent = 'Pausar'; const gap = st.lang === 'sql' ? 2100 : Math.max(160, Math.min(1000, 22000 / R.frames.length));
  timer = 1; show(from); const go = () => { if (ix >= R.frames.length - 1) return stop(); timer = setTimeout(() => { show(ix + 1); go(); }, gap); }; go();
}
function typed() { // sin errores, responde al instante; si la línea está a medias, espera un momento antes de avisar
  st.code[st.lang] = ta.value; save(); stop(); clearTimeout(wait); const t = st.lang === 'sql' ? SQLLab.run(ta.value, TABLES) : PyLab.run(ta.value, TABLES);
  if (!t.notes.length || ghost()) run(false, true); else { chips(); tip(); const old = R; R = { notes: [], frames: [] }; paint(); R = old; wait = setTimeout(() => run(false, true), 550); }
}
function mode(l, snap) {
  st.lang = l; for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-pressed', b.dataset.l === l);
  $('pick').innerHTML = [...SETS.map(x => [x.name, e => (e[3] || 'ventas') === x.id && !e[4]]), ['Subconsultas y ventanas', e => e[4] === 2], ['Modificar datos', e => e[4] === 1]].filter(([, q]) => EX[l].some(q)).map(([n, q]) => `<optgroup label="${n}">${EX[l].map((e, i) => q(e) ? `<option value="${i}">${e[0]}</option>` : '').join('')}</optgroup>`).join(''); $('pick').value = st.ex[l]; ta.value = st.code[l]; seen = null; ta.setSelectionRange(ta.value.length, ta.value.length); $('steps').innerHTML = ''; clearTimeout(wait);
  $('ref').firstChild.textContent = l === 'sql' ? 'Qué parte de SQL funciona aquí' : 'Qué parte de Python funciona aquí';
  $('ref').lastChild.innerHTML = md(l === 'sql' ? 'Las tablas están en el panel de abajo. Funciona `SELECT`, `DISTINCT`, `JOIN`, `WHERE`, `GROUP BY`, `HAVING`, `ORDER BY`, `LIMIT`, `CASE`, `LIKE`, `IN`, `BETWEEN`, `INSERT`, `UPDATE`, `DELETE` y ' + [...SQLLab.AGG, ...SQLLab.FN].map(x => `\`${x}\``).join(', ') + ', con las reglas de PostgreSQL. Los cambios duran mientras estén escritos en el código: si borras la línea, la tabla vuelve a su estado original. También subconsultas, `WITH` y funciones de ventana con `OVER`: ' + [...SQLLab.WIN].map(x => `\`${x}\``).join(', ') + '. No incluye `UNION` ni `WITH RECURSIVE`.'
    : 'Variables, `if`, `for`, `while`, `def`, `lambda`, listas, tuplas, diccionarios, conjuntos, comprensiones, f-strings y funciones como `len`, `sum`, `range`, `sorted`, `enumerate` y `zip`. Cada tabla ya existe como lista de diccionarios: `for fila in ventas:`. No incluye `import`, clases ni `try`.');
  run(snap);
}
const tip = () => { const g = ghost(), l = g.replace(/^\n+/, '').split('\n')[0].trim();
  $('tip').innerHTML = l ? `<b>Te toca.</b> Escribe ${md('`' + l + '`')} y mira cómo cambian los bloques.` : setOf()[0]?.id === 'mio' ? '<b>Con tus datos:</b> agrega un <code>WHERE</code> o un <code>GROUP BY</code> y escribe primero qué resultado esperas.' : `<b>${ta.value === goal() ? 'Listo. Ahora el reto:' : 'Reto:'}</b> ${md(EX[st.lang][st.ex[st.lang]][2])}`; $('fill').disabled = !g; };
const put = (v, focus) => { ta.value = v; st.code[st.lang] = v; save(); clearTimeout(wait); seen = null; if (focus) { ta.focus({ preventScroll: true }); ta.setSelectionRange(v.length, v.length); } run(); };
const load = i => { st.ex[st.lang] = +i; const e = EX[st.lang][i]; st.set = e[3] || 'ventas'; if (e[4] === 1 || st.tab !== 'res') st.tab = st.set; if (/\bOVER\b/.test(e[1])) { put(e[1]); play(0); } else put(seed(st.lang, +i), matchMedia('(hover:hover)').matches); }; // las ventanas se ven completas primero: a medias no hay nada que mostrar

// ---------- sugerencias: la siguiente palabra a un toque ----------
const ins = s => { ta.focus({ preventScroll: true }); document.execCommand('insertText', false, s) || (ta.setRangeText(s, ta.selectionStart, ta.selectionEnd, 'end'), typed()); };
const nextWord = g => /^\s*(?:[\p{L}_][\p{L}\p{N}_]*\(?|'[^']*'|"[^"]*"|f"[^"]*"|\d+\.?\d*|[^\s\p{L}\p{N}'"]+) ?/u.exec(g)?.[0] || g;
const sample = (c, used) => { for (const t of used) { const i = TABLES[t].cols.indexOf(String(c).toLowerCase()); if (i >= 0) { const v = [...new Set(TABLES[t].rows.map(q => q[i]).filter(x => x != null))]; return typeof v[0] === 'string' ? v.slice(0, 5).map(x => `'${x}'`) : [...v].sort((a, b) => a - b).filter((_, k, a) => [0, 1, 2, 3].some(z => k === Math.floor((a.length - 1) * z / 3))).map(String); } } return ['100', '200']; };
function options() {
  const p = ta.selectionStart, b = ta.value.slice(0, p), w = /[\p{L}_][\p{L}\p{N}_]*$/u.exec(b)?.[0] || '', pre = b.slice(0, b.length - w.length), sql = st.lang === 'sql'; let l;
  if (sql) {
    const U = pre.toUpperCase(), tk = (U.match(/[\p{L}_][\p{L}\p{N}_]*|'[^']*'|\d+|[<>=!]+|[(),*]/gu) || []), last = tk[tk.length - 1] || '', sec = [...tk].reverse().find(x => ['SELECT', 'FROM', 'JOIN', 'ON', 'WHERE', 'HAVING', 'BY', 'LIMIT'].includes(x)), used = Object.keys(TABLES).filter(t => new RegExp('\\b' + t + '\\b', 'i').test(ta.value)), cols = [...new Set((used.length ? used : ['ventas']).flatMap(t => TABLES[t].cols))], op = /^([<>=!]+|AND|OR|NOT|SELECT|BY|WHERE|HAVING|ON|,|\(|LIKE|IN)$/.test(last), ago = ['GROUP BY', 'ORDER BY', 'LIMIT'].filter(k => !U.includes(k)), agg = ['SUM(', 'COUNT(*)', 'AVG(', 'MAX('];
    l = !tk.length || /;\s*$/.test(pre) ? ['SELECT', 'UPDATE', 'INSERT INTO', 'DELETE FROM'] : last === 'UPDATE' || last === 'INTO' ? Object.keys(TABLES) : sec === 'SELECT' ? op || last === 'DISTINCT' ? ['*', ...cols, ...agg] : [',', 'AS', 'FROM'] : (sec === 'FROM' || sec === 'JOIN') ? last === sec ? Object.keys(TABLES) : sec === 'JOIN' ? ['ON'] : ['WHERE', 'JOIN', ...ago] : sec === 'LIMIT' ? last === 'LIMIT' ? ['3', '5', '10'] : [] : sec === 'BY' ? op ? [...cols, ...agg] : ['DESC', ',', ...ago] : op ? /^[<>=!]+$/.test(last) ? sample(tk[tk.length - 2], used) : sec === 'HAVING' ? agg : cols : /^\d+$|^'|^NULL$/.test(last) ? ['AND', 'OR', ...ago] : ['>', '<', '=', '<>', 'IS NULL'];
    if (w) l = [...new Set([...l, ...cols, ...Object.keys(TABLES), 'SELECT', 'FROM', 'WHERE', 'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'JOIN', 'DISTINCT', 'BETWEEN', ...agg])];
  } else { const vars = [...new Set((R?.frames.at(-1)?.vars || []).map(v => v.name).concat(Object.keys(TABLES)))], start = /(^|\n)\s*$/.test(pre); l = start ? ['for ', 'if ', 'print(', 'while ', 'def ', ...vars] : [...vars, 'len(', 'range(', 'sum(', 'in ']; if (w) l = [...l, 'else:', 'append(', 'sorted(', 'return ', 'True', 'False']; }
  return l.filter(x => !w || (x.toLowerCase().startsWith(w.toLowerCase()) && x.trim().toLowerCase() !== w.toLowerCase())).slice(0, 7).map(x => [x.trim(), w.length, st.lang === 'sql' && !/\($/.test(x) ? x + ' ' : x]);
}
function chips() {
  const g = ghost(), o = g ? [] : options(), n = g && nextWord(g);
  $('chips').innerHTML = (n ? `<button data-n="1" class="nx">${esc(n.trim() || '↵')}</button><span>o pulsa Tab</span>` : '') + o.map((x, i) => `<button data-i="${i}">${esc(x[0])}</button>`).join(''); $('chips').o = o;
}
$('chips').addEventListener('mousedown', e => e.preventDefault());
$('chips').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.n) { ta.setSelectionRange(ta.value.length, ta.value.length); return ins(nextWord(ghost())); } const [, w, t] = $('chips').o[b.dataset.i], p = ta.selectionStart; ta.setSelectionRange(p - w, p); ins(t); });
ta.addEventListener('keyup', e => { if (/^(Arrow|Home|End)/.test(e.key)) chips(); }); ta.addEventListener('click', chips);

// los botones no le quitan el foco al editor: en el celular eso movería la página a mitad del toque
document.addEventListener('mousedown', e => { if (document.activeElement === ta && e.target.closest('button')) e.preventDefault(); });
ta.addEventListener('input', typed);
ta.addEventListener('keydown', e => {
  const py = st.lang === 'python', g = ghost();
  if (e.key === 'Escape') { $('pick').focus(); }
  else if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); ins(g && ta.selectionStart === ta.value.length ? nextWord(g) : py ? '    ' : '  '); }
  else if (e.key === 'Tab' && e.shiftKey && py) { const p = ta.selectionStart, s = ta.value.lastIndexOf('\n', p - 1) + 1, m = /^ {1,4}/.exec(ta.value.slice(s)); if (m) { e.preventDefault(); ta.setSelectionRange(s, s + m[0].length); document.execCommand('delete'); ta.setSelectionRange(Math.max(s, p - m[0].length), Math.max(s, p - m[0].length)); } }
  else if (e.key === 'Enter' && !e.isComposing && g[0] === '\n' && ta.selectionStart === ta.value.length) { e.preventDefault(); ins(/^\s+/.exec(g)[0]); }
  else if (e.key === 'Enter' && !e.isComposing) { const p = ta.selectionStart, l = ta.value.slice(ta.value.lastIndexOf('\n', p - 1) + 1, p), m = /^\s*/.exec(l)[0]; if (m || (py && /:\s*$/.test(l))) { e.preventDefault(); ins('\n' + m + (py && /:\s*(#.*)?$/.test(l) ? '    ' : '')); } }
});
$('ed').addEventListener('mousedown', e => { if (e.target === $('ed')) { e.preventDefault(); ta.focus(); } });
$('gut').addEventListener('click', e => { const l = [...$('gut').children].indexOf(e.target), i = R.frames.findLastIndex(f => l >= f.line && l <= (f.last ?? f.line)); if (i >= 0) { stop(); show(i); } });
$('pick').addEventListener('change', e => load(e.target.value)); $('reset').addEventListener('click', () => load(st.ex[st.lang])); $('fill').addEventListener('click', () => { put(goal()); play(0); });
document.querySelector('.tabs').addEventListener('click', e => { const l = e.target.dataset.l; if (l && l !== st.lang) { mode(l); save(); } });
$('tabs2').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.tab = b.dataset.t; if (st.tab !== 'res') st.set = st.tab; save(); data(R.frames[ix]); $('tabs2').querySelector('[aria-pressed=true]').focus(); } });
const useT = t => put(st.lang === 'sql' ? `SELECT *\nFROM ${t}\n` : `for fila in ${t}:\n    print(fila["${TABLES[t].cols[Math.min(1, TABLES[t].cols.length - 1)]}"])\n`, matchMedia('(hover:hover)').matches);
$('dat').addEventListener('click', e => { const { use, del } = e.target.dataset; if (use) useT(use); if (del) { setCsv(csv.filter(t => t.name !== del)); keepCsv(); say(''); $('csvd').open = !csv.length; run(); } });
$('out').addEventListener('pointerover', e => { const t = e.target.closest('tr[data-o]'); link(t && t.dataset.o ? t.dataset.o.split(' ') : null); });
$('out').addEventListener('pointerleave', () => link(null));
const look = v => { st.view = v; $('app').className = v; for (const b of document.querySelectorAll('[data-v]')) b.setAttribute('aria-pressed', b.dataset.v === v); };
$('vw').addEventListener('click', e => { const v = e.target.dataset.v; if (v) { look(v); save(); requestAnimationFrame(() => { view?.size(); if (R.frames.length) show(ix); }); } });
wide.addEventListener('change', () => R && show(ix));
if (document.fullscreenEnabled) { const b = $('full'); b.hidden = false; b.addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => { b.hidden = true; })); document.addEventListener('fullscreenchange', () => { b.textContent = document.fullscreenElement ? 'Salir' : 'Pantalla completa'; }); }
$('play').addEventListener('click', () => timer ? stop() : play(ix >= R.frames.length - 1 ? 0 : ix));
$('prev').addEventListener('click', () => { stop(); show(ix - 1); }); $('next').addEventListener('click', () => { stop(); show(ix + 1); });
$('steps').addEventListener('click', e => { const i = e.target.dataset.i; if (i) { stop(); show(+i); } }); $('steps').addEventListener('input', e => { stop(); show(+e.target.value); });
// refracción en los bordes del vidrio (solo Chromium la admite en backdrop-filter; los demás ven el desenfoque)
if (navigator.userAgentData?.brands?.some(b => b.brand === 'Chromium') && !matchMedia('(prefers-reduced-transparency:reduce)').matches) for (const id of ['say', 'dock']) {
  const el = $(id), lens = new ResizeObserver(() => { const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight); if (!w || !h) return; const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="a"><stop stop-color="#f00"/><stop offset="1" stop-color="#000"/></linearGradient><linearGradient id="b" x2="0" y2="1"><stop stop-color="#00f"/><stop offset="1" stop-color="#000"/></linearGradient><filter id="f"><feGaussianBlur stdDeviation="9"/></filter></defs><rect width="100%" height="100%"/><rect width="100%" height="100%" fill="url(#a)"/><rect width="100%" height="100%" fill="url(#b)" style="mix-blend-mode:screen"/><rect x="12" y="12" width="${w - 24}" height="${h - 24}" rx="20" fill="#800080" filter="url(#f)"/></svg>`;
    $('lens-' + id).innerHTML = `<feImage href="data:image/svg+xml,${encodeURIComponent(svg)}" x="0" y="0" width="${w}" height="${h}" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="46" xChannelSelector="R" yChannelSelector="B"/>`; el.style.backdropFilter = `blur(3px) url(#lens-${id}) saturate(1.5)`; }); lens.observe(el);
}
addEventListener('pointermove', e => document.documentElement.style.setProperty('--lx', (e.clientX / innerWidth * 90 + 90).toFixed(0) + 'deg'), { passive: true });
ta.addEventListener('focus', () => dispatchEvent(new Event('resize'))); ta.addEventListener('blur', () => setTimeout(() => dispatchEvent(new Event('resize')), 60));
// ---------- cargar un CSV ----------
const say = (m, bad) => { $('csvm').textContent = m; $('csvm').className = bad ? 'bad' : ''; };
function take(text, name) {
  try {
    if (csv.length >= 4) throw Error('Ya tienes cuatro tablas. Quita una para cargar otra.');
    const t = CSVLab.parse(text, name, Object.keys(TABLES)); csv.push({ name: t.name, cols: t.cols, rows: t.rows }); addT(t); const ok = keepCsv();
    say(`Lista: \`${t.name}\`, `.replace(/`/g, '') + (t.total > t.rows.length ? `con las primeras ${t.rows.length} de ${t.total.toLocaleString('es-MX')} filas. Los resultados son de esa muestra, no de todo el archivo.` : pl2(t.rows.length, 'fila', 'filas') + '.') + (t.extra ? ` Se omitieron ${t.extra} columnas.` : '') + (ok ? '' : ' No se pudo guardar: al cerrar la página se perderá.'));
    st.set = 'mio'; if (st.tab !== 'res') st.tab = 'mio'; $('csvt').value = ''; $('csvd').open = false; useT(t.name);
  } catch (e) { say(e.message, true); }
}
async function read(f) { if (!f) return; try { const b = await f.slice(0, 5e6).arrayBuffer(); let t = new TextDecoder().decode(b); if (t.includes('\uFFFD')) t = new TextDecoder('windows-1252').decode(b); take(t, f.name); } catch (e) { say('No pude leer ese archivo.', true); } }
$('csvf').addEventListener('change', e => { read(e.target.files[0]); e.target.value = ''; });
$('csvb').addEventListener('click', () => $('csvt').value.trim() ? take($('csvt').value, 'mis_datos') : say('Pega primero tus datos en el recuadro.', true));
for (const n of ['dragover', 'drop']) $('srcp').addEventListener(n, e => { e.preventDefault(); if (n === 'drop') { st.set = 'mio'; if (!wide.matches) st.tab = 'mio'; data(R.frames[ix]); read(e.dataTransfer.files[0]); } });
const start = d => { if (d?.csv) setCsv(d.csv); if (d?.st) st = fix(d.st); look(st.view); mode(st.lang, !!d?.st); };
window.claude?.hot?.snapshot(() => ({ st, csv }));
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
}
