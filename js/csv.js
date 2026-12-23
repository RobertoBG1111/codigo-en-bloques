// Lee un CSV en el navegador y lo convierte en una tabla del laboratorio. No se envía a ningún lado.
const CSVLab = (() => {
  const MAX = 100, MAXC = 20;
  const plain = s => s.replace(/ñ/gi, 'ni').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const BAD = new Set('list dict set str int float bool sum min max len range print abs round sorted reversed enumerate zip any all type input tuple partition rows if for in is not and or def while else return true false none'.split(' '));
  const safe = (s, alt) => { let n = plain(s).slice(0, 28) || alt; if (/^\d/.test(n)) n = 'c_' + n; return SQLLab.KW.has(n.toUpperCase()) || BAD.has(n) ? n + '_1' : n; };
  const uniq = (n, used) => { let k = n, i = 2; while (used.has(k)) k = n + '_' + i++; used.add(k); return k; };
  function split(t) { // respeta comillas, saltos de línea dentro de comillas y el separador más frecuente
    const head = t.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, ''), sep = [',', ';', '\t', '|'].map(c => [head.split(c).length, c]).sort((a, b) => b[0] - a[0])[0][1];
    const out = []; let row = [], f = '', q = false, i = 0;
    for (; i < t.length; i++) { const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"' && !f.trim()) { q = true; f = ''; } else if (c === sep) { row.push(f); f = ''; } else if (c === '\n') { row.push(f); out.push(row); row = []; f = ''; } else if (c !== '\r') f += c; }
    if (f || row.length) { row.push(f); out.push(row); }
    return { sep, rows: out.map(r => r.map(x => x.trim())).filter(r => r.some(Boolean)) };
  }
  // una columna es numérica solo si todos sus valores lo son; "007" y los teléfonos con ceros se quedan como texto
  const number = (s, comma) => { let x = s.replace(/^[$€£]\s*|\s*[$€£%]$/g, ''); if (comma && /^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+(,\d+)?$/.test(x)) x = x.replace(/\./g, '').replace(',', '.'); else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(x)) x = x.replace(/,/g, ''); return /^-?(0|[1-9]\d*)?(\.\d+)?$/.test(x) && /\d/.test(x) && Math.abs(+x) <= Number.MAX_SAFE_INTEGER ? +x : null; };
  function parse(text, name, taken) {
    text = text.replace(/^\uFEFF/, ''); if (text.startsWith('PK')) throw Error('Eso es un archivo de Excel. Ábrelo y guárdalo como CSV.');
    const { sep, rows } = split(text); if (rows.length < 2) throw Error('Necesito una primera línea con los nombres de las columnas y al menos una fila de datos.');
    const used = new Set(), cols = rows[0].slice(0, MAXC).map((c, i) => uniq(safe(c, 'columna_' + (i + 1)), used)), body = rows.slice(1), cut = body.slice(0, MAX), nul = s => s == null || s === '' || /^(null|n\/a|nan)$/i.test(s);
    const comma = sep === ';' || sep === '\t' && /\d,\d{1,2}(?!\d)/.test(text) && !/\d\.\d/.test(text), num = cols.map((_, i) => { const v = cut.map(r => r[i]).filter(x => !nul(x)); return v.length > 0 && v.every(x => number(x, comma) != null); });
    const t = new Set(taken); let nm = safe(name.replace(/\.[a-z0-9]+$/i, ''), 'mis_datos'); if (t.has(nm)) nm = uniq('mi_' + nm, t);
    return { name: nm, cols, rows: cut.map(r => cols.map((_, i) => nul(r[i]) ? null : num[i] ? number(r[i], comma) : r[i])), total: body.length, extra: Math.max(0, rows[0].length - MAXC) };
  }
  return { parse, MAX };
})();
if (typeof module !== 'undefined') module.exports = CSVLab;
