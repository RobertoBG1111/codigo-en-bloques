// Datos y ejemplos de muestra. Los totales son cantidad × precio, salvo la venta 11, que no tiene producto registrado.
const TABLES = {
  ventas: { cols: ['id', 'ciudad', 'producto_id', 'cantidad', 'total', 'cupon'], rows: [
    [1, 'Mérida', 1, 3, 180, null], [2, 'Madrid', 4, 2, 190, 'HOLA10'], [3, 'Bogotá', 3, 4, 100, null], [4, 'Lima', 5, 1, 110, null],
    [5, 'Mérida', 5, 3, 330, 'HOLA10'], [6, 'Madrid', 1, 5, 300, null], [7, 'Bogotá', 2, 2, 90, null], [8, 'Lima', 3, 6, 150, 'VERANO'],
    [9, 'Mérida', 4, 4, 380, null], [10, 'Madrid', 2, 1, 45, null], [11, 'Bogotá', null, 1, 210, null], [12, 'Lima', 1, 2, 120, null],
    [13, 'Mérida', 3, 2, 50, 'VERANO'], [14, 'Madrid', 5, 4, 440, 'HOLA10'], [15, 'Bogotá', 4, 3, 285, null], [16, 'Mérida', 2, 4, 180, null] ] },
  productos: { cols: ['id', 'nombre', 'categoria', 'precio'], rows: [
    [1, 'Café', 'Bebidas', 60], [2, 'Té', 'Bebidas', 45], [3, 'Pan dulce', 'Panadería', 25], [4, 'Sándwich', 'Comida', 95], [5, 'Ensalada', 'Comida', 110], [6, 'Galleta', 'Panadería', 20] ] },
  publicaciones: { cols: ['id', 'creador_id', 'red', 'formato', 'vistas', 'likes', 'duracion_s'], rows: [
    [1, 1, 'TikTok', 'video', 48000, 5200, 32], [2, 1, 'Instagram', 'foto', 9000, 1100, null], [3, 2, 'YouTube', 'video', 31000, 2400, 610], [4, 2, 'TikTok', 'video', 22000, 1900, 45],
    [5, 3, 'Instagram', 'carrusel', 15000, 2300, null], [6, 3, 'Instagram', 'video', 27000, 3100, 28], [7, 4, 'YouTube', 'video', 64000, 7100, 840], [8, 4, 'YouTube', 'directo', 12000, 900, 3600],
    [9, 1, 'TikTok', 'video', 71000, 9800, 19], [10, 2, 'Instagram', 'foto', 6000, 540, null], [11, 3, 'TikTok', 'video', 8000, 700, 58], [12, 4, 'YouTube', 'video', 39000, 3300, 720],
    [13, 1, 'YouTube', 'directo', 8000, 1000, 2700], [14, 3, 'Instagram', 'carrusel', 21000, 3900, null] ] },
  creadores: { cols: ['id', 'nombre', 'tema', 'seguidores'], rows: [
    [1, 'Ana', 'Cocina', 85000], [2, 'Luis', 'Finanzas', 42000], [3, 'Sofía', 'Viajes', 61000], [4, 'Diego', 'Tecnología', 120000], [5, 'Carla', 'Viajes', 15000] ] },
  ciudades: { cols: ['id', 'ciudad', 'pais_id', 'region', 'poblacion', 'altitud', 'lat', 'lon'], rows: [
    [1, 'Ciudad de México', 1, 'Norteamérica', 9210000, 2240, 19.4, -99.1], [2, 'Mérida', 1, 'Norteamérica', 995000, 9, 21, -89.6], [3, 'Guadalajara', 1, 'Norteamérica', 1390000, 1566, 20.7, -103.3], [4, 'Monterrey', 1, 'Norteamérica', 1140000, 540, 25.7, -100.3],
    [5, 'Bogotá', 2, 'Sudamérica', 7900000, 2640, 4.7, -74.1], [6, 'Medellín', 2, 'Sudamérica', 2600000, 1495, 6.2, -75.6], [7, 'Quito', 3, 'Sudamérica', 2700000, 2850, -0.2, -78.5], [8, 'Lima', 4, 'Sudamérica', 10000000, 154, -12, -77],
    [9, 'Cusco', 4, 'Sudamérica', 430000, 3399, -13.5, -72], [10, 'Santiago', 5, 'Sudamérica', 6200000, 570, -33.4, -70.7], [11, 'Buenos Aires', 6, 'Sudamérica', 3120000, 25, -34.6, -58.4], [12, 'Córdoba', 6, 'Sudamérica', 1500000, 390, -31.4, -64.2],
    [13, 'Madrid', 7, 'Europa', 3330000, 657, 40.4, -3.7], [14, 'Barcelona', 7, 'Europa', 1660000, 12, 41.4, 2.2], [15, 'Sevilla', 7, 'Europa', 684000, 7, 37.4, -6] ] },
  paises: { cols: ['id', 'pais', 'superficie_km2', 'habitantes'], rows: [
    [1, 'México', 1964000, 130000000], [2, 'Colombia', 1142000, 53000000], [3, 'Ecuador', 256000, 18000000], [4, 'Perú', 1285000, 34000000], [5, 'Chile', 756000, 20000000], [6, 'Argentina', 2780000, 46000000], [7, 'España', 506000, 49000000], [8, 'Uruguay', 176000, 3400000] ] }
};
const SETS = [
  { id: 'ventas', name: 'Ventas', t: ['ventas', 'productos'], note: 'Una cafetería con sucursales en cuatro ciudades. Datos de muestra.' },
  { id: 'contenido', name: 'Contenido digital', t: ['publicaciones', 'creadores'], note: 'Publicaciones de creadores en tres redes. Datos de muestra.' },
  { id: 'geo', name: 'Geografía', t: ['ciudades', 'paises'], note: 'Los bloques se colocan según su latitud y longitud. Las cifras son aproximadas, solo para practicar.' },
  { id: 'mio', name: 'Tus datos', t: [], note: '' }
];
const EX = {
  sql: [
    ['Tu primera consulta', `SELECT ciudad, total\nFROM ventas\nWHERE total > 100\nORDER BY total DESC\nLIMIT 5`, 'Cambia el `100` por otros números, tecla por tecla. ¿Desde qué valor quedan menos de cinco filas?'],
    ['Agrupar', `SELECT ciudad, SUM(total) AS ingresos\nFROM ventas\nWHERE total > 100\nGROUP BY ciudad\nORDER BY ingresos DESC`, 'Cambia `SUM(total)` por `COUNT(*)`. ¿Sigue ganando la misma ciudad?'],
    ['Ver la tabla', `SELECT *\nFROM ventas`, 'Cambia `*` por `ciudad, cantidad` y mira qué pasa con la altura.'],
    ['Filtrar', `SELECT id, ciudad, total\nFROM ventas\nWHERE total > 100\n  AND ciudad <> 'Lima'`, 'Cambia `AND` por `OR`. ¿Pasan más filas o menos? Piénsalo antes de escribir.'],
    ['Ordenar', `SELECT id, total\nFROM ventas\nORDER BY total DESC\nLIMIT 5`, 'Borra `DESC`. ¿Qué cinco ventas te quedan ahora?'],
    ['Filtrar grupos', `SELECT ciudad, AVG(total) AS promedio\nFROM ventas\nGROUP BY ciudad\nHAVING COUNT(*) >= 4\nORDER BY promedio DESC`, 'Pasa la condición a `WHERE` y lee el aviso: explica cuándo existe cada grupo.'],
    ['Unir tablas', `SELECT p.categoria, SUM(v.total) AS ingresos\nFROM ventas v\nJOIN productos p ON v.producto_id = p.id\nGROUP BY p.categoria`, 'Una venta desaparece en el `JOIN`. Cámbialo por `LEFT JOIN` y encuéntrala.'],
    ['Trampa del NULL', `SELECT id, cupon, total\nFROM ventas\nWHERE cupon <> 'HOLA10'`, 'Hay ventas sin cupón que no aparecen. Añade `OR cupon IS NULL`.'],
    ['Vistas por red', `SELECT red, SUM(vistas) AS alcance\nFROM publicaciones\nGROUP BY red\nORDER BY alcance DESC`, 'Cambia `SUM` por `AVG`. ¿Lidera la misma red? Explica por qué total y promedio pueden contar historias distintas.', 'contenido'],
    ['Tasa de interacción', `SELECT id, red, ROUND(likes * 100.0 / vistas, 1) AS tasa\nFROM publicaciones\nWHERE vistas > 10000\nORDER BY tasa DESC\nLIMIT 5`, 'Quita el `WHERE`. ¿Una tasa alta con pocas vistas significa lo mismo?', 'contenido'],
    ['Rendimiento por creador', `SELECT c.nombre, SUM(p.vistas) AS vistas\nFROM creadores c\nLEFT JOIN publicaciones p ON p.creador_id = c.id\nGROUP BY c.nombre\nORDER BY vistas DESC NULLS LAST`, 'Hay alguien que nunca publicó. ¿Qué pasa con esa fila si usas `JOIN`?', 'contenido'],
    ['Mapa de ciudades', `SELECT ciudad, poblacion\nFROM ciudades\nWHERE poblacion > 2000000`, 'Muestra solo el sur: cambia la condición por `lat < 0`.', 'geo'],
    ['Ciudades más altas', `SELECT ciudad, altitud\nFROM ciudades\nWHERE altitud > 1000\nORDER BY altitud DESC`, 'Filtra también por `region`. ¿Queda alguna en Europa?', 'geo'],
    ['Densidad por país', `SELECT pais, habitantes / superficie_km2 AS densidad\nFROM paises\nORDER BY densidad DESC`, 'La división entre enteros pierde los decimales. Escribe `habitantes * 1.0 / superficie_km2` y compara.', 'geo'],
    ['UPDATE: cambiar datos', `UPDATE ventas\nSET total = total * 0.9\nWHERE cupon = 'HOLA10';\n\nSELECT id, cupon, total\nFROM ventas`, 'Borra el `WHERE`. ¿A cuántas filas les llega el descuento?', 'ventas', 1],
    ['DELETE: borrar filas', `DELETE FROM ventas\nWHERE total < 100;\n\nSELECT ciudad, COUNT(*) AS ventas\nFROM ventas\nGROUP BY ciudad`, 'Por esto se prueba primero con `SELECT`: cambia `DELETE` por `SELECT *` y revisa qué ibas a borrar.', 'ventas', 1],
    ['INSERT: agregar filas', `INSERT INTO ventas (id, ciudad, producto_id, cantidad, total)\nVALUES (17, 'Lima', 4, 5, 475);\n\nSELECT ciudad, SUM(total) AS ingresos\nFROM ventas\nGROUP BY ciudad`, 'No diste valor para `cupon`. ¿Qué quedó guardado ahí?', 'ventas', 1],
    ['Comparar con el promedio', `SELECT id, ciudad, total\nFROM ventas\nWHERE total > (\n  SELECT AVG(total)\n  FROM ventas\n)`, 'Escribe `WHERE total > AVG(total)` y lee el aviso. ¿Por qué hace falta la subconsulta?', 'ventas', 2],
    ['Lista con IN', `SELECT nombre, precio\nFROM productos\nWHERE id IN (\n  SELECT producto_id\n  FROM ventas\n  WHERE ciudad = 'Lima'\n)`, 'Pon `NOT IN` y cambia `Lima` por `Bogotá`. No queda nada: busca el NULL culpable.', 'ventas', 2],
    ['Comparar con su grupo', `SELECT v.id, v.ciudad, v.total\nFROM ventas v\nWHERE v.total > (\n  SELECT AVG(x.total)\n  FROM ventas x\n  WHERE x.ciudad = v.ciudad\n)`, 'Mira la comparación de cada fila: ¿por qué el número de la derecha cambia?', 'ventas', 2],
    ['Por pasos con WITH', `WITH por_red AS (\n  SELECT red, SUM(vistas) AS alcance\n  FROM publicaciones\n  GROUP BY red\n)\nSELECT red, alcance\nFROM por_red\nWHERE alcance > 100000`, 'Consigue el mismo resultado sin `WITH`, usando `HAVING`. ¿Cuál se lee mejor?', 'contenido', 2],
    ['Ranking por grupo', `SELECT ciudad, total,\n  RANK() OVER (\n    PARTITION BY ciudad\n    ORDER BY total DESC\n  ) AS lugar\nFROM ventas`, 'Mérida tiene un empate. Cambia `RANK` por `ROW_NUMBER` y luego por `DENSE_RANK`.', 'ventas', 2],
    ['Total acumulado', `SELECT id, total,\n  SUM(total) OVER (\n    ORDER BY id\n  ) AS acumulado\nFROM ventas`, 'Agrega `PARTITION BY ciudad` antes del `ORDER BY`. ¿Cuándo vuelve a empezar la suma?', 'ventas', 2],
    ['Comparar con la anterior', `SELECT id, total,\n  total - LAG(total) OVER (\n    ORDER BY id\n  ) AS cambio\nFROM ventas\nWHERE ciudad = 'Mérida'`, 'La primera fila da NULL. Dale un valor por defecto: `LAG(total, 1, 0)`.', 'ventas', 2],
    ['El mejor de cada grupo', `SELECT red, id, vistas\nFROM (\n  SELECT red, id, vistas,\n    ROW_NUMBER() OVER (\n      PARTITION BY red\n      ORDER BY vistas DESC\n    ) AS lugar\n  FROM publicaciones\n) t\nWHERE lugar = 1`, 'Consigue los dos mejores. Después intenta quitar la subconsulta y lee el aviso.', 'contenido', 2]
  ],
  python: [
    ['Acumular', `ventas = [180, 190, 100, 330, 45]\ntotal = 0\n\nfor venta in ventas:\n    total += venta\n\npromedio = total / len(ventas)\nprint(f"Promedio: {promedio:.1f}")`, 'Mueve `promedio = …` dentro del `for`. ¿Cuántas veces se calcula ahora?'],
    ['Variables', `precio = 60\ncantidad = 3\ntotal = precio * cantidad\n\nprecio = 80\nprint(total)`, '`precio` cambió, pero `total` no. ¿Qué línea tendrías que repetir?'],
    ['Decidir', `ventas = [180, 45, 330, 90, 210]\ngrandes = []\n\nfor v in ventas:\n    if v > 100:\n        grandes.append(v)\n\nprint(grandes)`, 'Agrega un `else:` que guarde las demás en otra lista.'],
    ['Agrupar con dict', `ciudades = ["Lima", "Madrid", "Lima", "Mérida", "Lima"]\nconteo = {}\n\nfor c in ciudades:\n    conteo[c] = conteo.get(c, 0) + 1\n\nprint(conteo)`, 'Es el `GROUP BY` hecho a mano. Quita `.get(c, 0)`, usa `conteo[c]` y lee el error.'],
    ['Función', `def con_iva(precio, tasa=0.16):\n    impuesto = precio * tasa\n    return precio + impuesto\n\na = con_iva(100)\nb = con_iva(250, 0.21)\nprint(a, b)`, 'Intenta imprimir `impuesto` fuera de la función. ¿Por qué no existe ahí?'],
    ['Bucle while', `saldo = 100\nmeses = 0\n\nwhile saldo < 200:\n    saldo = saldo * 1.2\n    meses += 1\n\nprint(meses)`, 'Cambia `1.2` por `1.0`: el laboratorio detecta que el bucle nunca termina.'],
    ['Ordenamiento burbuja', `n = [5, 2, 8, 1, 6]\n\nfor i in range(len(n)):\n    for j in range(len(n) - 1 - i):\n        if n[j] > n[j + 1]:\n            n[j], n[j + 1] = n[j + 1], n[j]\n\nprint(n)`, 'Cambia `>` por `<`. ¿En qué orden termina?'],
    ['Recorrer la tabla', `ingresos = 0\n\nfor fila in ventas:\n    if fila["ciudad"] == "Mérida":\n        ingresos += fila["total"]\n\nprint(ingresos)`, 'Es un `WHERE` con `SUM`. Cambia la ciudad y comprueba el resultado con SQL.', 'ventas'],
    ['Vistas por red', `alcance = {}\n\nfor p in publicaciones:\n    red = p["red"]\n    alcance[red] = alcance.get(red, 0) + p["vistas"]\n\nprint(alcance)`, 'Compáralo con el `GROUP BY` de SQL. ¿Qué línea hace el papel de `SUM`?', 'contenido'],
    ['Ciudades altas', `altas = []\n\nfor c in ciudades:\n    if c["altitud"] > 2000:\n        altas.append(c["ciudad"])\n\nprint(altas)`, 'Escríbelo en una sola línea con una comprensión de lista.', 'geo'],
    ['Cambiar la tabla', `subidas = 0\n\nfor p in productos:\n    if p["categoria"] == "Bebidas":\n        p["precio"] = p["precio"] + 5\n        subidas += 1\n\nprint(subidas)`, 'Abre la pestaña Ventas y mira cambiar los precios. ¿Cómo lo harías con `UPDATE`?', 'ventas', 1]
  ]
};
if (typeof module !== 'undefined') module.exports = { TABLES, EX, SETS };
