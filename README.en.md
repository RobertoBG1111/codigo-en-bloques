# Código en bloques (Code in Blocks)

[Español](README.md) · **English**

![HTML](https://img.shields.io/badge/HTML-CSS-16233b) ![JavaScript](https://img.shields.io/badge/JavaScript-no_frameworks-16233b) ![Three.js](https://img.shields.io/badge/Three.js-0.147-16233b) ![SQL](https://img.shields.io/badge/SQL-PostgreSQL_rules-b96a24) ![Python](https://img.shields.io/badge/Python-basics-b96a24)

Write SQL or Python and see in 3D what happens to every row as you type, with no run button.

**[Open the app](https://robertobg1111.github.io/codigo-en-bloques/)** (the interface is in Spanish)

![A tower of blocks splits into four as GROUP BY ciudad is typed](docs/demo.gif)

## The problem

When you learn SQL, it is easy to memorize a query that works without understanding what happens inside it. For example:

```sql
SELECT * FROM ventas        -- sales
WHERE cupon <> 'HOLA10'     -- coupon
```

There are 16 sales and only 3 used that coupon, so you would expect 13 rows. It returns 2: the other 11 have no coupon (`NULL`), and comparing anything with `NULL` is neither true nor false.

In a real report, those 11 sales would be missing and nobody would notice. This app makes that step visible.

## What you can do

- **See each stage in its real execution order**, which is not the order you write it in.
- **Know why a row is dropped:** the table shows the comparison with its values, such as `90 > 100 → No`.
- **Compare the original table with the result.** Pointing at a row highlights its block.
- **Follow a Python program step by step**, with each variable as a block.
- **Load up to four CSV files of your own** and join them. The data stays in your browser.

It includes 36 examples, each with a challenge.

| Clause | What you see |
|---|---|
| `WHERE` | Rows that don't match are flattened |
| `JOIN` | Each row gets a cap in the color of its match |
| `GROUP BY` | Rows stack into one tower per group |
| `HAVING` | The whole tower is flattened |
| `OVER (PARTITION BY …)` | Rows are not merged: they line up in lanes |
| `ORDER BY` | Blocks line up in order |

## How it is built

| File | What it does |
|---|---|
| `index.html` | Structure and styles |
| `js/sql.js` | SQL engine that records where each row goes at every stage |
| `js/py.js` | Basic Python interpreter that saves the variables at every step |
| `js/view.js` | 3D scene with Three.js |
| `js/csv.js` | CSV file reader |
| `js/data.js` | Sample tables and examples |
| `js/app.js` | Connects the editor, the tables and the scene |
| `tests/comparar.js` | Compares both engines with SQLite and Python |

A regular engine only returns the result. This app needed the path of every row, and it had to tolerate half-written code, so both engines were written for it.

## Running it

There is nothing to install. Download the repository and open `index.html` with an internet connection (Three.js loads from a CDN).

To run the tests, with Node 18 or later and Python 3:

```bash
node tests/comparar.js
```

They compare 36 queries with SQLite and 14 programs with Python, and check that no half-written example breaks the app.

## Limitations

- It is for learning, not for work figures: it uses only the first 100 rows of each CSV.
- SQL does not include `UNION` or `WITH RECURSIVE`.
- Python does not include `import`, classes or `try`.
- The data is sample data. City and country figures are approximate.
- It has not been formally tested with students yet.

## How it was made

I built it with Claude. I defined the problem, what each step had to make clear, the design and what needed fixing; Claude wrote the code and the tests.

## Author

**Roberto Barrera García**, junior data analyst in Mérida, Yucatán, Mexico.

[LinkedIn](https://www.linkedin.com/in/robertobarreragarcia) · [GitHub](https://github.com/RobertoBG1111) · [usanodo.com](https://www.usanodo.com/)

Found a bug, or a line that doesn't make sense? Open an issue.
