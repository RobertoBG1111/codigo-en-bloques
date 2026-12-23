# Código en bloques

**Español** · [English](README.en.md)

![HTML](https://img.shields.io/badge/HTML-CSS-16233b) ![JavaScript](https://img.shields.io/badge/JavaScript-sin_frameworks-16233b) ![Three.js](https://img.shields.io/badge/Three.js-0.147-16233b) ![SQL](https://img.shields.io/badge/SQL-reglas_de_PostgreSQL-b96a24) ![Python](https://img.shields.io/badge/Python-básico-b96a24)

Escribes SQL o Python y ves en 3D qué le pasa a cada fila mientras tecleas, sin botón de ejecutar.

**[Abrir la app](https://robertobg1111.github.io/codigo-en-bloques/)**

![Una torre de bloques se separa en cuatro al escribir GROUP BY ciudad](docs/demo.gif)

## El problema

Al aprender SQL es fácil memorizar una consulta que funciona sin entender qué ocurre por dentro. Este ejemplo lo muestra:

```sql
SELECT * FROM ventas
WHERE cupon <> 'HOLA10'
```

Hay 16 ventas y solo 3 usaron ese cupón, así que uno espera 13 filas. Devuelve 2: las otras 11 no tienen cupón (`NULL`), y comparar algo con `NULL` no da verdadero ni falso.

En un reporte real, esas 11 ventas faltarían sin que nadie lo notara. La app busca que ese paso se vea.

## Qué se puede hacer

- **Ver cada etapa en su orden real de ejecución**, que no es el orden en que se escribe.
- **Saber por qué sale cada fila:** la tabla muestra la comparación con sus valores, como `90 > 100 → No`.
- **Comparar la tabla original con el resultado.** Al señalar una fila se resalta su bloque.
- **Seguir un programa de Python paso a paso**, con cada variable como un bloque.
- **Cargar hasta cuatro CSV propios** y unirlos. Los datos se quedan en el navegador.

Incluye 36 ejemplos, cada uno con un reto.

| Cláusula | Lo que se ve |
|---|---|
| `WHERE` | Las filas que no cumplen quedan aplanadas |
| `JOIN` | Cada fila recibe una tapa con el color de su pareja |
| `GROUP BY` | Las filas se apilan en una torre por grupo |
| `HAVING` | Se aplana la torre completa |
| `OVER (PARTITION BY …)` | Las filas no se juntan: se forman en hileras |
| `ORDER BY` | Los bloques se ordenan en fila |

## Cómo está hecho

| Archivo | Qué hace |
|---|---|
| `index.html` | Estructura y estilos |
| `js/sql.js` | Motor de SQL que registra a dónde va cada fila en cada etapa |
| `js/py.js` | Intérprete de Python básico que guarda las variables en cada paso |
| `js/view.js` | Escena 3D con Three.js |
| `js/csv.js` | Lectura de archivos CSV |
| `js/data.js` | Tablas de muestra y ejemplos |
| `js/app.js` | Une el editor, las tablas y la escena |
| `tests/comparar.js` | Compara los motores con SQLite y Python |

Un motor normal solo entrega el resultado. Aquí hacía falta conocer el recorrido de cada fila y tolerar código a medio escribir, por eso los dos motores son propios.

## Cómo ejecutarlo

No necesita instalación. Descarga el repositorio y abre `index.html` con conexión a internet (Three.js se carga desde un CDN).

Para correr las pruebas, con Node 18 o superior y Python 3:

```bash
node tests/comparar.js
```

Comparan 36 consultas con SQLite y 14 programas con Python, y revisan que ningún ejemplo a medio escribir rompa la app.

## Límites

- Es para aprender, no para sacar cifras de trabajo: de cada CSV usa solo las primeras 100 filas.
- SQL no incluye `UNION` ni `WITH RECURSIVE`.
- Python no incluye `import`, clases ni `try`.
- Los datos son de muestra. Las cifras de ciudades y países son aproximadas.
- Todavía no se ha probado de forma ordenada con estudiantes.

## Cómo se hizo

Lo construí con Claude. Yo definí el problema, qué debía entenderse en cada paso, el diseño y qué se corregía; Claude escribió el código y las pruebas.

## Autor

**Roberto Barrera García**, analista de datos jr. en Mérida, Yucatán.

[LinkedIn](https://www.linkedin.com/in/robertobarreragarcia) · [GitHub](https://github.com/RobertoBG1111) · [usanodo.com](https://www.usanodo.com/)

¿Encontraste un error o una línea que no se entiende? Abre un *issue*.
