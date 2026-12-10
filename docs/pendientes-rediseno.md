# Rediseño: pendientes por revisar

Diagnóstico del 2026-11-30. Lo que sigue **no** se implementó porque necesita validar datos o una decisión.
H = hecho verificado en código · I = inferencia.

## Retirar Oportunidades (#2)
- H: `conocimientoStore`, `degasa_ofertas` y la tabla `ofertas` de IndexedDB los usa también **Ofertas y traslados**. `condicionTextoDeMaterial` (`core/oportunidad.ts`) lo usa `PedidoPanel.tsx:62`. `core/scoring.ts` lo usa la pestaña "Compatibilidad" de Admin. `ClienteDetallePanel.tsx:81` abre el panel `clienteConocimiento`.
- Tablas exclusivas: `degasa_oportunidades`, `degasa_interacciones`, `degasa_clientes_conocimiento` (con `contacto_telefono/correo`), `degasa_observaciones`, `degasa_reglas_aceptacion`.
- **Pregunta:** ¿se exportan los datos del CRM antes? ¿Se conservan los contactos de cliente (los necesita el mensaje al cliente, #18)?

## DRP → Operaciones (#5)
- H: aquí DRP solo guarda en IndexedDB (`DRP_AUTO_SEND=false`, `services/solicitudService.ts:200-204`) y exporta Excel. Los diálogos "Solicitar" están en paneles que se conservan (`panels/_shared.tsx`, `InvCondCeldaPanel`, `MaterialInventario`, `SugDetallePanel`).
- H: Operaciones (Apps Script, `access: DOMAIN`) ya tiene DRP completo (`src/server/envios.gs:1114-1490`), pero `doGet()` no lee parámetros: no hay enlaces profundos. Usa el libro `1jak_…`/`REQ VLAD`; esta app usa `AeDp_…`/pestaña "DRP".
- **Preguntas:** ¿cuál es el libro oficial? ¿Cuál es la URL `/exec`? ¿Se autoriza modificar Operaciones (`doGet(e)` para precargar material/centro)? ¿Qué hacer con las solicitudes locales existentes?

## Presupuesto en la gráfica de Inventario disponible (#6)
- H: el presupuesto existe solo por mes × región × gerencia × gpoCte × gpoVdor × sector × grupo de material (`core/facturacionLibros.ts:29-31`). **No hay presupuesto por material, cliente ni centro.**
- **Pregunta:** ¿se muestra el presupuesto del sector/grupo de los materiales visibles (con leyenda), o no se muestra? Provisional: solo cuando todos los visibles son de un mismo grupo.

## Precios de oferta que no salen en la ficha (#15)
- I (causa más probable): `vigentes()` descarta los autorizados con `costo ≤ 0` (`services/preciosService.ts:322`, `core/politicaPrecios.ts:328`). Para roles con `ver_costo=false`, la función `datos` vacía la columna Costo, así que se descartan todos.
- Secundarias: store sin recargar tras autorizar (`AppShell.tsx:89`), vigencia, ceros iniciales (`normMat` frente a `normCode`, `core/precioAutorizado.ts:27`).
- **Validar:** abrir el mismo material con un admin y con un usuario sin `ver_costo`.

## Ofertas: flujo y mensajes (#17, #18)
- H: no hay selección múltiple ni filtro por cliente en `GenerarOfertas.tsx`. Ya hay textos para copiar (`core/mensajeEjecutivo.ts`). No existe `mailto:` ni `wa.me`. El `celular` del ejecutivo existe en el catálogo pero no se usa.
- **Preguntas:** ¿qué hojas del Excel se pueden elegir? ¿Bastan `mailto:`/`wa.me` (abren la app del usuario, sin envío automático)? Depende del #2 (contactos).

## Regla de Inventario disponible (#19)
- H: no excluye PNC/dañados ni corta caducidad por fecha. El total es 1030+1031+1060 (`core/resumenSin.ts:39-40`); solo el 1032 queda fuera.
- I: "Libre utilización" de SAP podría ya excluir lo bloqueado.
- **Validar:** conciliar 3 materiales con PNC/CC contra el libro antes de cambiar totales.

## "Colaboradores" en Análisis directivo
- H: no hay tabla con ese nombre. Hay "Top 10 clientes" y "Por ejecutivo".
- **Pregunta:** ¿se refiere a "Por ejecutivo" o a `DetalleColaboradorPto` de Facturación?

## Otros pendientes detectados
- Facturación y Seg. de pedidos tienen resumen arriba de la tabla; por instrucción no se quita nada.
- Las vistas no muestran fuente ni fecha de actualización (solo el Topbar).
- El filtro Centro de Inventario disponible no afecta a la gráfica de facturación.
- El script de facturación lee solo la primera pestaña de cada libro.
