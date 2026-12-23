// Mini intérprete de Python que guarda una foto de las variables después de cada paso.
// run(texto) -> { frames, notes, out }  Si una línea está a medias, se ejecuta todo lo anterior a ella.
const PyLab = (() => {
  const MAX = 800;
  class E extends Error { constructor(m, line, k) { super(m); this.line = line; this.k = k; } }
  class Fl { constructor(v) { this.v = v; } }
  const L = a => ({ k: 'list', a }), T = a => ({ k: 'tuple', a });
  const err = (k, m) => { throw new E(m, null, k); };
  const KW = ['if','elif','else','for','while','in','not','and','or','def','return','break','continue','pass','True','False','None','is','lambda','global','import','from','try','except','class','with','del','raise','finally'];

  // ---------- tokens ----------
  function lex(src) {
    const o = [], ind = [0], br = []; const lines = src.split('\n');
    let cont = false;
    lines.forEach((ln, line) => {
      let i = 0; const push = (t, v, x) => o.push({ t, v, line, ...x });
      if (!br.length && !cont) {
        const m = /^[ \t]*/.exec(ln)[0]; if (/^\s*(#.*)?$/.test(ln)) return;
        const w = m.replace(/\t/g, '    ').length; i = m.length;
        if (w > ind[ind.length - 1]) { ind.push(w); push('indent'); }
        while (w < ind[ind.length - 1]) { ind.pop(); push('dedent'); }
        if (w !== ind[ind.length - 1]) push('err', 'La sangría no coincide con la de las líneas de arriba.');
      }
      cont = false;
      while (i < ln.length) {
        const r = ln.slice(i); let m;
        if (/^\s/.test(r)) { i++; continue; }
        if (r[0] === '#') break;
        if (r === '\\') { cont = true; break; }
        if ((m = /^([fF]?)("""|''')/.exec(r))) { push('err', 'Este laboratorio no incluye textos de varias líneas.'); break; }
        if ((m = /^([fF]?)("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/.exec(r))) { push(m[1] ? 'fstr' : 'str', m[2].slice(1, -1), { raw: m[0] }); i += m[0].length; continue; }
        if (/^[fF]?["']/.test(r)) { push('err', 'Falta cerrar las comillas.'); break; }
        if ((m = /^(\d[\d_]*\.?\d*([eE][-+]?\d+)?|\.\d+)/.exec(r))) { const s = m[0].replace(/_/g, ''); push('num', /[.eE]/.test(s) ? new Fl(+s) : +s, { raw: m[0] }); i += m[0].length; continue; }
        if ((m = /^[\p{L}_][\p{L}\p{N}_]*/u.exec(r))) { push(KW.includes(m[0]) ? 'kw' : 'name', m[0]); i += m[0].length; continue; }
        if ((m = /^(\*\*=|\/\/=|\*\*|\/\/|==|!=|<=|>=|\+=|-=|\*=|\/=|%=|[-+*\/%()\[\]{},:.<>=])/.exec(r))) {
          if ('([{'.includes(m[0])) br.push([m[0], line]); if (')]}'.includes(m[0])) br.pop();
          push('op', m[0]); i += m[0].length; continue;
        }
        push('err', `No reconozco el símbolo \`${r[0]}\`.`); break;
      }
      if (!br.length && !cont) push('nl');
    });
    if (br.length) o.push({ t: 'err', v: `Falta cerrar \`${br[0][0]}\`.`, line: br[br.length - 1][1] });
    const end = lines.length - 1; o.push({ t: 'nl', line: end }); while (ind.pop() > 0) o.push({ t: 'dedent', line: end });
    o.push({ t: 'eof', line: end }); return o;
  }

  // ---------- análisis ----------
  class P {
    constructor(k, src) { this.k = k; this.i = 0; this.src = src; this.err = null; }
    get c() { return this.k[this.i]; }
    is(v) { return (this.c.t === 'op' || this.c.t === 'kw') && this.c.v === v; }
    eat(v) { if (this.is(v)) { this.i++; return true; } return false; }
    fail(m) { const p = this.k[this.i - 1]; throw new E(this.c.t === 'err' ? this.c.v : m, this.c.t === 'err' ? this.c.line : ['nl', 'eof', 'dedent', 'indent'].includes(this.c.t) && p ? p.line : this.c.line, 'SyntaxError'); }
    need(v, m) { if (!this.eat(v)) this.fail(m || `Falta \`${v}\`.`); }
    prog() { const b = []; while (this.c.t !== 'eof' && !this.err) { if (this.c.t === 'nl') { this.i++; continue; } this.try(b); } return b; }
    try(b) { try { if (this.c.t === 'indent') this.fail('Esta línea tiene sangría de más.'); b.push(this.stmt()); } catch (e) { if (!(e instanceof E)) throw e; this.err = e; if (e.part) b.push(e.part); } }
    block(what) {
      if (!this.eat(':')) this.fail(`Falta \`:\` al final de \`${what}\`.`);
      const b = [];
      if (this.c.t !== 'nl') { if (this.c.t === 'eof') return b; b.push(this.simple()); return b; }
      this.i++; while (this.c.t === 'nl' && this.k[this.i + 1]) this.i++;
      if (this.c.t !== 'indent') { this.err = new E(`Falta el bloque de \`${what}\`: escribe la línea siguiente con sangría (Tab).`, this.k[this.i - 1].line === this.c.line ? this.c.line : this.k[this.i - 1].line, 'IndentationError'); return b; }
      this.i++;
      while (this.c.t !== 'dedent' && this.c.t !== 'eof' && !this.err) { if (this.c.t === 'nl') { this.i++; continue; } this.try(b); }
      if (this.c.t === 'dedent') this.i++;
      return b;
    }
    stmt() {
      const line = this.c.line;
      if (this.c.t === 'kw') switch (this.c.v) {
        case 'if': { this.i++; const s = { t: 'if', line, br: [], els: null }; let q = this.expr(); this.asg(); s.br.push([q, this.block('if'), line]);
          while (!this.err) { const l = this.c.line; if (this.eat('elif')) { try { q = this.expr(); this.asg(); s.br.push([q, this.block('elif'), l]); } catch (e) { if (e instanceof E) { this.err = e; } else throw e; } } else if (this.eat('else')) { try { s.els = this.block('else'); } catch (e) { if (e instanceof E) this.err = e; else throw e; } break; } else break; } return s; }
        case 'while': { this.i++; const q = this.expr(); this.asg(); return { t: 'while', line, q, b: this.block('while') }; }
        case 'for': { this.i++; const v = this.target(); this.need('in', 'Falta `in`: `for elemento in lista:`.'); const it = this.tuple(); return { t: 'for', line, v, it, b: this.block('for') }; }
        case 'def': { this.i++; const n = this.name('Falta el nombre de la función.'); this.need('(', 'Después del nombre van paréntesis: `def f(x):`.'); const ps = [];
          while (!this.is(')')) { const p = this.name('Falta el nombre del parámetro.'); ps.push([p, this.eat('=') ? this.expr() : null]); if (!this.eat(',')) break; } this.need(')', 'Falta cerrar el paréntesis.'); return { t: 'def', line, n, ps, b: this.block('def') }; }
        case 'elif': case 'else': this.fail(`\`${this.c.v}\` necesita un \`if\` justo antes, con la misma sangría.`);
      }
      return this.simple();
    }
    asg() { if (this.is('=')) this.fail('Para comparar usa `==`. Un solo `=` guarda un valor.'); }
    name(m) { if (this.c.t !== 'name') this.fail(m); return this.k[this.i++].v; }
    target() { const l = [this.post()]; while (this.eat(',')) l.push(this.post()); l.forEach(x => { if (!['name', 'sub', 'tuple'].includes(x.t)) this.fail('Aquí va el nombre de una variable.'); }); return l.length > 1 ? { t: 'tuple', a: l } : l[0]; }
    simple() {
      const line = this.c.line; let s;
      if (this.c.t === 'kw' && ['break', 'continue', 'pass', 'return', 'global', 'import', 'from', 'try', 'class', 'with', 'del', 'raise', 'except', 'finally'].includes(this.c.v)) {
        const v = this.c.v;
        if (v === 'return') { this.i++; s = { t: 'return', line, e: ['nl', 'eof'].includes(this.c.t) ? null : this.tuple() }; }
        else if (v === 'global') { this.i++; const n = [this.name('Falta el nombre de la variable.')]; while (this.eat(',')) n.push(this.name('Falta un nombre.')); s = { t: 'global', line, n }; }
        else if (['break', 'continue', 'pass'].includes(v)) { this.i++; s = { t: v, line }; }
        else this.fail(v === 'import' || v === 'from' ? 'Este laboratorio trabaja con Python básico, sin `import`.' : `Este laboratorio todavía no incluye \`${v}\`.`);
      } else {
        const e = this.tuple(), ok = x => ['name', 'sub'].includes(x.t) || ((x.t === 'tuple' || x.t === 'list') && x.a.every(ok));
        if (this.is('=')) { const tg = [e]; let v; while (this.eat('=')) { v = this.tuple(); tg.push(v); } tg.pop(); if (!tg.every(ok)) this.fail('A la izquierda de `=` va el nombre de una variable.'); s = { t: 'asg', line, tg, v }; }
        else if (this.c.t === 'op' && /^(\+|-|\*|\/|%|\/\/|\*\*)=$/.test(this.c.v)) { const o = this.c.v.slice(0, -1); this.i++; if (e.t !== 'name' && e.t !== 'sub') this.fail('A la izquierda va una variable.'); s = { t: 'aug', line, tg: e, o, v: this.tuple() }; }
        else s = { t: 'expr', line, e };
      }
      if (this.c.t !== 'nl' && this.c.t !== 'eof') this.fail(`No esperaba \`${this.c.raw ?? this.c.v}\` aquí.`);
      if (this.c.t === 'nl') this.i++;
      return s;
    }
    tuple() { const a = this.expr(); if (!this.is(',')) return a; const l = [a]; while (this.eat(',')) { if (['nl', 'eof'].includes(this.c.t) || this.is('=') || this.is(')')) break; l.push(this.expr()); } return { t: 'tuple', a: l }; }
    expr() {
      if (this.eat('lambda')) { const ps = []; while (this.c.t === 'name') { ps.push([this.name(), null]); if (!this.eat(',')) break; } this.need(':', 'A `lambda x` le sigue `:`.'); return { t: 'lam', ps, e: this.expr() }; }
      const a = this.or(); if (this.eat('if')) { const q = this.or(); this.need('else', 'A `valor if condición` le falta su `else`.'); return { t: 'tern', q, a, b: this.expr() }; } return a;
    }
    or() { let a = this.and(); while (this.eat('or')) a = { t: 'or', a, b: this.and() }; return a; }
    and() { let a = this.not(); while (this.eat('and')) a = { t: 'and', a, b: this.not() }; return a; }
    not() { return this.eat('not') ? { t: 'not', a: this.not() } : this.cmp(); }
    cmp() {
      const a = this.add(), l = [];
      for (;;) { let o = null; if (this.c.t === 'op' && ['==', '!=', '<', '>', '<=', '>='].includes(this.c.v)) { o = this.c.v; this.i++; } else if (this.eat('in')) o = 'in'; else if (this.is('not') && this.k[this.i + 1]?.v === 'in') { this.i += 2; o = 'nin'; } else if (this.eat('is')) o = this.eat('not') ? 'isn' : 'is'; else break; l.push([o, this.add()]); }
      return l.length ? { t: 'cmp', a, l } : a;
    }
    add() { let a = this.mul(); while (this.is('+') || this.is('-')) { const o = this.c.v; this.i++; a = { t: 'bin', o, a, b: this.mul() }; } return a; }
    mul() { let a = this.un(); while (['*', '/', '//', '%'].some(x => this.is(x))) { const o = this.c.v; this.i++; a = { t: 'bin', o, a, b: this.un() }; } return a; }
    un() { if (this.eat('-')) return { t: 'neg', a: this.un() }; if (this.eat('+')) return this.un(); const a = this.post(); return this.eat('**') ? { t: 'bin', o: '**', a, b: this.un() } : a; }
    post() {
      let a = this.atom();
      for (;;) {
        if (this.eat('(')) { const args = [], kw = {}; while (!this.is(')')) { if (this.c.t === 'name' && this.k[this.i + 1].v === '=' && this.k[this.i + 1].t === 'op') { const n = this.name(); this.i++; kw[n] = this.expr(); } else { const e = this.expr(); args.push(this.is('for') ? this.comp('list', e) : e); } if (!this.eat(',')) break; } this.need(')', 'Falta cerrar el paréntesis.'); a = { t: 'call', f: a, args, kw }; }
        else if (this.eat('[')) { let lo = null, hi = null, st = null, sl = false; if (!this.is(':')) lo = this.tuple(); if (this.eat(':')) { sl = true; if (!this.is(']') && !this.is(':')) hi = this.expr(); if (this.eat(':') && !this.is(']')) st = this.expr(); } this.need(']', 'Falta cerrar el corchete `]`.'); if (!sl && !lo) this.fail('Falta el índice.'); a = sl ? { t: 'slice', a, lo, hi, st } : { t: 'sub', a, i: lo }; }
        else if (this.eat('.')) a = { t: 'attr', a, n: this.name('Después del punto va el nombre del método.') };
        else return a;
      }
    }
    comp(k, e, v) { const g = []; while (this.eat('for')) { const tg = this.target(); this.need('in', 'Falta `in`.'); const it = this.or(), ifs = []; while (this.eat('if')) ifs.push(this.or()); g.push({ tg, it, ifs }); } return { t: 'comp', k, e, v, g }; }
    atom() {
      const c = this.c;
      if (c.t === 'num') { this.i++; return { t: 'lit', v: c.v }; }
      if (c.t === 'str' || c.t === 'fstr') { const ps = []; while (this.c.t === 'str' || this.c.t === 'fstr') { const s = this.c; this.i++; ps.push(s.t === 'str' ? { t: 'lit', v: esc(s.v) } : this.fstr(s)); } return ps.length === 1 ? ps[0] : { t: 'fs', p: ps }; }
      if (c.t === 'name') { this.i++; return { t: 'name', n: c.v, line: c.line }; }
      if (c.t === 'kw' && ['True', 'False', 'None'].includes(c.v)) { this.i++; return { t: 'lit', v: { True: true, False: false, None: null }[c.v] }; }
      if (this.eat('(')) { if (this.eat(')')) return { t: 'tuple', a: [] }; const e = this.tuple(); if (this.is('for')) { const q = this.comp('list', e); this.need(')'); return q; } this.need(')', 'Falta cerrar el paréntesis.'); return e; }
      if (this.eat('[')) { const l = []; while (!this.is(']')) { const e = this.expr(); if (this.is('for')) { const q = this.comp('list', e); this.need(']', 'Falta cerrar el corchete `]`.'); return q; } l.push(e); if (!this.eat(',')) break; } this.need(']', 'Falta cerrar el corchete `]`.'); return { t: 'list', a: l }; }
      if (this.eat('{')) {
        const l = []; let set = false;
        while (!this.is('}')) { const k = this.expr(); if (this.eat(':')) { const v = this.expr(); if (this.is('for')) { const q = this.comp('dict', k, v); this.need('}'); return q; } l.push([k, v]); } else { set = true; if (this.is('for')) { const q = this.comp('set', k); this.need('}'); return q; } l.push(k); } if (!this.eat(',')) break; }
        this.need('}', 'Falta cerrar la llave `}`.'); if (set && l.some(Array.isArray)) this.fail('Cada elemento del diccionario va como `clave: valor`.'); return { t: set ? 'set' : 'dict', a: l };
      }
      this.fail(['nl', 'eof', 'dedent'].includes(c.t) ? 'A esta línea le falta un valor.' : c.t === 'kw' ? `\`${c.v}\` es una palabra reservada: no va aquí.` : `No esperaba \`${c.v}\` aquí.`);
    }
    fstr(tk) {
      const p = [], s = tk.v; let i = 0, b = '';
      while (i < s.length) {
        if (s[i] === '{' && s[i + 1] === '{' || s[i] === '}' && s[i + 1] === '}') { b += s[i]; i += 2; continue; }
        if (s[i] === '{') { let d = 1, j = i + 1, q = null; for (; j < s.length && d; j++) { const c = s[j]; if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if ('{[('.includes(c)) d++; else if ('}])'.includes(c)) d--; } if (d) throw new E('Falta cerrar `}` en el f-string.', tk.line, 'SyntaxError');
          let body = s.slice(i + 1, j - 1), spec = '', dd = 0, cut = -1; q = null; for (let z = 0; z < body.length; z++) { const c = body[z]; if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if ('[('.includes(c)) dd++; else if ('])'.includes(c)) dd--; else if (c === ':' && !dd) { cut = z; break; } } if (cut >= 0) { spec = body.slice(cut + 1); body = body.slice(0, cut); }
          if (!body.trim()) throw new E('Las llaves `{}` del f-string están vacías.', tk.line, 'SyntaxError');
          if (b) p.push({ t: 'lit', v: esc(b) }); b = ''; const kk = lex(body.trim()); kk.forEach(x => x.line = tk.line); const sp = new P(kk); const e = sp.tuple(); if (sp.c.t !== 'nl') sp.fail('No entiendo lo que hay dentro de `{}`.'); p.push({ t: 'fmt', e, spec }); i = j; continue; }
        b += s[i++];
      }
      if (b) p.push({ t: 'lit', v: esc(b) }); return { t: 'fs', p };
    }
  }
  const esc = s => s.replace(/\\(.)/g, (_, c) => ({ n: '\n', t: '\t' }[c] ?? (c === '\\' || c === '"' || c === "'" ? c : '\\' + c)));

  // ---------- valores ----------
  const isN = v => typeof v === 'number' || v instanceof Fl || typeof v === 'boolean';
  const n = v => v instanceof Fl ? v.v : +v;
  const type = v => v === null ? 'NoneType' : v instanceof Fl ? 'float' : typeof v === 'number' ? 'int' : typeof v === 'boolean' ? 'bool' : typeof v === 'string' ? 'str' : v.k === 'fn' || v.k === 'bi' ? 'function' : v.k;
  const mk = (v, f) => { if (f) return new Fl(v); if (!Number.isSafeInteger(v)) err('OverflowError', 'El número es demasiado grande para este laboratorio.'); return v; };
  const fr = v => { if (!isFinite(v)) return isNaN(v) ? 'nan' : v > 0 ? 'inf' : '-inf'; const a = Math.abs(v); if (a && (a >= 1e16 || a < 1e-4)) return v.toExponential().replace(/e([-+])(\d)$/, 'e$10$2'); return Number.isInteger(v) ? v + '.0' : String(v); };
  const items = d => [...d.m.values()];
  const repr = v => v === null ? 'None' : v === true ? 'True' : v === false ? 'False' : v instanceof Fl ? fr(v.v) : typeof v === 'number' ? String(v)
    : typeof v === 'string' ? (v.includes("'") && !v.includes('"') ? `"${v}"` : `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`)
    : v.k === 'list' ? `[${v.a.map(repr).join(', ')}]` : v.k === 'tuple' ? `(${v.a.map(repr).join(', ')}${v.a.length === 1 ? ',' : ''})` : v.k === 'dict' ? `{${items(v).map(([a, b]) => `${repr(a)}: ${repr(b)}`).join(', ')}}`
    : v.k === 'set' ? (v.m.size ? `{${items(v).map(x => repr(x[0])).join(', ')}}` : 'set()') : v.k === 'range' ? `range(${v.r[0]}, ${v.r[1]}${v.r[2] !== 1 ? ', ' + v.r[2] : ''})` : `<función ${v.n}>`;
  const str = v => typeof v === 'string' ? v : repr(v);
  const hk = v => { if (v && ['list', 'dict', 'set'].includes(v.k)) err('TypeError', `Una \`${v.k}\` no puede ser clave de un diccionario.`); return isN(v) ? 'n' + n(v) : typeof v === 'string' ? 's' + v : v === null ? 'N' : repr(v); };
  const D = (ps, k = 'dict') => ({ k, m: new Map(ps.map(p => [hk(p[0]), p])) });
  const truth = v => isN(v) ? n(v) !== 0 : v === null ? false : typeof v === 'string' ? v.length > 0 : v.a ? v.a.length > 0 : v.m ? v.m.size > 0 : true;
  const eq = (a, b) => isN(a) && isN(b) ? n(a) === n(b) : a === b || !!(a && b && a.k && a.k === b.k && (a.a ? a.a.length === b.a.length && a.a.every((x, i) => eq(x, b.a[i])) : a.m ? a.m.size === b.m.size && [...a.m].every(([k, p]) => b.m.has(k) && (a.k === 'set' || eq(p[1], b.m.get(k)[1]))) : false));
  const lt = (a, b, o = '<') => { if (isN(a) && isN(b)) return n(a) < n(b); if (typeof a === 'string' && typeof b === 'string') return a < b; if (a?.a && b?.a && a.k === b.k) { for (let i = 0; i < Math.min(a.a.length, b.a.length); i++) if (!eq(a.a[i], b.a[i])) return lt(a.a[i], b.a[i]); return a.a.length < b.a.length; } err('TypeError', `No se puede comparar \`${type(a)}\` con \`${type(b)}\` usando \`${o}\`.`); };
  const iter = v => { if (typeof v === 'string') return [...v]; if (v?.k === 'dict' || v?.k === 'set') return items(v).map(p => p[0]); if (v?.a) return v.a; err('TypeError', `No se puede recorrer un valor de tipo \`${type(v)}\`.` + (typeof v === 'number' ? ' ¿Querías `range(…)`?' : '')); };
  const bin = (o, a, b) => {
    if (isN(a) && isN(b)) {
      const x = n(a), y = n(b), f = a instanceof Fl || b instanceof Fl;
      if (['/', '//', '%'].includes(o) && y === 0) err('ZeroDivisionError', 'División entre cero.');
      switch (o) { case '+': return mk(x + y, f); case '-': return mk(x - y, f); case '*': return mk(x * y, f); case '/': return new Fl(x / y); case '//': return mk(Math.floor(x / y), f); case '%': { const r = x % y; return mk(r && (r < 0) !== (y < 0) ? r + y : r + 0, f); } case '**': return mk(x ** y, f || y < 0); }
    }
    if (o === '+') { if (typeof a === 'string' && typeof b === 'string') return a + b; if (a?.k === 'list' && b?.k === 'list') return L([...a.a, ...b.a]); if (a?.k === 'tuple' && b?.k === 'tuple') return T([...a.a, ...b.a]); if (typeof a === 'string' && isN(b) || isN(a) && typeof b === 'string') err('TypeError', 'No se puede sumar texto con un número. Convierte uno: `str(…)` o `int(…)`.'); }
    if (o === '*') { if (typeof a === 'number' && !isN(b)) [a, b] = [b, a]; if (typeof b === 'number') { const t = Math.max(0, b); if ((a?.length ?? a?.a?.length ?? 0) * t > 5000) err('MemoryError', 'El resultado es demasiado grande para dibujarlo.'); if (typeof a === 'string') return a.repeat(t); if (a?.k === 'list') return L(Array.from({ length: t }, () => a.a).flat()); } }
    err('TypeError', `\`${o}\` no funciona entre \`${type(a)}\` y \`${type(b)}\`.`);
  };
  const rnd = (v, d) => { const f = v instanceof Fl; if (!isN(v)) err('TypeError', '`round` necesita un número.'); if (!f) return n(v); const x = n(v); if (d == null) { const r = Math.round(x); return Math.abs(x % 1) === 0.5 && r % 2 ? r - 1 : r; } return new Fl(+x.toFixed(d)); };
  const fmt = (v, s) => {
    if (!s) return str(v); const m = /^(?:(.)?([<>^]))?(0?)(\d*)(,?)(?:\.(\d+))?([fd%s]?)$/.exec(s); if (!m) err('ValueError', `No conozco el formato \`:${s}\`.`);
    let [, fill = ' ', al, z, w, com, pr, ty] = m, r;
    if (isN(v)) { let x = n(v); if (ty === '%') x *= 100; r = pr != null && (ty || v instanceof Fl) ? x.toFixed(pr) : ty === 'f' || ty === '%' ? x.toFixed(6) : str(v); if (com) { const [a, b] = r.split('.'); r = a.replace(/\B(?=(\d{3})+$)/g, ',') + (b ? '.' + b : ''); } if (ty === '%') r += '%'; al ||= '>'; if (z) fill = '0'; } else r = str(v);
    w = +w; return al === '>' ? r.padStart(w, fill) : al === '^' ? r.padStart(Math.floor((w + r.length) / 2), fill).padEnd(w, fill) : r.padEnd(w, fill);
  };

  // ---------- ejecución ----------
  function run(src, tables = {}) { // cada tabla está disponible como lista de diccionarios
    const PT = new Map(), table = nm => { if (!PT.has(nm)) PT.set(nm, L(tables[nm].rows.map((r, i) => { const d = D(tables[nm].cols.map((c, j) => [c, typeof r[j] === 'number' && tables[nm].rows.some(q => q[j] != null && !Number.isInteger(q[j])) ? new Fl(r[j]) : r[j]])); d.src = i; return d; }))); return PT.get(nm); };
    const lines = src.split('\n'), frames = [], notes = []; let out = '', steps = 0, hot = [];
    const p = new P(lex(src), src), prog = p.prog(); if (p.err) notes.push({ line: p.err.line ?? 0, msg: p.err.message, kind: p.err.k });
    const G = { vars: new Map(), name: '' }, stack = [G];
    const snap1 = v => { const q = x => ({ s: str(x).length > 14 ? str(x).slice(0, 13) + '…' : str(x), n: isN(x) && typeof x !== 'boolean' ? n(x) : null, b: typeof x === 'boolean' ? x : null });
      return v?.a && v.k !== 'str' ? { k: v.k, it: v.a.slice(0, 40).map(q), len: v.a.length } : v?.m ? { k: v.k, it: items(v).slice(0, 40).map(([a, b]) => v.k === 'set' ? q(a) : ({ ...q(b), key: str(a) })), len: v.m.size } : { k: 'one', it: [q(v)] }; };
    const rec = (line, say, note) => {
      if (++steps > MAX) throw new E('Son demasiados pasos. ¿El bucle termina en algún momento?', line, 'Bucle');
      const vars = []; stack.slice(0, 1).concat(stack.length > 1 ? stack.slice(-1) : []).forEach(sc => sc.vars.forEach((v, k) => { if (v?.k !== 'fn' && v?.k !== 'bi') vars.push({ id: sc.name + '·' + k, name: k, scope: sc.name, r: repr(v), src: v?.src != null ? [[...PT].find(([, l]) => l.a.includes(v))?.[0], v.src] : null, ...snap1(v) }); }));
      const tabs = {}; PT.forEach((l, k) => { tabs[k] = l.a.map(d => ({ i: d?.src, v: tables[k].cols.map(c => { const q = d?.m?.get('s' + c); return q ? (q[1] instanceof Fl ? q[1].v : typeof q[1] === 'object' && q[1] ? repr(q[1]) : q[1]) : undefined; }) })); });
      frames.push({ line, say, vars, hot, out, note, tabs }); hot = [];
    };
    const cut = s => s.length > 34 ? s.slice(0, 33) + '…' : s, code = l => lines[l].trim().replace(/\s*#.*$/, '').replace(/:$/, '');
    const S = () => stack[stack.length - 1];
    const get = (nm, line) => {
      const s = S(); if (s.vars.has(nm) && !s.glob?.has(nm)) return s.vars.get(nm);
      if (s.asg?.has(nm) && !s.glob?.has(nm)) err('UnboundLocalError', `\`${nm}\` es local de la función y todavía no tiene valor.`);
      for (let c = s.up; c; c = c.up) if (c.vars.has(nm)) return c.vars.get(nm);
      if (G.vars.has(nm)) return G.vars.get(nm); if (Object.hasOwn(BI, nm)) return { k: 'bi', n: nm, f: BI[nm] }; if (Object.hasOwn(tables, nm)) return table(nm);
      const all = [...G.vars.keys(), ...s.vars.keys(), ...Object.keys(BI), ...Object.keys(tables)], g = all.find(x => x.toLowerCase() === nm.toLowerCase());
      err('NameError', `\`${nm}\` todavía no existe.` + (g ? ` ¿Quisiste escribir \`${g}\`?` : ' ¿Es texto? Entonces va entre comillas.'));
    };
    const ix = (a, i) => { if (typeof i !== 'number' && typeof i !== 'boolean') err('TypeError', 'El índice debe ser un número entero.'); const l = a.length, j = +i < 0 ? +i + l : +i; if (j < 0 || j >= l) err('IndexError', `La posición ${i} no existe: hay ${l} elementos (del 0 al ${l - 1}).`); return j; };
    const mark = (node, j) => { if (node.t === 'name') hot.push([node.n, j]); };
    const assign = (t, v) => {
      if (t.t === 'name') { (S().glob?.has(t.n) ? G : S()).vars.set(t.n, v); }
      else if (t.t === 'sub') { const o = ev(t.a), i = ev(t.i); if (o?.k === 'list') { const j = ix(o.a, i); o.a[j] = v; mark(t.a, j); } else if (o?.k === 'dict') { const k = hk(i); const e = o.m.get(k); if (e) e[1] = v; else o.m.set(k, [i, v]); mark(t.a, [...o.m.keys()].indexOf(k)); } else err('TypeError', `Un valor de tipo \`${type(o)}\` no se puede modificar por posición.`); }
      else { const l = iter(v); if (l.length !== t.a.length) err('ValueError', `Hay ${t.a.length} variables para ${l.length} valores.`); const c = [...l]; t.a.forEach((x, i) => assign(x, c[i])); }
    };
    const call = (f, a, kw = {}) => {
      if (f?.k === 'bi') return f.f(a, kw);
      if (f?.k !== 'fn') err('TypeError', `Un valor de tipo \`${type(f)}\` no se puede llamar con paréntesis.`);
      if (stack.length > 60) err('RecursionError', 'La función se llama a sí misma sin parar. Falta un caso base.');
      if (a.length > f.ps.length) err('TypeError', `\`${f.n}\` recibe ${f.ps.length} valores y le diste ${a.length}.`);
      const sc = { vars: new Map(), name: f.n, asg: f.asg, glob: f.glob, up: f.up };
      f.ps.forEach(([nm], i) => { if (i < a.length) sc.vars.set(nm, a[i]); else if (nm in kw) sc.vars.set(nm, kw[nm]); else if (f.df[i] !== undefined) sc.vars.set(nm, f.df[i]); else err('TypeError', `A \`${f.n}\` le falta el valor de \`${nm}\`.`); });
      for (const k in kw) if (!f.ps.some(x => x[0] === k)) err('TypeError', `\`${f.n}\` no tiene un parámetro \`${k}\`.`);
      stack.push(sc);
      try { if (f.e) return ev(f.e); if (f.ps.length) rec(f.line, `Entra a \`${f.n}\` con ${f.ps.map(([x]) => `\`${x}\` = ${cut(repr(sc.vars.get(x)))}`).join(', ')}.`); const r = exec(f.b); return r && r.t === 'ret' ? r.v : null; } finally { stack.pop(); }
    };
    const ev = e => {
      switch (e.t) {
        case 'lit': return e.v; case 'name': return get(e.n);
        case 'fs': return e.p.map(x => x.t === 'fmt' ? fmt(ev(x.e), x.spec) : str(ev(x))).join('');
        case 'list': return L(e.a.map(ev)); case 'tuple': return T(e.a.map(ev)); case 'set': return D(e.a.map(x => [ev(x)]), 'set'); case 'dict': return D(e.a.map(([a, b]) => [ev(a), ev(b)]));
        case 'neg': { const v = ev(e.a); if (!isN(v)) err('TypeError', 'El signo `-` necesita un número.'); return mk(0 - n(v), v instanceof Fl); }
        case 'not': return !truth(ev(e.a)); case 'and': { const a = ev(e.a); return truth(a) ? ev(e.b) : a; } case 'or': { const a = ev(e.a); return truth(a) ? a : ev(e.b); }
        case 'tern': return truth(ev(e.q)) ? ev(e.a) : ev(e.b);
        case 'bin': return bin(e.o, ev(e.a), ev(e.b));
        case 'cmp': { let a = ev(e.a); for (const [o, x] of e.l) { const b = ev(x); let r; if (o === '==') r = eq(a, b); else if (o === '!=') r = !eq(a, b); else if (o === '<') r = lt(a, b, o); else if (o === '>') r = lt(b, a, o); else if (o === '<=') r = !lt(b, a, o) ; else if (o === '>=') r = !lt(a, b, o); else if (o === 'is' || o === 'isn') r = (a === b || (isN(a) && isN(b) && type(a) === type(b) && n(a) === n(b))) === (o === 'is'); else { const h = typeof b === 'string' ? (typeof a === 'string' ? b.includes(a) : err('TypeError', 'Para buscar en un texto, el valor también debe ser texto.')) : b?.m ? b.m.has(hk(a)) : iter(b).some(y => eq(a, y)); r = h === (o === 'in'); } if (!r) return false; a = b; } return true; }
        case 'sub': { const o = ev(e.a), i = ev(e.i); if (o?.k === 'dict') { const k = hk(i); if (!o.m.has(k)) err('KeyError', `El diccionario no tiene la clave ${repr(i)}. Con \`.get(…)\` puedes dar un valor por defecto.`); mark(e.a, [...o.m.keys()].indexOf(k)); return o.m.get(k)[1]; } if (typeof o === 'string') return o[ix(o, i)]; if (o?.a) { const j = ix(o.a, i); mark(e.a, j); return o.a[j]; } err('TypeError', `Un valor de tipo \`${type(o)}\` no tiene posiciones.`); }
        case 'slice': { const o = ev(e.a), s = typeof o === 'string' ? [...o] : o?.a; if (!s) err('TypeError', `No se puede recortar un valor de tipo \`${type(o)}\`.`); const g = x => x ? n(ev(x)) : null, st = g(e.st) ?? 1, N = s.length; if (!st) err('ValueError', 'El paso no puede ser 0.'); const cl = (x, d) => x == null ? d : Math.max(st > 0 ? 0 : -1, Math.min(st > 0 ? N : N - 1, x < 0 ? x + N : x)); const lo = cl(g(e.lo), st > 0 ? 0 : N - 1), hi = cl(g(e.hi), st > 0 ? N : -1), r = []; for (let i = lo; st > 0 ? i < hi : i > hi; i += st) { r.push(s[i]); mark(e.a, i); } return typeof o === 'string' ? r.join('') : o.k === 'tuple' ? T(r) : L(r); }
        case 'lam': return { k: 'fn', n: 'lambda', ps: e.ps, df: [], e: e.e, up: S() === G ? null : S() };
        case 'comp': { const sc = { vars: new Map(), name: S().name, up: S() }; const r = []; let cnt = 0; const go = i => { if (i === e.g.length) { if (++cnt > 5000) err('MemoryError', 'Demasiados elementos.'); r.push(e.k === 'dict' ? [ev(e.e), ev(e.v)] : ev(e.e)); return; } const g = e.g[i]; for (const x of [...iter(ev(g.it))]) { assign(g.tg, x); if (g.ifs.every(q => truth(ev(q)))) go(i + 1); } }; stack.push(sc); try { go(0); } finally { stack.pop(); } hot = []; return e.k === 'dict' ? D(r) : e.k === 'set' ? D(r.map(x => [x]), 'set') : L(r); }
        case 'attr': err('AttributeError', `\`.${e.n}\` es un método: le faltan los paréntesis \`()\`.`);
        case 'call': { const kw = {}; if (e.f.t === 'attr') { const o = ev(e.f.a), a = e.args.map(ev); for (const k in e.kw) kw[k] = ev(e.kw[k]); return method(o, e.f.n, a, kw, e.f.a); } const f = ev(e.f), a = e.args.map(ev); for (const k in e.kw) kw[k] = ev(e.kw[k]); return call(f, a, kw); }
      }
      err('SyntaxError', 'No entiendo esta expresión.');
    };
    const sort = (l, kw) => { const ks = l.map(x => ({ x, k: kw.key ? call(kw.key, [x]) : x })); ks.sort((a, b) => lt(a.k, b.k) ? -1 : lt(b.k, a.k) ? 1 : 0); if (kw.reverse && truth(kw.reverse)) { ks.reverse(); ks.sort((a, b) => 0); const r = []; let i = 0; while (i < ks.length) { let j = i; while (j < ks.length && eq(ks[j].k, ks[i].k)) j++; r.push(...ks.slice(i, j).reverse()); i = j; } return r.map(z => z.x); } return ks.map(z => z.x); };
    const arg = (a, lo, hi, nm) => { if (a.length < lo || a.length > hi) err('TypeError', `\`${nm}\` recibe ${lo === hi ? lo : `de ${lo} a ${hi}`} ${hi === 1 ? 'valor' : 'valores'} y le diste ${a.length}.`); };
    const ext = (nm, s) => (a, kw) => { arg(a, 1, 99, nm); const l = a.length > 1 ? a : iter(a[0]); if (!l.length) { if ('default' in kw) return kw.default; err('ValueError', `\`${nm}\` necesita al menos un elemento.`); } const k = x => kw.key ? call(kw.key, [x]) : x; return l.reduce((m, x) => (s ? lt(k(m), k(x)) : lt(k(x), k(m))) ? x : m); };
    const BI = {
      print: (a, kw) => { out += a.map(str).join('sep' in kw ? str(kw.sep) : ' ') + ('end' in kw ? str(kw.end) : '\n'); if (out.length > 20000) err('MemoryError', 'La consola se llenó.'); return null; },
      len: a => { arg(a, 1, 1, 'len'); const v = a[0]; if (isN(v) || v === null) err('TypeError', `Un \`${type(v)}\` no tiene longitud.`); return typeof v === 'string' ? [...v].length : v.a ? v.a.length : v.m.size; },
      range: a => { arg(a, 1, 3, 'range'); if (a.some(x => typeof x !== 'number')) err('TypeError', '`range` necesita números enteros.'); const [lo, hi, st = 1] = a.length === 1 ? [0, a[0]] : a; if (!st) err('ValueError', 'El paso de `range` no puede ser 0.'); if ((hi - lo) / st > 5000) err('MemoryError', 'Ese `range` es demasiado largo para dibujarlo.'); const r = []; for (let i = lo; st > 0 ? i < hi : i > hi; i += st) r.push(i); return { k: 'range', a: r, r: [lo, hi, st] }; },
      sum: a => { arg(a, 1, 2, 'sum'); return iter(a[0]).reduce((s, x) => bin('+', s, x), a[1] ?? 0); }, min: ext('min', 0), max: ext('max', 1),
      abs: a => { arg(a, 1, 1, 'abs'); if (!isN(a[0])) err('TypeError', '`abs` necesita un número.'); return mk(Math.abs(n(a[0])), a[0] instanceof Fl); }, round: a => { arg(a, 1, 2, 'round'); return rnd(a[0], a[1]); },
      sorted: (a, kw) => { arg(a, 1, 1, 'sorted'); return L(sort([...iter(a[0])], kw)); }, reversed: a => { arg(a, 1, 1, 'reversed'); return L([...iter(a[0])].reverse()); },
      enumerate: (a, kw) => { arg(a, 1, 2, 'enumerate'); const s = a[1] ?? kw.start ?? 0; return L(iter(a[0]).map((x, i) => T([i + s, x]))); }, zip: a => { const l = a.map(iter), m = l.length ? Math.min(...l.map(x => x.length)) : 0; return L(Array.from({ length: m }, (_, i) => T(l.map(x => x[i])))); },
      str: a => { arg(a, 0, 1, 'str'); return a.length ? str(a[0]) : ''; }, bool: a => a.length ? truth(a[0]) : false,
      int: a => { arg(a, 0, 1, 'int'); if (!a.length) return 0; if (isN(a[0])) return Math.trunc(n(a[0])); if (typeof a[0] === 'string' && /^\s*[-+]?\d+\s*$/.test(a[0])) return mk(+a[0]); err('ValueError', `No se puede convertir ${repr(a[0])} en entero.`); },
      float: a => { arg(a, 0, 1, 'float'); if (!a.length) return new Fl(0); if (isN(a[0])) return new Fl(n(a[0])); if (typeof a[0] === 'string' && a[0].trim() && !isNaN(+a[0])) return new Fl(+a[0]); err('ValueError', `No se puede convertir ${repr(a[0])} en decimal.`); },
      list: a => L(a.length ? [...iter(a[0])] : []), tuple: a => T(a.length ? [...iter(a[0])] : []), set: a => D(a.length ? iter(a[0]).map(x => [x]) : [], 'set'), dict: a => !a.length ? D([]) : a[0]?.k === 'dict' ? D(items(a[0]).map(x => [...x])) : D(iter(a[0]).map(x => { const y = iter(x); return [y[0], y[1]]; })),
      any: a => iter(a[0]).some(truth), all: a => iter(a[0]).every(truth), type: a => `<class '${type(a[0])}'>`,
      input: () => err('RuntimeError', 'Aquí no hay teclado para `input()`. Guarda el valor directamente en una variable.')
    };
    const LM = {
      append: (l, a) => { arg(a, 1, 1, 'append'); l.push(a[0]); return null; }, pop: (l, a) => { if (!l.length) err('IndexError', 'La lista está vacía.'); return l.splice(a.length ? ix(l, a[0]) : l.length - 1, 1)[0]; }, insert: (l, a) => { arg(a, 2, 2, 'insert'); l.splice(n(a[0]), 0, a[1]); return null; },
      remove: (l, a) => { const i = l.findIndex(x => eq(x, a[0])); if (i < 0) err('ValueError', `${repr(a[0])} no está en la lista.`); l.splice(i, 1); return null; }, sort: (l, a, kw) => { const r = sort([...l], kw); l.splice(0, l.length, ...r); return null; }, reverse: l => { l.reverse(); return null; },
      extend: (l, a) => { l.push(...iter(a[0])); return null; }, index: (l, a) => { const i = l.findIndex(x => eq(x, a[0])); if (i < 0) err('ValueError', `${repr(a[0])} no está en la lista.`); return i; }, count: (l, a) => l.filter(x => eq(x, a[0])).length, copy: l => L([...l]), clear: l => { l.length = 0; return null; }
    };
    const SM = {
      upper: s => s.toUpperCase(), lower: s => s.toLowerCase(), title: s => s.toLowerCase().replace(/\p{L}+/gu, w => w[0].toUpperCase() + w.slice(1)), capitalize: s => s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : s, strip: s => s.trim(), split: (s, a) => L(a.length && a[0] !== null ? s.split(a[0]) : s.trim() ? s.trim().split(/\s+/) : []),
      join: (s, a) => { const l = iter(a[0]); if (l.some(x => typeof x !== 'string')) err('TypeError', '`join` solo une textos.'); return l.join(s); }, replace: (s, a) => { arg(a, 2, 2, 'replace'); return s.split(a[0]).join(a[1]); }, startswith: (s, a) => s.startsWith(a[0]), endswith: (s, a) => s.endsWith(a[0]), count: (s, a) => s.split(a[0]).length - 1, find: (s, a) => s.indexOf(a[0]), isdigit: s => /^\d+$/.test(s)
    };
    const DM = {
      get: (d, a) => { arg(a, 1, 2, 'get'); const p = d.m.get(hk(a[0])); return p ? p[1] : a[1] ?? null; }, items: d => L(items(d).map(p => T([...p]))), keys: d => L(items(d).map(p => p[0])), values: d => L(items(d).map(p => p[1])),
      pop: (d, a) => { const k = hk(a[0]), p = d.m.get(k); if (!p) { if (a.length > 1) return a[1]; err('KeyError', `El diccionario no tiene la clave ${repr(a[0])}.`); } d.m.delete(k); return p[1]; }, setdefault: (d, a) => { const k = hk(a[0]); if (!d.m.has(k)) d.m.set(k, [a[0], a[1] ?? null]); return d.m.get(k)[1]; }, update: (d, a) => { items(a[0]).forEach(p => { const e = d.m.get(hk(p[0])); if (e) e[1] = p[1]; else d.m.set(hk(p[0]), [...p]); }); return null; }, copy: d => D(items(d).map(p => [...p])), clear: d => { d.m.clear(); return null; }
    };
    const TM = { add: (d, a) => { if (!d.m.has(hk(a[0]))) d.m.set(hk(a[0]), [a[0]]); return null; }, discard: (d, a) => { d.m.delete(hk(a[0])); return null; }, remove: (d, a) => { if (!d.m.delete(hk(a[0]))) err('KeyError', `${repr(a[0])} no está en el conjunto.`); return null; } };
    const method = (o, m, a, kw, node) => {
      const tb = typeof o === 'string' ? SM : o?.k === 'list' ? LM : o?.k === 'dict' ? DM : o?.k === 'set' ? TM : o?.k === 'tuple' ? { index: LM.index, count: LM.count } : {};
      if (!Object.hasOwn(tb, m)) err('AttributeError', `Un valor de tipo \`${type(o)}\` no tiene \`.${m}()\`.` + (Object.keys(tb).length ? ` Prueba: ${Object.keys(tb).slice(0, 5).map(x => `\`.${x}()\``).join(', ')}.` : ''));
      const r = tb[m](o?.k === 'list' || o?.k === 'tuple' ? o.a : o, a, kw); if (o?.k === 'list' && m === 'append') mark(node, o.a.length - 1); if (o?.k === 'dict' && ['get', 'setdefault'].includes(m)) { const i = [...o.m.keys()].indexOf(hk(a[0])); if (i >= 0) mark(node, i); } return r;
    };
    // la misma expresión con los valores de este momento: v > 100 se vuelve 45 > 100
    const now = e => { const keep = hot; try { const s = pr(e); return s.length <= 60 ? s : null; } catch (x) { return null; } finally { hot = keep; } };
    const pr = e => { const small = v => v === null || isN(v) || typeof v === 'string', low = x => x.t === 'bin' && '+-'.includes(x.o) ? `(${pr(x)})` : pr(x), par = x => ['and', 'or', 'not'].includes(x.t) ? `(${pr(x)})` : pr(x);
      switch (e.t) {
        case 'lit': return repr(e.v); case 'name': { const v = get(e.n); return small(v) ? repr(v) : e.n; }
        case 'sub': { const v = ev(e); if (small(v)) return repr(v); throw 0; }
        case 'bin': return e.o === '+' || e.o === '-' ? `${pr(e.a)} ${e.o} ${low(e.b)}` : `${low(e.a)} ${e.o} ${low(e.b)}`; case 'neg': return '-' + low(e.a);
        case 'cmp': return pr(e.a) + e.l.map(([o, x]) => ` ${{ nin: 'not in', isn: 'is not' }[o] || o} ${pr(x)}`).join('');
        case 'and': case 'or': return `${par(e.a)} ${e.t} ${par(e.b)}`; case 'not': return `not ${par(e.a)}`;
        case 'call': if (e.f.t === 'name' && !Object.keys(e.kw).length) return `${e.f.n}(${e.args.map(pr).join(', ')})`; if (e.f.t === 'attr' && e.f.a.t === 'name' && !Object.keys(e.kw).length) return `${e.f.a.n}.${e.f.n}(${e.args.map(pr).join(', ')})`;
      } throw 0; };
    const names = (t, s) => { if (t.t === 'name') s.add(t.n); else if (t.a && Array.isArray(t.a)) t.a.forEach(x => names(x, s)); };
    const scan = (b, s, g) => b.forEach(x => { if (x.t === 'asg') x.tg.forEach(t => names(t, s)); if (x.t === 'aug') names(x.tg, s); if (x.t === 'for') names(x.v, s); if (x.t === 'def') s.add(x.n); if (x.t === 'global') x.n.forEach(q => g.add(q)); if (x.b && x.t !== 'def') scan(x.b, s, g); if (x.br) x.br.forEach(q => scan(q[1], s, g)); if (x.els) scan(x.els, s, g); });
    const vsay = t => t.t === 'name' ? t.n : t.t === 'tuple' || t.t === 'list' ? t.a.map(vsay).join(', ') : null;
    let cur = 0;
    const exec = b => { for (const s of b) { cur = s.line; const r = one(s); if (r) return r; } };
    const one = s => {
      switch (s.t) {
        case 'asg': { const calc = s.v.t === 'bin' ? now(s.v) : null, v = ev(s.v); cur = s.line; s.tg.forEach(t => assign(t, v)); const nm = vsay(s.tg[0]); const sw = s.tg[0].t === 'tuple' && s.tg[0].a.every(x => x.t === 'sub'); rec(s.line, sw ? 'Intercambia los dos valores de lugar.' : nm && !nm.includes(',') ? (calc && calc !== repr(v) ? `Calcula ${calc} = ${cut(repr(v))} y lo guarda en \`${nm}\`.` : `Guarda ${cut(repr(v))} en \`${nm}\`.`) : nm ? `Reparte los valores entre \`${nm}\`.` : `Cambia el valor: \`${code(s.line)}\`.`, sw ? 'intercambio' : cut(repr(v))); return; }
        case 'aug': { const a = ev(s.tg), v = ev(s.v), r = a?.k === 'list' && s.o === '+' ? (a.a.push(...iter(v)), a) : bin(s.o, a, v); cur = s.line; assign(s.tg, r); rec(s.line, `Actualiza el valor: ${cut(repr(a))} ${s.o} ${cut(repr(v))} = ${cut(repr(r))}.`, cut(repr(r))); return; }
        case 'expr': { const o = out.length, v = ev(s.e); cur = s.line; const w = out.slice(o).replace(/\n$/, ''); const isP = s.e.t === 'call' && s.e.f.t === 'name' && s.e.f.n === 'print'; rec(s.line, isP ? `Escribe en la consola: ${cut(w)}` : v === null ? `Ejecuta \`${code(s.line)}\`.` : `Calcula ${cut(repr(v))}, pero no lo guarda en ninguna variable.`, isP ? cut(w) : v === null ? undefined : cut(repr(v))); return; }
        case 'if': { for (const [q, b, l] of s.br) { cur = l; const w = now(q), v = ev(q), t = truth(v), src = code(l).replace(/^(el)?if /, '').replace(/^\(|\)$/g, m => m), val = w && w.replace(/'/g, '"') !== src.replace(/'/g, '"') ? w : ''; cur = l; rec(l, `¿\`${src}\`? ${val ? `Ahora es \`${val}\`. ` : ''}${t ? 'Sí (True): entra al bloque.' : 'No (False): se salta el bloque.'}`, (val && val.length < 34 ? val + ' → ' : '') + (t ? 'True' : 'False')); if (t) return exec(b); } return s.els ? exec(s.els) : undefined; }
        case 'while': { for (let i = 1; ; i++) { cur = s.line; const w = now(s.q), t = truth(ev(s.q)); rec(s.line, t ? `Vuelta ${i}: ${w ? `\`${w}\`` : 'la condición'} es True, así que repite.` : `${w ? `\`${w}\`` : 'La condición'} ya es False: el bucle termina.`, t ? `vuelta ${i}` : `${i - 1} ${i === 2 ? 'vuelta' : 'vueltas'}`); if (!t) return; const r = exec(s.b); if (r) { if (r.t === 'break') return; if (r.t === 'ret') return r; } } }
        case 'for': { const src = ev(s.it), l = src?.k === 'list' ? src.a : iter(src); let node = s.it, off = 0; if (node.t === 'call' && node.f.n === 'enumerate' || node.t === 'call' && node.f.t === 'attr' && ['items', 'keys', 'values'].includes(node.f.n)) node = node.args[0] || node.f.a; hot = []; if (!l.length) rec(s.line, 'No hay elementos que recorrer: el bucle no da ninguna vuelta.', '0 vueltas');
          for (let i = 0; i < l.length; i++) { cur = s.line; assign(s.v, l[i]); mark(node, i); const nm = vsay(s.v); rec(s.line, `Vuelta ${i + 1}: \`${nm}\` toma ${nm?.includes(',') ? 'los valores' : 'el valor'} ${cut(repr(l[i]))}.`, `${i + 1} ${i ? 'vueltas' : 'vuelta'}`); const r = exec(s.b); if (r) { if (r.t === 'break') return; if (r.t === 'ret') return r; } } return; }
        case 'def': { const asg = new Set(), glob = new Set(); scan(s.b, asg, glob); assign({ t: 'name', n: s.n }, { k: 'fn', n: s.n, ps: s.ps, df: s.ps.map(x => x[1] ? ev(x[1]) : undefined), b: s.b, asg, glob, line: s.line, up: S() === G ? null : S() }); rec(s.line, `Guarda la función \`${s.n}\`. Todavía no se ejecuta: espera a que la llames.`); return; }
        case 'return': { if (stack.length < 2) err('SyntaxError', '`return` solo va dentro de una función.'); const v = s.e ? ev(s.e) : null; cur = s.line; rec(s.line, `La función devuelve ${cut(repr(v))}.`, '→ ' + cut(repr(v))); return { t: 'ret', v }; }
        case 'break': rec(s.line, 'Sale del bucle.'); return { t: 'break' };
        case 'continue': rec(s.line, 'Salta a la siguiente vuelta.'); return { t: 'cont' };
      }
    };
    try { exec(prog); } catch (e) {
      if (e instanceof RangeError) e = new E('Demasiadas llamadas anidadas.', cur, 'RecursionError');
      if (!(e instanceof E)) throw e; notes.push({ line: e.line ?? cur, msg: e.message, kind: e.k });
    }
    return { frames, notes, out };
  }
  return { run, KW };
})();
if (typeof module !== 'undefined') module.exports = PyLab;
