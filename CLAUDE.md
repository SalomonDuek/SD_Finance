# $D Finance – contexto del proyecto

App web de finanzas personal (uso propio, quizás se comparta con amigos más adelante). Interfaz en español (es-AR). Se publica en GitHub Pages (repo `SD_Finance`).

## Stack y archivos
- HTML + CSS + JavaScript puro. Sin frameworks, sin build, sin dependencias.
- `index.html`, `style.css`, `script.js` (app), `sync.js` (login y sincronización con Supabase), `iconoSD.png`.
- Son scripts clásicos, no módulos. `sync.js` se carga DESPUÉS de `script.js` y usa sus variables globales (`S`, `save`, `render`, `renderForm`, `esc`, `editId`). No pueden repetirse nombres de variables entre los dos archivos.
- El script chico del `<head>` que fija el tema antes de pintar es obligatorio (evita el parpadeo).

## Qué hace la app
- Tres saldos: efectivo ARS, banco/billetera virtual ARS (al tocarlo se abre el detalle por billetera) y dólares en efectivo.
- Movimientos con fecha y hora: sueldo (ARS), gasto (con categoría y detalle), mover pesos entre cuentas, compra de USD y venta de USD.
- Suscripciones (nombre, monto aproximado, día de pago; mensual o anual): se ven ordenadas por próximo pago, con total aproximado por mes. Solo informativas, no generan movimientos.
- Resumen mensual con navegación por mes, tabla del año completo, gastos por categoría, edición y borrado de movimientos, categorías propias, exportar/importar copia de seguridad en JSON.
- Modo claro/oscuro con transición circular (View Transition) y diseño adaptable a celu, tablet y compu.

## Reglas de negocio (no cambiar sin avisar)
- La cotización de cada compra/venta de USD se calcula sola: pesos / dólares. NO hay dólar en vivo (decisión del dueño: se fija en lo que cobra el cambista).
- `Ahorré` = ingresos − gastos. `Me sobró` = Ahorré − pesos netos cambiados a USD. `Te queda para gastar` = saldo del mes anterior + Me sobró (se arrastra de mes a mes).
- Mover pesos entre cuentas no cambia el total en pesos.
- Los montos se muestran sin `,00`. Al escribir, el punto de miles se pone solo y la coma es el decimal (máx. 2 decimales).

## Datos
- Los movimientos NO se guardan en localStorage (decisión del dueño: usa celu, tablet y compu, y la única fuente de datos es Supabase). En localStorage solo van `finanzas.theme` (tema) y `finanzas.auth` (sesión de Supabase).
- Forma de `S`: `{ mov: [...], cats?: [...], del?: [ids], subs?: [...] }`. Suscripción: `{ id, name, ars, freq: 'mensual'|'anual', day, mon? }` (`mon` 0–11, solo anuales). Se guardan en `ajustes.suscripciones` (jsonb) y van en el export como `subs`.
- Movimiento: `{ id, type, ts, ars?, usd?, from?, to?, cat?, note?, sync? }`. `type` ∈ sueldo | extra | rendimiento | reintegro | gasto | mover | ajuste | compra | venta. Cuentas (definidas en `ACC`): `efec` | `banco` (Banco / otros, incluye lo anterior a las billeteras) | `mp` | `naranja` | `personal` | `arq` | `astro` | `prex`, y `usd` solo en ajustes en dólares. `ts` es texto `YYYY-MM-DDTHH:mm`.
- COMPATIBILIDAD: no cambiar la forma de los datos guardados ni del JSON exportado sin dar una migración. Los backups viejos deben seguir importándose. El export no incluye `sync` ni `del`.

## Supabase (Free plan)
- Login con mail y contraseña. El registro de usuarios nuevos está desactivado.
- Tablas `movimientos` y `ajustes` con RLS: cada usuario solo ve sus filas. Mapeo local → tabla: `type`→`tipo`, `from`→`origen`, `to`→`destino`, `note`→`nota`.
- Sincronización: `syncNow` es el único que escribe en la nube. Sube los pendientes (movimientos sin `sync`, borrados en `S.del`, categorías con `catsPend`) y después baja todo. Los pendientes viven solo en memoria: si falla, se reintenta solo y se avisa antes de cerrar. Se dispara tras cada cambio, al volver a la pestaña, al reconectar y con el botón Sincronizar.
- La clave "publishable" que está en `sync.js` es pública a propósito. NUNCA usar, pedir ni escribir la clave `service_role` ni la contraseña de la base.
- El plan gratis pausa el proyecto tras ~7 días sin actividad y no hace backups automáticos. Para evitar la pausa, `.github/workflows/ping.yml` llama a `rpc/ping` todos los días.

## Cómo trabajar acá
- Hacer cambios mínimos y puntuales. No rediseñar ni renombrar sin que se pida.
- Textos de la interfaz en español rioplatense. Identificadores del código como están.
- Probar en el navegador (celu, tablet, compu; claro y oscuro) y verificar que los cálculos, totales y la tabla anual sigan dando igual.
- No hacer commit ni push sin que se pida. Explicar siempre qué se cambió y por qué.
