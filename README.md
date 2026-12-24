# CajaFarmacia

Aplicación web propia y local para prever la caja de una farmacia:
qué es de la farmacia y qué es tuyo, qué pagos y cobros vienen, cuál es el
día de saldo más bajo y qué pasa si pruebas decisiones (sueldo, obra,
ampliar el equipo, un imprevisto, vacaciones).

Sin servidor, sin cuentas y sin dependencias: HTML, CSS y JavaScript
vanilla. **Tus datos no salen de tu navegador** (se guardan en
`localStorage`).

## Qué hace

- **Importa extractos bancarios** en formato **Norma 43** (registros
  11/22/23/33/88) y **CSV** bancario (fecha, concepto, importe o
  cargo/abono, con números en formato español).
- **Separa farmacia y personal** con reglas de palabras clave editables
  (`HEFAME = farmacia`, `SUPERMERCADO = personal`…), corregibles a mano
  movimiento a movimiento.
- **Panel** con saldo de hoy, cuánto es de la farmacia y cuánto tuyo,
  tu colchón mínimo, el día más justo de los próximos 90 días y los
  próximos pagos y cobros.
- **Previsión diaria de caja a 90 días** (configurable) con gráfico,
  saldo mínimo con su fecha y alerta de días bajo el colchón.
- **Escenarios base / prudente / optimista** comparados, con porcentajes
  de cobros y pagos y retraso del ingreso del SOE del Colegio editables.
- **Simulador «juega con tu caja»**: sueldo extra mensual, una persona
  más en el equipo, obra/inversión única, imprevisto y vacaciones, sin
  alterar tus datos reales.
- **Pagos y cobros recurrentes y puntuales** (crear, editar, borrar,
  activar/desactivar), con día del mes o «último día».
- **Copia de seguridad JSON** exportable e importable.

Viene preconfigurada, como plantilla editable, con el patrón de recibos
de HEFAME (tres recibos de compras al mes de unos 14.000 € los días 10,
20 y último día del mes, más recibos menores de unos 1.000 €) y un
colchón mínimo de 14.000 € (cubrir el próximo pago gordo de HEFAME).
Los demás datos de arranque son **de ejemplo, ficticios**, y están
etiquetados como tal: sustitúyelos por los tuyos o pulsa «Empezar de
cero».

## Cómo usarla

1. Abre `index.html` en tu navegador (doble clic vale), o publícala en
   GitHub Pages como se explica abajo.
2. Pulsa **Importar extracto** y elige el fichero Norma 43 o CSV que te
   descargas del banco. Los movimientos se separan en farmacia/personal
   con tus reglas; corrige lo que haga falta en la pestaña
   **Movimientos**.
3. En **Pagos y cobros**, ajusta los recurrentes a tu farmacia: HEFAME,
   resto de proveedores, SOE del Colegio, Hacienda, nóminas, alquiler…
4. En **Ajustes**, confirma el saldo de hoy y tu colchón mínimo.
5. Mira el **Panel** y la **Previsión y escenarios**. Prueba decisiones
   en **Juega con tu caja**.
6. De vez en cuando, **Exportar copia** para guardar un JSON de
   seguridad fuera del navegador.

> Los datos viven en el `localStorage` de ese navegador y ese equipo.
> Si cambias de navegador o borras los datos de navegación, necesitarás
> la copia JSON para recuperarlos.

## Publicarla en GitHub Pages

1. Crea un repositorio en GitHub (por ejemplo `caja-farmacia`) y sube el
   contenido de esta carpeta a la rama `main`:

   ```bash
   git init
   git add .
   git commit -m "CajaFarmacia: previsión de caja local para farmacias"
   git branch -M main
   git remote add origin https://github.com/TU-USUARIO/caja-farmacia.git
   git push -u origin main
   ```

2. En el repositorio, ve a **Settings → Pages**.
3. En **Build and deployment → Source**, elige **Deploy from a branch**,
   rama `main` y carpeta `/ (root)`. Guarda.
4. En un minuto tendrás la app en
   `https://TU-USUARIO.github.io/caja-farmacia/`.

Aunque esté publicada en GitHub Pages, la aplicación sigue siendo
local: el código se descarga a tu navegador y tus datos se guardan solo
ahí. No subas nunca extractos bancarios ni copias JSON al repositorio.

## Estructura

```
index.html        Interfaz (una página, pestañas)
css/styles.css    Estilos
js/parser.js      Parser Norma 43 y CSV (sin dependencias)
js/forecast.js    Motor de previsión, escenarios y simulador
js/app.js         Interfaz, estado en localStorage, gráficos en canvas
tests/            Tests con el runner integrado de Node
```

## Tests

Requiere Node.js (sin instalar nada):

```bash
node --test tests/parser.test.js tests/forecast.test.js
```

Cubren el parser Norma 43 (cabecera, movimientos con concepto
complementario, saldo final), el CSV bancario y el motor de previsión
(patrón de recibos de fin de mes, saldo mínimo, días bajo el colchón,
escenario prudente con retraso del SOE y simulador).

## Límites

- La previsión es tan buena como los pagos y cobros que metas: si un
  proveedor cambia importe o fecha, actualiza su recurrente.
- El saldo de hoy se toma del saldo final del extracto Norma 43 o del
  valor que pongas en Ajustes; no hay conexión con el banco.
- Es una herramienta de organización y previsión, no asesoramiento
  financiero, fiscal ni contable.
