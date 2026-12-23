// Mini motor de SQL (reglas de PostgreSQL) que guarda qué fila acaba en qué lugar en cada etapa.
// runSQL(texto, tablas) -> { frames, notes }  Cada cláusula se analiza aparte: si una está a medias, las demás siguen.
const SQLLab = (() => {
  class E extends Error {}
  const fail = m => { throw new E(m); };
  const PREF = ['total', 'vistas', 'poblacion', 'seguidores'];
  const KW = ['INSERT','UPDATE','DELETE','SELECT','FROM','WHERE','GROUP','ORDER','HAVING','LIMIT','OFFSET','JOIN','LEFT','INNER','ON','BY'];
  const RES = new Set([...KW,'RIGHT','FULL','CROSS','OUTER','AND','OR','NOT','AS','IN','IS','NULL','LIKE','ILIKE','BETWEEN','CASE','WHEN','THEN','ELSE','END','DISTINCT','ASC','DESC','NULLS','TRUE','FALSE','UNION','WITH','OVER','EXISTS','INSERT','INTO','VALUES','UPDATE','SET','DELETE']);
  const RANK = new Set(['ROW_NUMBER', 'RANK', 'DENSE_RANK', 'NTILE']), WIN = new Set([...RANK, 'LAG', 'LEAD', 'FIRST_VALUE', 'LAST_VALUE']);
  let LIVE = null; // recibe las subconsultas a medio escribir, para poder mostrarlas
  const AGG = new Set(['COUNT','SUM','AVG','MIN','MAX']);

  const dist = (a, b) => {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + (a[i-1] !== b[j-1]));
    return d[a.length][b.length];
  };
  const near = (w, list) => {
    const s = list.map(x => [dist(w.toLowerCase(), x.toLowerCase()), x]).sort((a, b) => a[0] - b[0])[0];
    return s && s[0] > 0 && s[0] <= Math.max(1, Math.floor(w.length / 3)) ? ` ¿Quisiste escribir \`${s[1]}\`?` : '';
  };

  function lex(src) {
    const out = []; let i = 0, line = 0;
    while (i < src.length) {
      const c = src[i], rest = src.slice(i); let m;
      if (c === '\n') { line++; i++; continue; }
      if (/\s/.test(c)) { i++; continue; }
      if ((m = /^--[^\n]*/.exec(rest))) { i += m[0].length; continue; }
      if ((m = /^\/\*[\s\S]*?(\*\/|$)/.exec(rest))) { line += m[0].split('\n').length - 1; i += m[0].length; continue; }
      if (c === "'") {
        m = /^'((?:[^'\n]|'')*)('?)/.exec(rest);
        out.push(m[2] ? { t: 'str', v: m[1].replace(/''/g, "'"), line } : { t: 'err', v: "Falta cerrar la comilla simple `'`.", line });
        i += m[0].length; continue;
      }
      if (c === '"') {
        m = /^"([^"\n]*)("?)/.exec(rest);
        out.push(m[2] ? { t: 'id', v: m[1], quoted: true, line } : { t: 'err', v: 'Falta cerrar la comilla. Para texto usa comillas simples.', line });
        i += m[0].length; continue;
      }
      if ((m = /^(\d+\.?\d*|\.\d+)/.exec(rest))) { out.push({ t: 'num', v: +m[0], int: !m[0].includes('.'), line }); i += m[0].length; continue; }
      if ((m = /^[\p{L}_][\p{L}\p{N}_]*/u.exec(rest))) {
        const U = m[0].toUpperCase();
        out.push(RES.has(U) ? { t: 'kw', v: U, line } : { t: 'id', v: m[0], line }); i += m[0].length; continue;
      }
      if ((m = /^(<>|!=|<=|>=|\|\||[-+*\/%(),.<>=;])/.exec(rest))) { out.push({ t: 'op', v: m[0] === '!=' ? '<>' : m[0], line }); i += m[0].length; continue; }
      out.push({ t: 'err', v: `No reconozco el símbolo \`${c}\`.`, line }); i++;
    }
    return out;
  }

  class P {
    constructor(toks) { this.k = toks; this.i = 0; }
    get c() { return this.k[this.i] || { t: 'eof' }; }
    is(v) { return (this.c.t === 'kw' || this.c.t === 'op') && this.c.v === v; }
    eat(v) { if (this.is(v)) { this.i++; return true; } return false; }
    need(v, m) { if (!this.eat(v)) { this.bad(); fail(m || `Falta \`${v}\`.`); } }
    bad() { if (this.c.t === 'err') fail(this.c.v); }
    end() { this.bad(); if (this.c.t !== 'eof') fail(`No esperaba \`${this.c.v}\` aquí.`); }
    // tokens de `(SELECT …)`; el paréntesis de apertura ya se leyó
    body() { const k = this.i; let d = 1; for (; this.i < this.k.length; this.i++) { const x = this.k[this.i]; if (x.t === 'op' && x.v === '(') d++; if (x.t === 'op' && x.v === ')' && !--d) break; } const toks = this.k.slice(k, this.i); if (d) { LIVE?.(toks); fail('Falta cerrar el paréntesis de la subconsulta.'); } this.i++; return toks; }
    query() { return this.is('SELECT') || this.is('WITH'); }
    word(w) { if (this.c.t !== 'str' && String(this.c.v).toUpperCase() === w) { this.i++; return true; } return false; }
    over(f, args, star) {
      if (!this.eat('OVER')) fail(`\`${f}\` es una función de ventana: le falta \`OVER (…)\`.`); this.need('(', 'Después de `OVER` van paréntesis: `OVER (ORDER BY total)`.');
      const n = { t: 'win', f, args, star, part: [], ord: [], fr: null };
      if (this.word('PARTITION')) { this.need('BY', 'Después de `PARTITION` va `BY`.'); do n.part.push(this.expr()); while (this.eat(',')); }
      if (this.eat('ORDER')) { this.need('BY', 'Después de `ORDER` va `BY`.'); do { const e = this.expr(), desc = this.eat('DESC') || (this.eat('ASC'), false); let nf = desc; if (this.eat('NULLS')) { nf = this.word('FIRST'); if (!nf && !this.word('LAST')) fail('`NULLS` va seguido de `FIRST` o `LAST`.'); } n.ord.push({ e, desc, nf }); } while (this.eat(',')); }
      if (this.word('ROWS')) { const b = () => { if (this.word('CURRENT')) { if (!this.word('ROW')) fail('Se escribe `CURRENT ROW`.'); return 0; } let k = Infinity; if (!this.word('UNBOUNDED')) { if (this.c.t !== 'num') fail('Aquí va un número de filas, `UNBOUNDED` o `CURRENT ROW`.'); k = this.c.v; this.i++; } if (this.word('PRECEDING')) return -k; if (this.word('FOLLOWING')) return k; fail('Falta `PRECEDING` (antes) o `FOLLOWING` (después).'); }; if (this.eat('BETWEEN')) { const a = b(); this.need('AND', 'Falta el segundo límite: `AND CURRENT ROW`.'); n.fr = [a, b()]; } else n.fr = [b(), 0]; }
      this.need(')', 'Falta cerrar el paréntesis de `OVER`.');
      if (RANK.has(f) && f !== 'ROW_NUMBER' && !n.ord.length) fail(`\`${f}\` necesita \`ORDER BY\` dentro de \`OVER\`: sin orden no hay posiciones.`); return n;
    }
    expr() { let a = this.and(); while (this.eat('OR')) a = { t: 'or', a, b: this.and() }; return a; }
    and() { let a = this.not(); while (this.eat('AND')) a = { t: 'and', a, b: this.not() }; return a; }
    not() { return this.eat('NOT') ? { t: 'not', a: this.not() } : this.cmp(); }
    cmp() {
      const a = this.add();
      if (this.eat('IS')) { const n = this.eat('NOT'); this.need('NULL', 'Después de `IS` va `NULL` o `NOT NULL`.'); return { t: 'isnull', a, n }; }
      const n = this.is('NOT') && this.eat('NOT');
      const w = x => n ? { t: 'not', a: x } : x;
      if (this.eat('BETWEEN')) { const lo = this.add(); this.need('AND', '`BETWEEN` necesita dos límites: `BETWEEN 1 AND 10`.'); return w({ t: 'and', a: { t: 'cmp', o: '>=', a, b: lo }, b: { t: 'cmp', o: '<=', a, b: this.add() }, bt: true }); }
      if (this.eat('IN')) {
        this.need('(', 'Después de `IN` va una lista entre paréntesis.');
        if (this.query()) return w({ t: 'insub', a, v: { toks: this.body() } });
        const l = [this.expr()]; while (this.eat(',')) l.push(this.expr()); this.need(')', 'Falta cerrar el paréntesis de `IN`.');
        return w({ t: 'in', a, l });
      }
      if (this.is('LIKE') || this.is('ILIKE')) { const ci = this.c.v === 'ILIKE'; this.i++; return w({ t: 'like', a, b: this.add(), ci }); }
      if (n) fail('Después de `NOT` esperaba `IN`, `LIKE` o `BETWEEN`.');
      if (this.c.t === 'op' && ['=','<>','<','>','<=','>='].includes(this.c.v)) { const o = this.c.v; this.i++; return { t: 'cmp', o, a, b: this.add() }; }
      return a;
    }
    add() { let a = this.mul(); while (this.is('+') || this.is('-') || this.is('||')) { const o = this.c.v; this.i++; a = { t: 'bin', o, a, b: this.mul() }; } return a; }
    mul() { let a = this.un(); while (this.is('*') || this.is('/') || this.is('%')) { const o = this.c.v; this.i++; a = { t: 'bin', o, a, b: this.un() }; } return a; }
    un() { return this.eat('-') ? { t: 'neg', a: this.un() } : this.prim(); }
    prim() {
      const c = this.c; this.bad();
      if (c.t === 'eof') fail('Aquí falta un valor o una columna.');
      this.i++;
      if (c.t === 'num') return { t: 'lit', v: c.v, int: c.int };
      if (c.t === 'str') return { t: 'lit', v: c.v };
      if (c.t === 'kw') {
        if (c.v === 'NULL') return { t: 'lit', v: null };
        if (c.v === 'TRUE' || c.v === 'FALSE') return { t: 'lit', v: c.v === 'TRUE' };
        if (c.v === 'EXISTS') { this.need('(', 'Después de `EXISTS` va una subconsulta entre paréntesis.'); if (!this.query()) fail('Dentro de `EXISTS` va un `SELECT`.'); return { t: 'exists', v: { toks: this.body() } }; }
        if (c.v === 'CASE') {
          const w = []; let e = null, base = this.is('WHEN') ? null : this.expr();
          while (this.eat('WHEN')) { let q = this.expr(); if (base) q = { t: 'cmp', o: '=', a: base, b: q }; this.need('THEN', 'A cada `WHEN` le sigue un `THEN`.'); w.push([q, this.expr()]); }
          if (!w.length) fail('`CASE` necesita al menos un `WHEN … THEN …`.');
          if (this.eat('ELSE')) e = this.expr();
          this.need('END', 'Falta cerrar el `CASE` con `END`.'); return { t: 'case', w, e };
        }
        fail(`No esperaba \`${c.v}\` aquí.`);
      }
      if (c.t === 'op' && c.v === '(') {
        if (this.query()) return { t: 'sub', v: { toks: this.body() } };
        const e = this.expr(); this.need(')', 'Falta cerrar un paréntesis.'); return e;
      }
      if (c.t === 'id') {
        if (!c.quoted && this.eat('(')) {
          const f = c.v.toUpperCase(); let d = false, args = [], star = false;
          if (this.eat('*')) star = true;
          else if (!this.is(')')) { d = this.eat('DISTINCT'); args.push(this.expr()); while (this.eat(',')) args.push(this.expr()); }
          this.need(')', `Falta cerrar el paréntesis de \`${f}\`.`);
          if (AGG.has(f)) {
            if (star && f !== 'COUNT') fail(`\`${f}(*)\` no existe: dile qué columna usar.`);
            if (!star && args.length !== 1) fail(`\`${f}\` necesita una columna entre paréntesis.`);
            if (this.is('OVER')) { if (d) fail('`DISTINCT` no se puede usar con `OVER`.'); return this.over(f, args, star); }
            return { t: 'agg', f, d, star, a: args[0] };
          }
          if (WIN.has(f)) { if (/^(LAG|LEAD|FIRST|LAST|NTILE)/.test(f) && !args.length) fail(`\`${f}\` necesita un valor entre paréntesis.`); return this.over(f, args, star); }
          if (!FN[f]) fail(`No conozco la función \`${f}\`.` + near(f, [...AGG, ...WIN, ...Object.keys(FN)]));
          if (!args.length) fail(`\`${f}\` necesita un valor entre paréntesis.`);
          return { t: 'fn', f, args };
        }
        if (this.eat('.')) {
          if (this.eat('*')) return { t: 'star', q: c.v };
          const n = this.c; if (n.t !== 'id') fail(`Después de \`${c.v}.\` va el nombre de una columna.`); this.i++;
          return { t: 'col', q: c.v, n: n.v };
        }
        return { t: 'col', n: c.v, quoted: c.quoted };
      }
      fail(c.v === '*' ? '`*` solo va en `SELECT *` o en `COUNT(*)`.' : `No esperaba \`${c.v}\` aquí.`);
    }
  }
  const str = v => typeof v === 'string' ? v : v == null ? v : String(v);
  const FN = {
    ROUND: (x, d = 0) => { const p = 10 ** d; return x == null ? null : Math.sign(x) * Math.round(Math.abs(x) * p + 1e-9) / p; },
    ABS: x => x == null ? null : Math.abs(x), UPPER: x => str(x)?.toUpperCase() ?? null, LOWER: x => str(x)?.toLowerCase() ?? null,
    LENGTH: x => str(x)?.length ?? null, COALESCE: (...a) => a.find(x => x != null) ?? null, NULLIF: (a, b) => a === b ? null : a,
    CONCAT: (...a) => a.map(x => x ?? '').join('')
  };

  const walk = (n, f) => { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) return n.forEach(x => walk(x, f)); if (n.t) f(n); for (const k in n) if (k !== 'v') walk(n[k], f); };
  const hasAgg = n => { let h = false; walk(n, x => { if (x.t === 'agg') h = true; }); return h; };

  function ctx(schema, subq) {
    const one = (n, r) => { if (!subq) fail('Aquí no se admiten subconsultas.'); const q = subq(n, r, schema); if (n.t !== 'exists' && q.cols.length !== 1) fail(`La subconsulta debe devolver una sola columna y devuelve ${q.cols.length}.`); return q; };
    const ints = new WeakMap(), W = { val: new WeakMap(), u: null };
    const names = () => [...new Set(schema.map(s => s.n))];
    const idx = n => {
      const m = []; schema.forEach((s, i) => { if (s.n === n.n.toLowerCase() && (!n.q || s.t === n.q.toLowerCase())) m.push(i); });
      if (n.q && !schema.some(s => s.t === n.q.toLowerCase())) fail(`No hay ninguna tabla llamada \`${n.q}\` en el FROM.`);
      if (!m.length) fail(n.quoted ? `Las comillas dobles son para nombres de columnas. Para texto usa simples: \`'${n.n}'\`.` : `No existe la columna \`${n.n}\`.` + near(n.n, names()));
      if (m.length > 1) fail(`\`${n.n}\` está en varias tablas. Aclara cuál: \`${schema[m[0]].t}.${n.n}\` o \`${schema[m[1]].t}.${n.n}\`.`);
      return m[0];
    };
    const sig = n => JSON.stringify(n, function (k, v) { return v && v.t === 'col' ? { t: 'ix', i: idx(v) } : v; });
    const isInt = n => n.t === 'lit' ? !!n.int : n.t === 'col' ? !!schema[idx(n)].int : n.t === 'neg' ? isInt(n.a) : n.t === 'bin' ? n.o !== '||' && isInt(n.a) && isInt(n.b)
      : n.t === 'agg' ? n.f === 'COUNT' || (n.f !== 'AVG' && isInt(n.a)) : n.t === 'fn' ? n.f === 'LENGTH' || (['ABS', 'COALESCE'].includes(n.f) && n.args.every(isInt)) : n.t === 'sub' ? !!ints.get(n) : n.t === 'win' ? RANK.has(n.f) || n.f === 'COUNT' || (n.f !== 'AVG' && isInt(n.args[0])) : false;
    const check = n => walk(n, x => { if (x.t === 'col') idx(x); });
    const num = (v, w) => { if (typeof v !== 'number') fail(`\`${w}\` necesita números y recibió ${typeof v === 'string' ? `el texto '${v}'` : 'otro tipo'}.`); return v; };
    const compare = (a, b) => {
      if (typeof a !== typeof b) {
        if (typeof a === 'number' && b.trim?.() !== '' && !isNaN(+b)) b = +b; else if (typeof b === 'number' && a.trim?.() !== '' && !isNaN(+a)) a = +a;
        else fail(`Estás comparando ${typeof a === 'number' ? 'un número' : `'${a}'`} con ${typeof b === 'number' ? 'un número' : `'${b}'`}: son tipos distintos.`);
      }
      return typeof a === 'string' ? a.localeCompare(b, 'es') : a - b;
    };
    // rows: filas del grupo (solo para agregados); g: { claves -> valor } de GROUP BY
    const ev = (n, r, rows, g) => {
      if (g && n.t !== 'lit' && n.t !== 'agg') { const s = sig(n); if (s in g) return g[s]; }
      const e = x => ev(x, r, rows, g);
      switch (n.t) {
        case 'lit': return n.v;
        case 'col': { const i = idx(n); if (g) fail(`\`${n.n}\` tiene varios valores por grupo: agrégala a \`GROUP BY\` o métela en \`SUM\`, \`MAX\`, etc.`); return r[i]; }
        case 'sub': { const q = one(n, r); if (q.rows.length > 1) fail(`La subconsulta devolvió ${q.rows.length} filas y aquí cabe un solo valor. ¿Querías usar \`IN\`?`); ints.set(n, q.int[0]); return q.rows.length ? q.rows[0][0] : null; }
        case 'insub': { const a = e(n.a), q = one(n, r); if (!q.rows.length) return false; if (a == null) return null; let nul = false; for (const [v] of q.rows) if (v == null) nul = true; else if (compare(a, v) === 0) return true; return nul ? null : false; }
        case 'exists': return one(n, r).rows.length > 0;
        case 'win': { const m = W.val.get(n); if (!m || !W.u) fail(`Las funciones de ventana se calculan en el \`SELECT\`, después de \`WHERE\` y \`HAVING\`. Para filtrar por \`${n.f}\`, ponla en una subconsulta.`); return m.get(W.u); }
        case 'star': fail('`tabla.*` va solo en el SELECT.');
        case 'neg': { const a = e(n.a); return a == null ? null : -num(a, '-'); }
        case 'bin': {
          const a = e(n.a), b = e(n.b); if (a == null || b == null) return null;
          if (n.o === '||') return String(a) + String(b);
          num(a, n.o); num(b, n.o);
          if ((n.o === '/' || n.o === '%') && b === 0) fail('División entre cero.');
          return n.o === '+' ? a + b : n.o === '-' ? a - b : n.o === '*' ? a * b : n.o === '%' ? a % b : isInt(n.a) && isInt(n.b) ? Math.trunc(a / b) : a / b;
        }
        case 'cmp': { const a = e(n.a), b = e(n.b); if (a == null || b == null) return null; const c = compare(a, b); return { '=': c === 0, '<>': c !== 0, '<': c < 0, '>': c > 0, '<=': c <= 0, '>=': c >= 0 }[n.o]; }
        case 'and': { const a = e(n.a), b = e(n.b); return a === false || b === false ? false : a == null || b == null ? null : true; }
        case 'or': { const a = e(n.a), b = e(n.b); return a === true || b === true ? true : a == null || b == null ? null : false; }
        case 'not': { const a = e(n.a); return a == null ? null : !a; }
        case 'isnull': return (e(n.a) == null) !== n.n;
        case 'in': { const a = e(n.a); if (a == null) return null; let nul = false; for (const x of n.l) { const v = e(x); if (v == null) nul = true; else if (compare(a, v) === 0) return true; } return nul ? null : false; }
        case 'like': { const a = e(n.a), b = e(n.b); if (a == null || b == null) return null; if (typeof a !== 'string') fail('`LIKE` compara texto, y esa columna es numérica.'); return new RegExp('^' + String(b).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '[\\s\\S]*').replace(/_/g, '[\\s\\S]') + '$', n.ci ? 'iu' : 'u').test(a); }
        case 'case': { for (const [w, t] of n.w) if (e(w) === true) return e(t); return n.e ? e(n.e) : null; }
        case 'fn': return FN[n.f](...n.args.map(e));
        case 'agg': {
          if (!rows) fail(`\`${n.f}\` resume un grupo, y aquí todavía no hay grupos. Para filtrar con \`${n.f}\` usa \`HAVING\`.`);
          if (n.star) return rows.length;
          if (hasAgg(n.a)) fail('No se puede meter una función de agregado dentro de otra.');
          let v = rows.map(x => ev(n.a, x.v)).filter(x => x != null);
          if (n.d) v = [...new Set(v)];
          if (n.f === 'COUNT') return v.length;
          if (!v.length) return null;
          if (n.f === 'SUM' || n.f === 'AVG') { const s = v.reduce((p, x) => p + num(x, n.f), 0); return n.f === 'SUM' ? s : s / v.length; }
          return v.reduce((p, x) => (n.f === 'MIN' ? compare(x, p) < 0 : compare(x, p) > 0) ? x : p);
        }
      }
    };
    // valores que muestra la explicación de cada fila: la lista de una subconsulta se enseña completa
    const leaf = (n, r, rows, g) => n.t === 'insub' ? one(n, r).rows.map(x => x[0]) : n.t === 'exists' ? one(n, r).rows.length : ev(n, r, rows, g);
    return { idx, sig, ev, check, compare, isInt, names, leaf, W };
  }

  const split = (t, sep) => { const o = [[]]; let d = 0; for (const x of t) { if (x.v === '(' && x.t === 'op') d++; if (x.v === ')' && x.t === 'op') d--; if (d <= 0 && x.t === 'op' && x.v === sep) { o[o.length - 1].sepLine = x.line; o.push([]); } else o[o.length - 1].push(x); } return o; };
  const show = t0 => { const t = []; for (let i = 0; i < t0.length; i++) { if (t0[i].v === '(' && ['SELECT', 'WITH'].includes(t0[i + 1]?.v)) { let d = 0; for (; i < t0.length; i++) { if (t0[i].v === '(') d++; if (t0[i].v === ')' && !--d) break; } t.push({ t: 'id', v: '(subconsulta)' }); } else t.push(t0[i]); } let s = ''; t.forEach((x, i) => { const p = t[i - 1], v = x.t === 'str' ? `'${x.v}'` : String(x.v); s += (p && !['(', '.'].includes(p.v) && ![')', ',', '.'].includes(x.v) && !(x.v === '(' && p.t === 'id') ? ' ' : '') + v; }); return s; };
  // escribe una condición con los valores de una fila en lugar de los nombres: total > 200 se vuelve 180 > 200
  const lit = v => v == null ? 'NULL' : typeof v === 'string' ? `'${v}'` : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(+v.toFixed(2));
  const fill = (n, leaf) => { const f = x => fill(x, leaf), par = x => x.t === 'or' || x.t === 'and' && !x.bt ? `(${f(x)})` : f(x), low = x => x.t === 'bin' && '+-||'.includes(x.o) ? `(${f(x)})` : f(x);
    switch (n.t) {
      case 'lit': return lit(n.v); case 'col': case 'agg': case 'sub': return lit(leaf(n)); case 'exists': return `EXISTS (${leaf(n)} ${leaf(n) === 1 ? 'fila' : 'filas'})`; case 'insub': { const l = leaf(n); return `${f(n.a)} IN (${l.slice(0, 6).map(lit).join(', ')}${l.length > 6 ? ', …' : ''})`; } case 'neg': return '-' + low(n.a);
      case 'bin': return '*/%'.includes(n.o) ? `${low(n.a)} ${n.o} ${low(n.b)}` : `${f(n.a)} ${n.o} ${f(n.b)}`; case 'cmp': return `${f(n.a)} ${n.o} ${f(n.b)}`;
      case 'and': return n.bt ? `${f(n.a.a)} BETWEEN ${f(n.a.b)} AND ${f(n.b.b)}` : `${par(n.a)} AND ${par(n.b)}`; case 'or': return `${f(n.a)} OR ${f(n.b)}`; case 'not': return `NOT ${par(n.a)}`;
      case 'isnull': return `${f(n.a)} IS ${n.n ? 'NOT ' : ''}NULL`; case 'in': return `${f(n.a)} IN (${n.l.map(f).join(', ')})`; case 'like': return `${f(n.a)} ${n.ci ? 'ILIKE' : 'LIKE'} ${f(n.b)}`;
      case 'fn': return `${n.f}(${n.args.map(f).join(', ')})`; default: return 'CASE …';
    } };
  const why = (e, v, leaf) => ({ t: fill(e, leaf), r: v == null ? null : v });
  const pl = (n, s, p) => `${n} ${n === 1 ? s : p}`;

  // Varias instrucciones separadas por `;`: cada una trabaja sobre cómo dejó las tablas la anterior.
  function run(src, tables) {
    const notes = [], frames = [], parts = [[]]; for (const t of lex(src)) t.t === 'op' && t.v === ';' ? parts.push([]) : parts[parts.length - 1].push(t);
    let db = Object.fromEntries(Object.entries(tables).map(([k, t]) => [k, { ...t, ids: t.rows.map((_, i) => k + ':' + i) }])), last = {};
    for (const p of parts) { if (!p.length) continue; const q = ['INSERT', 'UPDATE', 'DELETE'].includes(p[0].v) && p[0].t === 'kw' ? change(p, db, notes) : query(p, db, notes); q.frames.forEach(f => { f.q = f.q || q; f.db = f.db || db; frames.push(f); }); q.frames = q.frames.filter(f => f.q === q); db = q.db || db; last = q; }
    return { ...last, frames, notes, db };
  }
  // ejecuta una subconsulta; sus etapas quedan en `all` para mostrarlas antes de la consulta que la usa
  function nested(toks, tables) {
    const n = [], q = query(toks, tables, n); q.all = q.frames; q.all.forEach(f => { f.q = f.q || q; f.sub = (f.sub || 0) + 1; }); q.frames = q.all.filter(f => f.q === q); q.err = n[0]; return q;
  }
  const need = q => { if (q.err) { const e = new E(q.err.msg); e.line = q.err.line; throw e; } if (!q.res) fail('La subconsulta todavía no devuelve nada.'); return q; };
  const derived = (q, name) => ({ cols: q.res.cols, int: q.res.int, rows: q.res.rows, ids: q.res.rows.map((_, i) => `${name}:${i}`), o: q.res.o, from: q.res.from, srcs: q.res.srcs });
  const subRunner = (tables, push) => { const memo = new WeakMap(); return (n, r, schema) => {
    const tk = n.v.toks, mine = new Set(); tk.forEach((t, i) => { if (t.t === 'kw' && (t.v === 'FROM' || t.v === 'JOIN')) { for (const x of [tk[i + 1], tk[i + 2]?.v === 'AS' ? tk[i + 3] : tk[i + 2]]) if (x?.t === 'id') mine.add(x.v.toLowerCase()); } });
    const out = new Set(schema.map(s => s.t)), refs = tk.map((t, i) => t.t === 'id' && tk[i + 1]?.v === '.' && tk[i + 2]?.t === 'id' && out.has(t.v.toLowerCase()) && !mine.has(t.v.toLowerCase()) ? i : -1).filter(i => i >= 0);
    let m = memo.get(n); if (!m) memo.set(n, m = new Map());
    // correlacionada: se repite por cada fila de fuera, con los valores de esa fila en lugar de sus nombres
    const val = i => { const c = tk[i + 2].v.toLowerCase(), k = schema.findIndex(s => s.t === tk[i].v.toLowerCase() && s.n === c); if (k < 0) fail(`No existe la columna \`${tk[i].v}.${tk[i + 2].v}\`.`); return r?.[k] ?? null; }, vals = refs.map(val), key = JSON.stringify(vals);
    if (!m.has(key)) { const t2 = []; for (let i = 0; i < tk.length; i++) { const j = refs.indexOf(i); if (j < 0) { t2.push(tk[i]); continue; } const v = vals[j], line = tk[i].line; if (v == null) t2.push({ t: 'kw', v: 'NULL', line }); else if (typeof v === 'number' && v < 0) t2.push({ t: 'op', v: '(', line }, { t: 'op', v: '-', line }, { t: 'num', v: -v, int: Number.isInteger(v), line }, { t: 'op', v: ')', line }); else t2.push({ t: typeof v === 'number' ? 'num' : 'str', v, int: Number.isInteger(v), line }); i += 2; }
      const q = nested(t2, tables); if (!refs.length || !m.size) { if (refs.length && q.all.length) q.all[0].say = 'Esta subconsulta se repite una vez por cada fila de fuera. Así es la primera vuelta. ' + q.all[0].say; push(q.all); } m.set(key, need(q).res); }
    return m.get(key); }; };
  function change(toks, db, notes) {
    const frames = [], op = toks[0].v, L0 = toks[0].line, q = { frames, colorKey: null, aggCol: null };
    const F = (name, a, b, o) => frames.push({ name, line: a, last: b, srcs: [tn], ...o }); let tn = null, line = toks[toks.length - 1].line;
    try {
      const wi = toks.findIndex(t => t.t === 'kw' && t.v === 'WHERE'), head = wi < 0 ? toks : toks.slice(0, wi), p = new P(head); p.i = 1;
      if (op === 'DELETE') p.need('FROM', 'Después de `DELETE` va `FROM` y la tabla.'); if (op === 'INSERT') p.need('INTO', 'Después de `INSERT` va `INTO` y la tabla.');
      p.bad(); if (p.c.t !== 'id') fail('Falta el nombre de la tabla.'); tn = p.c.v.toLowerCase(); const tl = p.c.line; p.i++; const T = db[tn];
      if (!T) { const w = tn; tn = null; fail(`No existe la tabla \`${w}\`.` + near(w, Object.keys(db))); }
      const schema = T.cols.map((n, i) => ({ t: tn, n, int: T.rows.every(r => r[i] == null || Number.isInteger(r[i])) })), C = ctx(schema, subRunner(db, l => frames.push(...l))), all = T.rows.map((v, i) => ({ id: T.ids[i], o: [T.ids[i]], v })), isNum = i => T.rows.some(r => typeof r[i] === 'number');
      const ok = (i, v) => { if (v != null && (typeof v === 'number') !== isNum(i)) fail(`\`${T.cols[i]}\` guarda ${isNum(i) ? 'números' : 'texto'} y le diste ${typeof v === 'number' ? v : `'${v}'`}.`); return v; };
      const save = (rows, ids) => { q.db = { ...db, [tn]: { cols: T.cols, rows, ids } }; return q.db; };
      if (op === 'INSERT') {
        F('INSERT', L0, tl, { rows: all, schema, ann: pl(all.length, 'fila', 'filas'), say: `Abre la tabla \`${tn}\` para agregarle filas.` });
        let cols = T.cols.map((_, i) => i); if (p.eat('(')) { cols = []; do { if (p.c.t !== 'id') fail('Aquí va el nombre de una columna.'); cols.push(C.idx({ t: 'col', n: p.c.v })); p.i++; } while (p.eat(',')); p.need(')', 'Falta cerrar la lista de columnas.'); }
        const vl = p.c.line; p.need('VALUES', 'Falta `VALUES` con los datos entre paréntesis.'); const add = [];
        do { p.need('(', 'Los valores van entre paréntesis.'); const v = Array(T.cols.length).fill(null); let k = 0; do { const e = p.expr(); if (k >= cols.length) fail(`Diste más valores que columnas (${cols.length}).`); v[cols[k]] = ok(cols[k], ctx([]).ev(e, [])); k++; } while (p.eat(',')); p.need(')', 'Falta cerrar el paréntesis de los valores.'); if (k < cols.length) fail(`Faltan valores: hay ${cols.length} columnas y diste ${k}.`); add.push(v); } while (p.eat(','));
        p.end(); if (wi >= 0) fail('`INSERT` no lleva `WHERE`.');
        const ids = add.map((_, i) => `${tn}:n${T.rows.length + i}`), rows = [...all, ...add.map((v, i) => ({ id: ids[i], o: [ids[i]], v }))];
        F('VALUES', vl, line, { rows, schema, db: save([...T.rows, ...add], [...T.ids, ...ids]), ann: `${all.length} → ${pl(rows.length, 'fila', 'filas')}`, say: `Agrega ${pl(add.length, 'fila nueva', 'filas nuevas')} a \`${tn}\`. Las columnas que no mencionas quedan en NULL.` }); return q;
      }
      F(op === 'DELETE' ? 'TABLA' : op, L0, tl, { rows: all, schema, ann: op === 'DELETE' ? '' : pl(all.length, 'fila', 'filas'), say: `Abre la tabla \`${tn}\`.` + (op === 'UPDATE' ? ' Falta decir qué cambia, con `SET`.' : '') });
      let set = [], sl = tl, sz = tl;
      if (op === 'UPDATE') { sl = p.c.line ?? line; p.need('SET', 'Falta `SET` con lo que quieres cambiar.'); do { if (p.c.t !== 'id') fail('Después de `SET` va una columna.'); const i = C.idx({ t: 'col', n: p.c.v }); p.i++; p.need('=', 'Falta `=` con el valor nuevo.'); const e = p.expr(); if (hasAgg(e)) fail('`SET` trabaja fila por fila: no admite agregados.'); C.check(e); set.push([i, e]); } while (p.eat(',')); sz = head[head.length - 1].line; }
      p.end(); let hit = all.map(() => true);
      if (wi >= 0) { // si el WHERE está incompleto no se aplica nada: así no se borra todo por accidente
        const wt = toks.slice(wi + 1); if (!wt.length) fail('`WHERE` necesita una condición.'); const w = new P(wt), e = w.expr(); w.end(); if (hasAgg(e)) fail('`WHERE` trabaja fila por fila: no admite agregados.'); C.check(e);
        hit = all.map(r => { const v = C.ev(e, r.v); r.why = why(e, v, n => C.leaf(n, r.v)); if (v != null && typeof v !== 'boolean') fail('La condición debe dar verdadero o falso.'); return v === true; }); const n = hit.filter(Boolean).length;
        F('WHERE', toks[wi].line, line, { rows: all.map((r, i) => ({ ...r, out: !hit[i] })), schema, cond: show(wt), ann: pl(n, 'fila elegida', 'filas elegidas'), say: `Elige a qué filas les toca: ${n} de ${all.length} cumplen \`${show(wt)}\`.` });
      }
      const n = hit.filter(Boolean).length, warn = wi < 0 ? ' Sin `WHERE` afecta a toda la tabla.' : '';
      if (op === 'DELETE') F('DELETE', L0, tl, { rows: all.map((r, i) => ({ ...r, out: hit[i] })), schema, db: save(T.rows.filter((_, i) => !hit[i]), T.ids.filter((_, i) => !hit[i])), ann: `−${pl(n, 'fila', 'filas')}`, say: `Borra ${pl(n, 'fila', 'filas')} de \`${tn}\`: quedan ${all.length - n}.${warn}` });
      else { const nv = all.map((r, i) => { if (!hit[i]) return r.v; const v = [...r.v]; set.forEach(([k, e]) => v[k] = ok(k, C.ev(e, r.v))); return v; }); F('SET', sl, sz, { rows: all.map((r, i) => ({ ...r, v: nv[i] })), schema, db: save(nv, T.ids), ann: pl(n, 'fila cambiada', 'filas cambiadas'), say: `Escribe el valor nuevo de ${set.map(x => `\`${T.cols[x[0]]}\``).join(', ')} en ${pl(n, 'fila', 'filas')}.${warn}` }); }
    } catch (e) { if (!(e instanceof E)) throw e; notes.push({ line, msg: e.message }); }
    return q;
  }
  function query(toks, tables, notes) {
    const frames = [], srcs = [], shown = new Set(), push = l => { for (const f of l) { const k = f.name + f.line + f.last + f.ann; if (!shown.has(k)) { shown.add(k); frames.push(f); } } };
    if (toks[0]?.v === 'WITH' && toks[0].t === 'kw') { // cada CTE se calcula primero y queda como una tabla más
      const p = new P(toks); p.i = 1; tables = { ...tables };
      try { do { if (p.word('RECURSIVE')) fail('Este laboratorio no incluye `WITH RECURSIVE`.'); if (p.c.t !== 'id') fail('Después de `WITH` va un nombre: `WITH resumen AS (…)`.'); const name = p.c.v.toLowerCase(); p.i++; p.need('AS', `Falta \`AS (\` después de \`${name}\`.`); p.need('(', 'La consulta del `WITH` va entre paréntesis.'); LIVE = t => push(nested(t, tables).all); const b = p.body(), q = nested(b, tables); push(q.all); tables[name] = derived(need(q), name); } while (p.eat(',')); if (p.c.t === 'eof') fail('Falta la consulta final, la que usa lo que preparaste en `WITH`.'); }
      catch (e) { if (!(e instanceof E)) throw e; notes.push({ line: e.line ?? toks[Math.min(p.i, toks.length) - 1].line, msg: e.message }); return { frames, notes }; } finally { LIVE = null; }
      toks = toks.slice(p.i);
    }
    const subq = subRunner(tables, push); LIVE = t => push(nested(t, tables).all); try { return core(); } finally { LIVE = null; }
    function core() {
    const note = (line, msg) => notes.push({ line: line ?? 0, msg });

    // 1. partir en cláusulas
    const cl = {}, joins = []; let cur = null, depth = 0;
    const start = (k, t) => { cur = { k, line: t.line, last: t.line, t: [] }; if (k === 'JOIN') joins.push(cur); else if (cl[k]) note(t.line, `\`${k}\` aparece dos veces.`); else cl[k] = cur; };
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i], nx = toks[i + 1];
      if (t.t === 'op') { if (t.v === '(') depth++; if (t.v === ')') depth--; }
      if (t.t === 'kw' && depth <= 0) {
        if (t.v === 'UNION') { note(t.line, `Este laboratorio todavía no incluye \`${t.v}\`.`); break; }
        if (['SELECT', 'FROM', 'WHERE', 'HAVING', 'LIMIT', 'OFFSET'].includes(t.v)) { start(t.v, t); continue; }
        if (t.v === 'GROUP' || t.v === 'ORDER') { if (nx?.v === 'BY') { start(t.v, t); i++; cur.last = nx.line; } else { note(t.line, `Después de \`${t.v}\` va \`BY\`.`); cur = { t: [], dead: 1 }; } continue; }
        if (['JOIN', 'INNER', 'LEFT', 'RIGHT', 'FULL', 'CROSS'].includes(t.v)) {
          let j = i, type = t.v === 'JOIN' ? 'INNER' : t.v; if (t.v !== 'JOIN') { j++; if (toks[j]?.v === 'OUTER') j++; if (toks[j]?.v !== 'JOIN') { note(t.line, `Después de \`${t.v}\` falta \`JOIN\`.`); cur = { t: [], dead: 1 }; continue; } }
          start('JOIN', t); cur.type = type; i = j; cur.last = toks[j].line; continue;
        }
      }
      if (!cur) { note(t.line, t.t === 'err' ? t.v : 'Una consulta empieza con `SELECT`.' + (t.t === 'id' ? near(t.v, KW) : '')); cur = { t: [], dead: 1 }; }
      cur.t.push(t); cur.last = t.line;
    }
    const seq = ['SELECT', 'FROM', 'WHERE', 'GROUP', 'HAVING', 'ORDER', 'LIMIT'].filter(k => cl[k]);
    seq.forEach((k, i) => { const p = seq[i - 1]; if (p && cl[k].line < cl[p].line) note(cl[k].line, `\`${k}\` se escribe después de \`${p}\`.`); });
    const guard = (c, f) => { try { return f(); } catch (e) { if (!(e instanceof E)) throw e; note(e.line ?? c.last ?? c.line, e.message); } };
    const F = (c, name, o) => frames.push({ name, line: c.line, last: c.last, srcs: [...srcs], ...o });

    // 2. FROM
    let schema = [], rows = null, C;
    const tbl = (p, c) => {
      p.bad(); let sub = null; if (p.eat('(')) { if (!p.query()) fail('Dentro de este paréntesis va una consulta que empiece con `SELECT`.'); const b = p.body(), q = nested(b, tables); push(q.all); sub = need(q); p.k = [...p.k.slice(0, p.i), ...p.k.slice(p.i)]; }
      const n = sub ? { t: 'id', v: 'subconsulta' } : p.c; if (n.t !== 'id') fail(`Falta el nombre de la tabla: ${Object.keys(tables).map(x => `\`${x}\``).join(' o ')}.`); if (!sub) p.i++;
      const T = sub ? derived(sub, 's' + frames.length) : tables[n.v.toLowerCase()]; if (!T) fail(`No existe la tabla \`${n.v}\`.` + (near(n.v, Object.keys(tables)) || ` Hay ${Object.keys(tables).map(x => `\`${x}\``).join(' y ')}.`));
      let a = n.v.toLowerCase(); const as = p.eat('AS');
      if (p.c.t === 'id') {
        const w = p.c.v, m = near(w, ['WHERE', 'GROUP', 'ORDER', 'JOIN', 'LIMIT', 'LEFT', 'HAVING']);
        if (m && w.length > 3) { note(p.c.line, `No reconozco \`${w}\`.${m}`); p.k = p.k.slice(0, p.i); } else { a = w.toLowerCase(); p.i++; }
      } else if (as) note(c.last, 'Después de `AS` va el alias.');
      return { T, a, name: n.v.toLowerCase(), sch: T.cols.map((x, i) => ({ t: a, n: x, int: T.int ? T.int[i] : T.rows.every(r => r[i] == null || Number.isInteger(r[i])) && T.rows.some(r => r[i] != null) })) };
    };
    let base = null;
    if (cl.FROM) guard(cl.FROM, () => {
      const p = new P(cl.FROM.t); base = tbl(p, cl.FROM); schema = base.sch;
      srcs.push(...(base.T.srcs || [base.name])); rows = base.T.rows.map((v, i) => ({ id: base.T.ids[i], from: base.T.from?.[i], o: base.T.o?.[i] || [base.T.ids[i]], v, src: i }));
      try { p.end(); } catch (e) { note(cl.FROM.last, e.message); }
      F({ line: cl.FROM.line, last: cl.FROM.t[Math.min(p.i, p.k.length) - 1].line }, 'FROM', { rows, schema, ann: pl(rows.length, 'fila', 'filas'), say: `Trae la tabla \`${base.name}\`: ${pl(rows.length, 'fila', 'filas')}. Cada bloque es una fila.` });
    });
    if (!rows) {
      if (!cl.FROM && cl.SELECT && cl.SELECT.t.length) {
        const lit = guard(cl.SELECT, () => { const c0 = ctx([]); return split(cl.SELECT.t, ',').map(t => { if (t.some(x => x.t === 'id' && !FN[x.v.toUpperCase()] || x.v === '*' && t.length === 1)) return null; const p = new P(t), e = p.expr(); if (p.eat('AS')) p.i++; p.end(); return c0.ev(e, []); }); });
        if (lit && !lit.includes(null)) F(cl.SELECT, 'SELECT', { units: [{ ids: ['x0'], row: lit, val: lit.find(x => typeof x === 'number') ?? 1 }], cols: lit.map((_, i) => 'valor' + (i + 1)), ann: '1 fila', say: 'Sin `FROM` no hay tabla: SQL solo calcula el valor.' });
        else if (lit) note(cl.SELECT.last, 'Falta decir de qué tabla: `FROM ventas`.');
      }
      const lf = frames.find(f => f.name === 'SELECT' && !f.q); return { frames, notes, res: !cl.FROM && lf ? { cols: lf.cols, int: lf.units[0].row.map(Number.isInteger), rows: [lf.units[0].row], o: [[]], from: ['x0'], srcs } : null };
    }

    // 3. JOIN
    for (const j of joins) guard(j, () => {
      const p = new P(j.t), R = tbl(p, j); if (schema.some(s => s.t === R.a)) fail(`Ya hay una tabla llamada \`${R.a}\`. Ponle un alias distinto.`);
      const sch = [...schema, ...R.sch]; let on = null; const c = ctx(sch, subq);
      if (j.type !== 'CROSS') { p.need('ON', 'Falta decir cómo se unen: `ON tabla1.columna = tabla2.columna`.'); on = p.expr(); if (hasAgg(on)) fail('`ON` no admite funciones de agregado.'); c.check(on); }
      p.end();
      const out = [], lost = [], used = new Set(), nl = Array(schema.length).fill(null), nr = Array(R.sch.length).fill(null);
      for (const l of rows) { let m = 0; R.T.rows.forEach((r, i) => { const v = [...l.v, ...r]; if (!on || c.ev(on, v) === true) { out.push({ id: m ? `${l.id}_${i}` : l.id, from: l.id, v, src: l.src, cap: i, o: [...l.o, ...(R.T.o?.[i] || [R.T.ids[i]])] }); used.add(i); m++; } });
        if (!m) { if (j.type === 'LEFT' || j.type === 'FULL') out.push({ ...l, v: [...l.v, ...nr], cap: -1 }); else lost.push({ ...l, v: [...l.v, ...nr], out: true }); } }
      if (j.type === 'RIGHT' || j.type === 'FULL') R.T.rows.forEach((r, i) => { if (!used.has(i)) out.push({ id: 'r' + i, v: [...nl, ...r], cap: i, src: i, o: R.T.o?.[i] || [R.T.ids[i]] }); });
      if (out.length > 120) fail(`Esa unión produce ${out.length} filas: demasiadas para dibujarlas aquí.`);
      const b = rows.length, nul = out.filter(x => x.cap === -1).length, extra = out.length > b; schema = sch; rows = out; srcs.push(...(R.T.srcs || [R.name]));
      F(j, 'JOIN', { rows: [...out, ...lost], schema, ann: `${b} → ${pl(out.length, 'fila', 'filas')}`,
        say: `Cada fila busca su pareja en \`${R.name}\` y se lleva sus columnas (la tapa de color).` + (lost.length ? ` ${pl(lost.length, 'fila no encontró', 'filas no encontraron')} pareja y ${lost.length === 1 ? 'sale' : 'salen'}.` : '') + (nul ? ` ${pl(nul, 'fila se queda', 'filas se quedan')} sin pareja: sus columnas nuevas valen NULL.` : '') + (extra ? ' Ojo: una fila con varias parejas se repite.' : '') });
    });
    C = ctx(schema, subq);

    // 4. WHERE, condición por condición
    const aliases = () => cl.SELECT ? cl.SELECT.t.filter((t, i, a) => a[i - 1]?.v === 'AS').map(t => String(t.v).toLowerCase()) : [];
    const aliasErr = (e, where) => { const m = /No existe la columna `([^`]+)`/.exec(e.message); if (m && aliases().includes(m[1].toLowerCase())) e.message = `\`${m[1]}\` es un alias del SELECT, y ${where} se ejecuta antes. Repite la expresión original.`; throw e; };
    const conds = c => { let t = c.t; if (!t.length) fail(`\`${c.k}\` necesita una condición.`);
      for (;;) { try { const p = new P(t), e = p.expr(); p.end(); const l = []; const f = n => n.t === 'and' && !n.bt ? (f(n.a), f(n.b)) : l.push(n); f(e); return { l, t }; }
        catch (e) { // lo último está a medio escribir: conserva la parte que ya era una condición completa
          if (!(e instanceof E)) throw e; note(c.last, e.message); const live = LIVE; LIVE = null;
          try { for (let k = t.length - 1; k > 0; k--) { try { const p = new P(t.slice(0, k)), n = p.expr(); p.end(); if (!['cmp', 'and', 'or', 'not', 'isnull', 'in', 'like', 'insub', 'exists'].includes(n.t)) continue; const l = [], f = n => n.t === 'and' && !n.bt ? (f(n.a), f(n.b)) : l.push(n); f(n); return { l, t: t.slice(0, k) }; } catch (z) { if (!(z instanceof E)) throw z; } } } finally { LIVE = live; }
          return { l: [], t: [] }; } } };
    // texto y línea de cada condición unida con AND
    const parts = (t, n) => { const o = [[]]; let d = 0, bt = false; for (const x of t) { if (x.v === '(') d++; if (x.v === ')') d--; if (!d && x.v === 'BETWEEN') bt = true; if (!d && x.t === 'kw' && x.v === 'AND') { if (bt) bt = false; else { o.push([]); o[o.length - 1].line = x.line; continue; } } o[o.length - 1].push(x); } return o.length === n ? o : null; };
    if (cl.WHERE) guard(cl.WHERE, () => {
      const { l, t } = conds(cl.WHERE), ps = parts(t, l.length);
      l.forEach((e, i) => {
        const tk = ps ? ps[i] : t, line = ps && i ? tk.line : cl.WHERE.line, last = tk.length ? tk[tk.length - 1].line : line;
        guard({ line, last }, () => {
          if (hasAgg(e)) fail('En `WHERE` todavía no hay grupos. Para filtrar con un agregado usa `HAVING`.');
          let nul = 0; const b = rows.length, m = rows.map(r => { let v; try { v = C.ev(e, r.v); } catch (x) { aliasErr(x, '`WHERE`'); } if (v == null) nul++; if (v != null && typeof v !== 'boolean') fail('La condición debe dar verdadero o falso. ¿Falta comparar con algo?'); return { ...r, out: v !== true, why: why(e, v, n => C.leaf(n, r.v)) }; });
          if (!b) C.check(e);
          rows = m.filter(r => !r.out);
          F({ line, last }, i ? 'AND' : 'WHERE', { rows: m, schema, cond: show(tk), ann: `${b} → ${pl(rows.length, 'fila', 'filas')}`, say: `Revisa cada fila: ¿\`${show(tk)}\`? Pasan ${rows.length} de ${b}; las demás quedan aplanadas.` + (nul ? ` En ${pl(nul, 'fila', 'filas')} hay NULL: comparar con NULL no da verdadero, así que no ${nul === 1 ? 'pasa' : 'pasan'}.` : '') });
        });
      });
    });

    // 5. SELECT: analizar columnas (se ejecuta más tarde)
    let items = [], distinct = false;
    if (cl.SELECT) {
      let t = cl.SELECT.t; if (t[0]?.v === 'DISTINCT') { distinct = true; t = t.slice(1); }
      const ps = split(t, ',');
      if (!t.length) note(cl.SELECT.last, 'Falta decir qué columnas quieres. Usa `*` para verlas todas.');
      else ps.forEach((q, i) => {
        const line = q.length ? q[q.length - 1].line : (ps[i - 1]?.sepLine ?? cl.SELECT.last);
        guard({ line }, () => {
          if (!q.length) fail('Sobra una coma, o falta una columna.');
          if (q.length === 1 && q[0].v === '*') { schema.forEach((s, k) => items.push({ e: { t: 'col', q: s.t, n: s.n }, name: s.n, star: 1 })); return; }
          const p = new P(q), e = p.expr();
          if (e.t === 'star') { p.end(); const z = schema.filter(s => s.t === e.q.toLowerCase()); if (!z.length) fail(`No hay ninguna tabla \`${e.q}\`.`); z.forEach(s => items.push({ e: { t: 'col', q: s.t, n: s.n }, name: s.n, star: 1 })); return; }
          let name = e.t === 'col' ? e.n.toLowerCase() : e.t === 'agg' || e.t === 'fn' || e.t === 'win' ? e.f.toLowerCase() : e.t === 'case' ? 'case' : '?column?', alias = false;
          if (p.eat('AS')) { if (p.c.t !== 'id') fail('Después de `AS` va el nombre nuevo.'); name = p.c.v.toLowerCase(); alias = true; p.i++; } else if (p.c.t === 'id') { name = p.c.v.toLowerCase(); alias = true; p.i++; }
          p.end(); C.check(e); items.push({ e, name, alias, line, first: q[0].line });
        });
      });
    }

    // 6. GROUP BY / HAVING
    let keys = null, units;
    if (cl.GROUP) guard(cl.GROUP, () => {
      const ks = []; if (!cl.GROUP.t.length) fail('Falta decir por qué columna agrupar.');
      split(cl.GROUP.t, ',').forEach(q => guard(cl.GROUP, () => {
        if (!q.length) fail('Falta una columna después de la coma.');
        const p = new P(q); let e = p.expr(); try { p.end(); } catch (z) { note(cl.GROUP.last, z.message); }
        if (e.t === 'lit' && e.int) { if (!items[e.v - 1]) fail(`El SELECT no tiene columna número ${e.v}.`); e = items[e.v - 1].e; }
        else if (e.t === 'col' && !e.q && !schema.some(s => s.n === e.n.toLowerCase())) { const it = items.find(x => x.alias && x.name === e.n.toLowerCase()); if (it) e = it.e; }
        if (hasAgg(e)) fail('No se agrupa por un agregado: agrupa por una columna.');
        C.check(e); ks.push({ e, label: p.i ? show(q.slice(0, p.i)) : show(q) });
      }));
      if (ks.length) keys = ks;
    });
    const grouped = keys || items.some(x => hasAgg(x.e)) || (cl.HAVING && !keys);
    if (grouped) {
      const m = new Map();
      if (!keys) m.set('', { rows, g: {}, kv: [] });
      else for (const r of rows) { const kv = keys.map(k => C.ev(k.e, r.v)), s = JSON.stringify(kv); if (!m.has(s)) m.set(s, { rows: [], kv, g: Object.fromEntries(keys.map((k, i) => [C.sig(k.e), kv[i]])) }); m.get(s).rows.push(r); }
      units = [...m.values()].map(x => ({ ...x, ids: x.rows.map(r => r.id), label: x.kv.map(v => v ?? 'NULL').join(' · ') }));
      const c = cl.GROUP && keys ? cl.GROUP : null;
      if (c) F(c, 'GROUP BY', { units, schema, keys: keys.map(k => k.label), ann: pl(units.length, 'grupo', 'grupos'), say: `Junta las filas que comparten \`${keys.map(k => k.label).join(', ')}\`: de ${pl(rows.length, 'fila', 'filas')} salen ${pl(units.length, 'grupo', 'grupos')}, uno por torre.` });
      if (cl.HAVING) guard(cl.HAVING, () => {
        const { l, t } = conds(cl.HAVING); if (!l.length) return; const b = units.length;
        const all = l.reduce((a, b) => ({ t: 'and', a, b })), u = units.map(x => { let v; try { v = C.ev(all, x.rows[0]?.v ?? [], x.rows, x.g); } catch (z) { aliasErr(z, '`HAVING`'); } return { ...x, out: v !== true, why: why(all, v, n => C.leaf(n, x.rows[0]?.v, x.rows, x.g)) }; });
        units = u.filter(x => !x.out);
        F(cl.HAVING, 'HAVING', { units: u, schema, cond: show(t), ann: `${b} → ${pl(units.length, 'grupo', 'grupos')}`, say: `Filtra grupos completos: ¿\`${show(t)}\`? Quedan ${units.length} de ${b}. \`WHERE\` filtra filas; \`HAVING\`, grupos.` });
      });
    } else units = rows.map(r => ({ ids: [r.id], rows: [r], cap: r.cap }));

    // 7. SELECT
    if (!cl.SELECT) { note(cl.FROM.last, 'Falta el `SELECT`: di qué columnas quieres ver.'); return done(); }
    // 6b. funciones de ventana: cada fila conserva su lugar, pero mira a las demás de su grupo
    const raw = (e, u) => { C.W.u = null; return C.ev(e, u.rows[0]?.v ?? [], grouped ? u.rows : null, grouped ? u.g : null); };
    const cmpK = (n, a, b) => { for (let i = 0; i < n.ord.length; i++) { const o = n.ord[i], x = a[i], y = b[i]; if (x == null || y == null) { if (x == null && y == null) continue; return (x == null) === o.nf ? -1 : 1; } const c = C.compare(x, y); if (c) return o.desc ? -c : c; } return 0; };
    function windows(e, it) { walk(e, n => { if (n.t !== 'win' || C.W.val.has(n)) return;
      const groups = new Map(), val = new Map(), note1 = new Map(); units.forEach((u, i) => { const p = n.part.map(x => raw(x, u)), k = JSON.stringify(p); if (!groups.has(k)) groups.set(k, { p, l: [] }); groups.get(k).l.push({ u, i, k: n.ord.map(o => raw(o.e, u)) }); });
      const sq = v => v == null ? 'NULL' : typeof v === 'number' ? String(+v.toFixed(2)) : String(v), few = (l, s) => l.length > 5 ? [...l.slice(0, 2), '…', ...l.slice(-2)].join(s) : l.join(s);
      for (const { l } of groups.values()) { l.sort((a, b) => cmpK(n, a.k, b.k) || a.i - b.i); const N = l.length; let rk = 1, dr = 0;
        l.forEach((q, i) => { const peer = i && !cmpK(n, l[i - 1].k, q.k); if (!peer) { rk = i + 1; dr++; } let v, w;
          if (n.f === 'ROW_NUMBER') { v = i + 1; w = `fila ${v} de ${N}`; } else if (n.f === 'RANK') { v = rk; w = peer ? `empata en el lugar ${v}` : `lugar ${v} de ${N}`; } else if (n.f === 'DENSE_RANK') { v = dr; w = peer ? `empata en el lugar ${v}` : `lugar ${v}, sin saltos`; }
          else if (n.f === 'NTILE') { const k = raw(n.args[0], q.u); if (!Number.isInteger(k) || k < 1) fail('`NTILE` necesita un número entero mayor que cero.'); const b = Math.floor(N / k), x = N % k; v = i < x * (b + 1) ? Math.floor(i / (b + 1)) + 1 : x + Math.floor((i - x * (b + 1)) / b) + 1; w = `bloque ${v} de ${k}`; }
          else if (n.f === 'LAG' || n.f === 'LEAD') { const d = n.args[1] ? raw(n.args[1], q.u) : 1, o = l[i + (n.f === 'LAG' ? -d : d)]; v = o ? raw(n.args[0], o.u) : n.args[2] ? raw(n.args[2], q.u) : null; w = o ? `${d === 1 ? 'la' : d} ${n.f === 'LAG' ? 'de antes' : 'de después'}: ${sq(v)}` : n.f === 'LAG' ? 'no hay fila antes' : 'no hay fila después'; }
          else { let a = 0, b = N - 1; if (n.fr) { a = Math.max(0, i + n.fr[0]); b = Math.min(N - 1, i + n.fr[1]); } else if (n.ord.length) { b = i; while (b + 1 < N && !cmpK(n, l[b + 1].k, q.k)) b++; } const f = l.slice(a, b + 1);
            if (n.f === 'FIRST_VALUE' || n.f === 'LAST_VALUE') { v = f.length ? raw(n.args[0], (n.f[0] === 'F' ? f[0] : f[f.length - 1]).u) : null; w = `${n.f[0] === 'F' ? 'primera' : 'última'} de ${f.length}: ${sq(v)}`; }
            else { const xs = n.star ? f.map(() => 1) : f.map(z => raw(n.args[0], z.u)).filter(z => z != null); if (n.f === 'COUNT') { v = xs.length; w = `cuenta ${pl(v, 'fila', 'filas')}`; } else if (!xs.length) { v = null; w = 'ninguna fila'; } else if (n.f === 'SUM' || n.f === 'AVG') { if (xs.some(z => typeof z !== 'number')) fail(`\`${n.f}\` necesita números.`); v = xs.reduce((p, z) => p + z, 0) / (n.f === 'AVG' ? xs.length : 1); w = n.f === 'SUM' ? few(xs.map(sq), ' + ') : `(${few(xs.map(sq), ' + ')}) / ${xs.length}`; } else { v = xs.reduce((p, z) => (n.f === 'MIN' ? C.compare(z, p) < 0 : C.compare(z, p) > 0) ? z : p); w = `${n.f === 'MIN' ? 'menor' : 'mayor'} de ${xs.length}`; } } }
          val.set(q.u, v); note1.set(q.u, w); q.v = v; }); }
      C.W.val.set(n, val);
      const lab = x => x.t === 'col' ? x.n.toLowerCase() : 'valor', rank = RANK.has(n.f), src = rank || !n.args.length ? n.ord[0]?.e : n.args[0], hn = rank ? (src ? lab(src) : null) : it.name, lanes = [...groups.values()], U = [];
      lanes.forEach((g, z) => g.l.forEach((q, x) => { const hv = rank ? (src ? q.k[0] : 1) : q.v, base = src && !rank ? raw(src, q.u) : null; U.push({ ...q.u, lane: z, pos: x, val: typeof hv === 'number' ? hv : null, res: q.v, label: g.p.map(v => v ?? 'NULL').join(' · '), why: { t: note1.get(q.u) }, row: [...g.p, ...q.k, ...(src && !rank && !n.ord.some(o => C.sig(o.e) === C.sig(src)) ? [base] : []), q.v] }); }));
      F({ line: it.first ?? it.line ?? cl.SELECT.line, last: it.line ?? cl.SELECT.line }, 'OVER', { units: U, schema, lanes: lanes.length, cols: [...n.part.map(lab), ...n.ord.map(o => lab(o.e)), ...(src && !rank && !n.ord.some(o => C.sig(o.e) === C.sig(src)) ? [lab(src)] : []), it.name], metric: hn, cond: 'qué mira', ann: pl(lanes.length, 'ventana', 'ventanas'),
        say: `\`${n.f}\` no junta filas: cada una se queda y mira a ${n.part.length ? `las que comparten \`${n.part.map(lab).join(', ')}\`` : 'todas las demás'}${n.ord.length ? `, en orden de \`${n.ord.map(o => lab(o.e)).join(', ')}\`` : ''}. ${n.part.length ? 'Cada hilera es una ventana.' : 'Hay una sola ventana.'}` }); }); }
    const good = [];
    for (const it of items) guard({ line: it.line ?? cl.SELECT.last }, () => { windows(it.e, it); units.forEach(u => C.ev((C.W.u = u, it.e), u.rows[0]?.v ?? [], grouped ? u.rows : null, grouped ? u.g : null)); good.push(it); });
    items = good; if (!items.length) return done();
    const evU = (e, u) => C.ev((C.W.u = u, e), u.rows[0]?.v ?? [], grouped ? u.rows : null, grouped ? u.g : null);
    units = units.map(u => ({ ...u, self: u, row: items.map(it => evU(it.e, u)) })); C.W.u = null;
    const mi = Math.max(items.findIndex(x => hasAgg(x.e) && units.some(u => typeof u.row[items.indexOf(x)] === 'number')), -1);
    const numeric = i => units.some(u => typeof u.row[i] === 'number') && units.every(u => u.row[i] == null || typeof u.row[i] === 'number');
    const pref = items.findIndex((x, i) => PREF.includes(x.name) && numeric(i));
    const wi = items.findIndex((x, i) => { let k = false; walk(x.e, n => { if (n.t === 'win' && !RANK.has(n.f)) k = true; }); return k && numeric(i); });
    const metric = mi >= 0 ? mi : wi >= 0 ? wi : pref >= 0 ? pref : items.findIndex((x, i) => numeric(i) && !/(^|_)id$/.test(x.name));
    const ti = items.findIndex((x, i) => units.some(u => typeof u.row[i] === 'string'));
    const cols = items.map(x => x.name), dress = u => ({ ...u, val: metric >= 0 ? u.row[metric] : null, label: grouped ? u.label : ti >= 0 ? u.row[ti] ?? 'NULL' : '' });
    units = units.map(dress);
    const sel = { cols, metric: metric >= 0 ? cols[metric] : null, schema, grouped };
    F(cl.SELECT, 'SELECT', { units, ...sel, ann: `${pl(units.length, 'fila', 'filas')} × ${pl(cols.length, 'columna', 'columnas')}`, say: (grouped ? (keys ? 'Resume cada torre en una sola fila.' : 'Sin `GROUP BY`, el agregado resume todas las filas en una sola.') : 'Elige qué columnas se muestran.') + (metric >= 0 ? ` La altura ahora es \`${cols[metric]}\`.` : '') });
    if (distinct) {
      const m = new Map(); for (const u of units) { const s = JSON.stringify(u.row); if (m.has(s)) { m.get(s).ids.push(...u.ids); m.get(s).rows.push(...u.rows); } else m.set(s, { ...u, ids: [...u.ids], rows: [...u.rows] }); }
      const b = units.length; units = [...m.values()]; F(cl.SELECT, 'DISTINCT', { units, ...sel, ann: `${b} → ${pl(units.length, 'fila', 'filas')}`, say: `Junta las filas idénticas: de ${b} quedan ${units.length} distintas.` });
    }
    // 8. ORDER BY
    if (cl.ORDER) guard(cl.ORDER, () => {
      const ks = []; if (!cl.ORDER.t.length) fail('Falta decir por qué columna ordenar.');
      split(cl.ORDER.t, ',').forEach(q => guard(cl.ORDER, () => {
        if (!q.length) fail('Falta una columna después de la coma.');
        const p = new P(q), e = p.expr(); let desc = false, nf; if (p.eat('DESC')) desc = true; else p.eat('ASC');
        nf = desc; if (p.eat('NULLS')) { const w = String(p.c.v).toUpperCase(); if (w !== 'FIRST' && w !== 'LAST') fail('`NULLS` va seguido de `FIRST` o `LAST`.'); nf = w === 'FIRST'; p.i++; }
        if (p.c.t === 'id') note(cl.ORDER.last, `No reconozco \`${p.c.v}\`.` + near(p.c.v, ['DESC', 'ASC', 'LIMIT'])); else p.end();
        let f; const al = e.t === 'col' && !e.q ? items.findIndex(x => x.name === e.n.toLowerCase()) : -1;
        if (e.t === 'lit' && e.int) { if (e.v < 1 || e.v > items.length) fail(`El SELECT no tiene columna número ${e.v}.`); f = u => u.row[e.v - 1]; }
        else if (al >= 0) f = u => u.row[al];
        else { C.check(e); if (distinct) fail('Con `DISTINCT` solo puedes ordenar por columnas del SELECT.'); windows(e, { name: 'orden', line: cl.ORDER.line }); f = u => evU(e, u.self || u); units.forEach(f); }
        ks.push({ f, desc, nf, s: show(q.slice(0, p.i).filter(x => !['ASC', 'DESC'].includes(x.v))) });
      }));
      if (!ks.length) return;
      units = units.map((u, i) => ({ u, i, k: ks.map(k => k.f(u)) })).sort((a, b) => { for (let i = 0; i < ks.length; i++) { const x = a.k[i], y = b.k[i]; if (x == null || y == null) { if (x == null && y == null) continue; return (x == null) === ks[i].nf ? -1 : 1; } const c = C.compare(x, y); if (c) return ks[i].desc ? -c : c; } return a.i - b.i; }).map(x => x.u);
      F(cl.ORDER, 'ORDER BY', { units, ...sel, line_up: true, ann: ks[0].desc ? 'mayor a menor' : 'menor a mayor', say: `Forma las filas por \`${ks.map(k => k.s).join(', ')}\`, ${ks[0].desc ? 'de mayor a menor (`DESC`)' : 'de menor a mayor'}. No cambia cuántas hay.` });
    });
    // 9. LIMIT / OFFSET
    if (cl.LIMIT || cl.OFFSET) guard(cl.LIMIT || cl.OFFSET, () => {
      const g = c => { if (!c) return null; const n = c.t[0]; if (c.t.length !== 1 || n.t !== 'num' || !n.int) fail(`\`${c.k}\` necesita un número entero.`); return n.v; };
      const lim = g(cl.LIMIT) ?? Infinity, off = g(cl.OFFSET) ?? 0, b = units.length, u = units.map((x, i) => ({ ...x, out: i < off || i >= off + lim })); units = u.filter(x => !x.out);
      F(cl.LIMIT || cl.OFFSET, cl.LIMIT ? 'LIMIT' : 'OFFSET', { units: u, ...sel, line_up: !!cl.ORDER, ann: `${b} → ${pl(units.length, 'fila', 'filas')}`, say: `Se queda con ${pl(units.length, 'fila', 'filas')} y descarta el resto.` + (cl.ORDER ? '' : ' Sin `ORDER BY`, cuáles quedan no está garantizado.') });
    });
    return done();
    function done() { C.W.u = null; const live = units.every(u => u.row) && cl.SELECT && items.length ? units : null; return { frames, notes, res: live && { cols: items.map(x => x.name), int: items.map(x => C.isInt(x.e)), rows: live.map(u => u.row), o: live.map(u => [...new Set((u.rows || []).flatMap(q => q.o || []))]), from: live.map(u => u.ids[0]), srcs: [...new Set(srcs)] }, keyLabels: keys?.map(k => k.label), colorKey: keys && keys[0].e.t === 'col' ? C.idx(keys[0].e) : null, aggCol: (() => { let r = null; items.forEach(x => walk(x.e, n => { if (n.t === 'agg' && n.a && n.a.t === 'col' && r == null) r = C.idx(n.a); })); return r; })() }; }
    }
  }
  return { run, PREF, KW: RES, AGG, WIN, FN: Object.keys(FN) };
})();
if (typeof module !== 'undefined') module.exports = SQLLab;
