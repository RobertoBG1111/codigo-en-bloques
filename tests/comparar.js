// Compara los dos motores de la app con SQLite y Python reales.
// Uso: node tests/comparar.js   (necesita Node 18+ y Python 3)
const { execFileSync } = require('child_process');
const path = require('path'), js = f => path.join(__dirname, '..', 'js', f);
const SQL = require(js('sql.js')), PY = require(js('py.js')), { TABLES, EX } = require(js('data.js'));

const consultas = [
  ...EX.sql.map(e => e[1]),
  "SELECT ciudad, COUNT(cupon), COUNT(DISTINCT producto_id) c, MAX(total)-MIN(total) d FROM ventas GROUP BY ciudad",
  "SELECT p.nombre, v.id FROM productos p LEFT JOIN ventas v ON p.id = v.producto_id",
  "SELECT id, CASE WHEN total >= 300 THEN 'alta' WHEN total >= 100 THEN 'media' ELSE 'baja' END n, total / cantidad u, total * 1.0 / 7 x FROM ventas WHERE ciudad IN ('Lima', 'Madrid') OR cupon LIKE 'V%'",
  "SELECT id FROM ventas WHERE total BETWEEN 100 AND 200 AND NOT ciudad = 'Lima' AND cupon IS NULL",
  "SELECT cantidad, SUM(total) s FROM ventas WHERE cupon NOT IN ('VERANO') GROUP BY cantidad HAVING SUM(total) > 100",
  "SELECT id, NTILE(3) OVER (ORDER BY total, id) n, LEAD(total, 2, -1) OVER (PARTITION BY ciudad ORDER BY id) l, AVG(total) OVER (ORDER BY id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) m FROM ventas",
  "SELECT ciudad, SUM(total) s, RANK() OVER (ORDER BY SUM(total) DESC) r FROM ventas GROUP BY ciudad",
  "SELECT nombre FROM productos p WHERE NOT EXISTS (SELECT 1 FROM ventas v WHERE v.producto_id = p.id)",
  "SELECT nombre FROM productos WHERE id NOT IN (SELECT producto_id FROM ventas WHERE ciudad = 'Bogotá')",
  "WITH a AS (SELECT ciudad, SUM(total) t FROM ventas GROUP BY ciudad), b AS (SELECT AVG(t) p FROM a) SELECT ciudad, t, p FROM a JOIN b ON t > p",
  "DELETE FROM ventas WHERE total < (SELECT AVG(total) FROM ventas); SELECT id FROM ventas"
];
const programas = [...EX.python.map(e => e[1]),
  'print(7 // 2, -7 // 2, -7 % 3, 7 / 2, 2 ** 10, 0.1 + 0.2, round(2.5), round(3.14159, 2))',
  'print([x * x for x in range(6) if x % 2 == 0], sorted([3, 1, 2], reverse=True), f"{1234567.891:,.2f}|{5:>4}")',
  'def fact(n):\n    return 1 if n <= 1 else n * fact(n - 1)\nprint(fact(10))'];

const sqlite = JSON.parse(execFileSync('python3', ['-c', `
import sqlite3, json, sys
d = json.load(sys.stdin); out = []
for q in d['Q']:
    c = sqlite3.connect(':memory:')
    for t, x in d['T'].items():
        c.execute(f"create table {t}({','.join(x['cols'])})")
        c.executemany(f"insert into {t} values({','.join('?' * len(x['cols']))})", x['rows'])
    r = []
    for s in q.split(';'):
        if s.strip(): r = [list(z) for z in c.execute(s)]
    out.append(r)
print(json.dumps(out))`], { input: JSON.stringify({ T: TABLES, Q: consultas }) }));

let fallos = 0;
const fila = f => JSON.stringify(f.map(v => typeof v === 'number' ? +v.toFixed(6) : v));
consultas.forEach((q, i) => {
  const r = SQL.run(q, TABLES), a = r.frames.at(-1).units.filter(u => !u.out).map(u => fila(u.row)), b = sqlite[i].map(fila);
  // sin un ORDER BY final el orden no está definido: se compara el conjunto de filas
  if (!/\nORDER BY/.test(q)) { a.sort(); b.sort(); }
  if (r.notes.length || a.join() !== b.join()) { fallos++; console.log('SQL distinto:\n' + q, '\n app   ', a.join(), '\n sqlite', b.join(), r.notes); }
});
const tablas = Object.entries(TABLES).map(([k, t]) => `${k} = ${JSON.stringify(t.rows.map(r => Object.fromEntries(t.cols.map((c, i) => [c, r[i]]))))}`).join('\n');
programas.forEach(p => {
  const r = PY.run(p, TABLES), real = execFileSync('python3', ['-c', `null = None\n${tablas}\n${p}`], { env: { ...process.env, PYTHONIOENCODING: 'utf-8' } }).toString().replace(/\r/g, '');
  if (r.notes.length || r.out !== real) { fallos++; console.log('Python distinto:\n' + p, '\n app   ', r.out, '\n python', real, r.notes); }
});
// ningún código a medio escribir debe romper la app
for (const [l, lista] of Object.entries(EX)) for (const e of lista) for (let i = 0; i <= e[1].length; i++) {
  try { (l === 'sql' ? SQL : PY).run(e[1].slice(0, i), TABLES); } catch (x) { fallos++; console.log('Se rompe:', l, JSON.stringify(e[1].slice(0, i)), x.message); break; }
}
console.log(`${consultas.length} consultas y ${programas.length} programas comparados. Diferencias: ${fallos}`);
process.exit(fallos ? 1 : 0);
