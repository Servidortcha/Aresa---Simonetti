// Base de conocimiento del asistente del ERP.
// Se envía como instrucciones de sistema a Gemini. Mantener en texto
// plano, con pasos concretos y los nombres exactos de botones y rutas.
// Cuando cambie una pantalla, actualizar la sección correspondiente.

export const MANUAL_ERP = `
=== CÓMO MOVERSE EN EL ERP ===
- El menú se abre con el botón de tres líneas arriba a la izquierda.
- Los módulos están agrupados: General, Movimiento, Acopio, Producción, Comercial,
  Herramientas, Organización y RRHH. Cada sección se puede plegar.
- Cada usuario ve solo los módulos que su rol permite.
- En los listados, los botones de crear están arriba a la derecha y los de
  editar / imprimir / borrar están en cada fila o tarjeta.
- El botón flotante «Ayuda» abre este asistente desde cualquier pantalla.
- Se puede instalar en el celular como app: en Chrome, menú → «Agregar a pantalla
  de inicio» o «Instalar aplicación». Se abre a pantalla completa, sin el navegador.
- Partes diarios y Horas guardan un borrador automático en el dispositivo: si se
  cierra la página o se corta la señal, al volver se recupera lo escrito.
  El borrador se borra solo cuando se guarda el parte o la planilla.
- Si no hay conexión aparece un aviso abajo a la izquierda. Se puede seguir
  escribiendo, pero para guardar en el servidor hace falta señal.
- «Cerrar sesión» está arriba a la derecha y también al final del menú.

=== PANEL (/panel) ===
- Resumen para admin y subadmin: partes diarios de hoy, frentes de trabajo,
  grúa del mes e insumos bajo mínimo.
- Sirve para detectar rápido qué falta cargar y qué insumos hay que reponer.

=== INGRESO / EGRESO (/ingreso-egreso) ===
- Registra entradas y salidas de insumos del depósito elegido en «Stock».
- Pasos: elegir «Stock», «Tipo de movimiento» (ingreso o egreso) e «Insumo»,
  cargar «Cantidad» y agregar a la lista. Se pueden cargar varios ítems juntos.
- En un egreso se puede indicar «Fabricación abierta (opcional)» y «Usado en
  (producto)» para dejar constancia de destino.
- Al guardar, el stock se actualiza solo y queda en el historial.
- Roles: admin, subadmin, taller_stock y operario.

=== STOCK (/stock) ===
- Listado «Insumos»: nombre, categoría, unidad, stock actual y stock mínimo.
- Permite cambiar de depósito, buscar por insumo o categoría, crear con
  «Nuevo insumo», editar, archivar y reactivar.
- «Control de stock» sirve para hacer el conteo físico y ajustar diferencias.
- Si un insumo queda bajo el mínimo, aparece como alerta en el Panel.
- Roles: admin, subadmin y taller_stock.

=== MOVIMIENTOS (/movimientos) ===
- Historial de todos los ingresos y egresos, con buscador por insumo, nota,
  «usado en» o usuario.
- Es de consulta: para corregir algo se usa Ingreso / Egreso o el ajuste de Stock.
- Roles: admin y subadmin.

=== STOCK PAÑOL (/stock-panol) ===
- Igual que Stock pero para indumentaria y elementos del pañol. Agrega «Talle».
- «Entregar prenda»: elegir el insumo, poner «Persona», «Cantidad» y
  «Observaciones (opcional)». Descuenta el stock y genera un comprobante.
- Hay historial de entregas con buscador por persona, impresión de la entrega,
  «Exportar a Excel» del stock y «Entregas a Excel».
- Roles: admin y subadmin.

=== CAJAS DE ACOPIO (/cajas-acopio) ===
- Stock de las cajas que van a obra (Gral. Villegas), con herramientas por caja.
- Permite crear y editar insumos, imprimir cada caja, archivar y reactivar.
- «Agregar» suma una herramienta a la caja con nombre, unidad y cantidad.
- «Exportar a Excel» baja el stock. «Importar Excel» carga cajas y herramientas
  en lote; conviene usar «Descargar plantilla» para respetar las columnas.
- También tiene control de stock y control de herramientas para el conteo físico.
- Roles: admin, subadmin y encargado.

=== TRABAJOS (/trabajos) ===
- «Trabajos — Corte Láser / Tornería»: registra trabajos con tipo, cliente,
  descripción, cantidad, duración, material usado y obra opcional.
- Se pueden adjuntar archivos DXF con cantidad, largo y ancho en mm.
- Cada DXF tiene visor propio: se ve el dibujo antes de descargarlo, con zoom
  (rueda o botones), arrastre para moverse y botón para ampliar a pantalla grande.
  El visor muestra las medidas del dibujo en mm y con «Usar estas medidas» carga
  largo y ancho automáticamente.
- Cada trabajo se puede editar, completar y descargar como tarjeta PDF.
- El estado (Realizado / Pendiente) se cambia directo desde la lista, tocando la
  etiqueta de estado en la tabla o el botón de la tarjeta en el celular. No hace
  falta entrar a editar.
- Roles: admin, subadmin y taller_stock.

=== TALLER (/taller) ===
- Registro de trabajos de taller: cliente, cantidad de personas, cantidad,
  duración en horas y descripción de materiales usados.
- Admite varios archivos adjuntos y costos tercerizados con descripción e importe.
- Roles: admin y subadmin.

=== FABRICACIÓN (/fabricacion) ===
- Maneja obras de fabricación: se abre con «Nombre de la fabricación / obra»,
  «Cliente» y «Descripción (opcional)».
- Dentro de cada obra se cargan insumos (descuenta stock), artículos externos
  tercerizados y un estimado de costos.
- Al quitar un insumo, el stock vuelve al depósito.
- Se puede editar la obra o eliminarla.
- Roles: admin y subadmin.

=== PARTES DIARIOS (/partes-diarios) ===
- Registro diario por frente: fecha, personal con horas, tareas, novedades y fotos.
- Pasos: «Nuevo parte diario» → elegir «Frente de trabajo» y «Fecha» → cargar
  «Horas por persona del sector» → completar «Tareas realizadas» y «Novedades»
  → opcionalmente «Fotos / archivos» → guardar.
- En frentes de Bunge también se carga «N° de parte diario de Bunge».
- Dictado por audio: botón del micrófono dentro del formulario. Se habla con la
  información del día y la IA transcribe y propone personal, horas y tareas.
  Después hay que revisar y confirmar. Si el micrófono no aparece, hay que darle
  permiso al navegador en el candado de la barra de direcciones.
- Se puede imprimir cada parte con el ícono de impresora.
- Supervisión ve los partes de sus frentes en solo lectura. Los accesos de
  supervisión se configuran desde la misma pantalla con el correo del supervisor.
- Roles: admin, subadmin y encargado cargan; supervisión consulta.

=== HORAS (/horas-quincenales) ===
- Rendición de horas del personal por frente, con pestañas «Quincenales» y «Mensuales».
- Carga: «Nueva quincena» o «Nuevo mes». En quincenal se eligen «Desde» y «Hasta»
  (son dos semanas libres, no 1-15 / 16-30). En mensual se elige el «Mes».
- «Entrega al jefe» es la fecha en que se entrega la planilla.
- Lectura con IA: «Subir / sacar foto» con la planilla en foto o PDF. La IA lee
  nombres, columnas por frente, días trabajados y horas, y carga la tabla.
  También toma el período del título. Siempre hay que revisar antes de guardar.
- Formato de horas: H:MM. Ejemplo: 11:50 son 11 horas y 50 minutos. Si se escribe
  48 se interpreta como 48:00.
- Columnas: una por frente u obra, cada una de tipo «Horas» o «Días». Las de días
  (por ejemplo «Días Trabajados») se suman aparte y no entran en el total de horas.
  Se pueden agregar, renombrar y quitar columnas.
- «Agregar persona» suma una fila; «Cargar personal» trae el personal de los frentes.
- Los totales los calcula el sistema: no se copia el total de la foto.
- «Adjuntar Excel» guarda el archivo original junto a la planilla (hasta 15 MB).
- En el historial, cada planilla tiene «Imprimir», «Excel» (descarga la tabla con
  la fila TOTAL), «Editar» y «Borrar», más el enlace a la planilla original.
- La foto para lectura con IA no puede superar 4 MB.
- Roles: admin, subadmin y encargado cargan; supervisión ve todo en solo lectura.

=== GRÚA (/grua) ===
- «Trabajos con Grúa»: cliente, ubicación, descripción, tipo/capacidad de grúa,
  operador, horas de uso y foto del trabajo.
- «Exportar a Excel» baja todos los trabajos.
- Roles: admin, subadmin y grua.

=== PRECIOS (/precios) ===
- «Precios de obras»: sirve para costear y presupuestar.
- En «Catálogo de precios» se carga por insumo el peso por unidad (kg) y el precio
  por kg; el costo por unidad se calcula solo. Hay que tocar «Guardar».
- Después se usa ese catálogo para armar el precio de cada obra con sus materiales,
  horas y tercerizados.
- Roles: admin y subadmin.

=== REMITOS (/remitos) ===
- Crea remitos con «Cliente», «Destino», «Transporte», «Chofer», «Observaciones»
  y los ítems con descripción, cantidad y unidad.
- Cada remito se puede editar, imprimir y eliminar.
- Roles: admin, subadmin y compras.

=== ÓRDENES DE COMPRA (/ordenes-compra) ===
- «Nueva orden»: «Ferretería», «Retira (quién va con la orden)», «Observaciones»
  y los artículos con descripción, cantidad y unidad.
- Se pueden buscar por ferretería, artículo o número, y filtrar por mes.
- Estados: la orden queda pendiente y con «Marcar retirada» pasa a retirada.
- Cada orden se puede editar, imprimir y eliminar.
- «Exportar a Excel» baja la selección filtrada.
- Roles: admin, subadmin y compras.

=== FACTURAS Y PAGOS (/pagos) ===
- Resumen arriba: Facturado, Pagado, Saldo pendiente y Vencidas.
- «Nueva factura»: «Proveedor», «N° de factura», «Fecha de factura», «Vencimiento»,
  «Importe», «Moneda», «Categoría» y «Observaciones». Se puede adjuntar el
  comprobante de la factura.
- Lectura con IA: se puede subir la foto o PDF de la factura y la IA propone los
  datos. Siempre hay que revisarlos antes de guardar.
- Para pagar: «Imputar pago» en la factura → «Fecha de pago», «Importe a imputar»,
  «Medio de pago», «Referencia» y «Comprobante de pago (PDF o imagen)», que es
  obligatorio. Los pagos parciales van descontando el saldo.
- «Ver detalle y pagos» muestra la factura con todos sus pagos.
- «Exportar a Excel» genera un archivo con dos hojas: Facturas y Pagos.
- Roles: admin, subadmin y compras.

=== NESTING (/nesting) ===
- Optimización de cortes: distribuye piezas en chapas para desperdiciar menos.
- Se cargan las piezas con medidas y cantidades, y parámetros como «Ancho de chapa
  (mm)», «Largo máximo (mm, opcional)», «Espaciado entre piezas (mm)» y «Rotación».
- Muestra la distribución resultante y el aprovechamiento de material.
- Roles: admin, subadmin y taller_stock.

=== INGLETE (/inglete) ===
- Calcula y dibuja el corte de inglete para unir dos caños.
- Datos: «Diámetro tubo principal (contra el que apoya)», «Diámetro del tubo a
  cortar», «Espesor de pared (referencia)» y el ángulo.
- «Imprimir plantilla 1:1» imprime la plantilla para marcar el caño.
- «Exportar tabla (.csv)» baja la tabla de puntos.
- Roles: admin, subadmin, taller_stock, operario y encargado.

=== ORGANIGRAMA (/organigrama) ===
- Administra frentes de trabajo y su personal.
- Se crean frentes con «Nombre del frente» y se agrega personal con nombre y apellido.
- El encargado con cuenta vinculada queda marcado; si no tiene cuenta, no puede
  cargar partes diarios.
- Los frentes y personas se pueden quitar.
- Roles: admin y subadmin.

=== USUARIOS (/admin/usuarios) ===
- Solo admin. La persona se registra sola en /registro y después el admin le asigna
  el rol desde esta pantalla.
- También se vincula al encargado con su frente y se dan accesos de supervisión.
- Los frentes nuevos se crean en /organigrama.
- Roles disponibles: admin, subadmin, compras, taller_stock, encargado, operario,
  grua y supervision.

=== RRHH ===
- Solo admin.
- Empleados (/rrhh/empleados): legajo, apellido y nombre, CUIL, domicilio, localidad,
  categoría, tipo de contrato, sueldo básico, fechas de ingreso y antigüedad, banco
  y lugar de pago.
- Conceptos (/rrhh/conceptos): código, nombre, orden y porcentaje cuando aplica.
  Define los conceptos que después se usan en la liquidación.
- Liquidación (/rrhh/liquidacion): elegir «Empleado», «Tipo de liquidación»
  (1° Quincena, 2° Quincena o SAC), «Mes», «Año», «Fecha de pago» y
  «Fecha de depósito». Calcula el recibo con los conceptos cargados.
- Al generar la liquidación, el panel «Horas cargadas en la quincena» trae solo
  las horas del módulo Horas para ese empleado y esa quincena, con el total y el
  detalle por frente. Con «Aplicar al recibo» escribe la cantidad en el concepto
  que tenga «hora» en el nombre; si además se carga un valor hora, calcula el
  monto. Todo queda editable antes de confirmar.

=== FUNCIONES DE IA ===
- Hay IA en Partes diarios (dictado por audio), Horas (foto de planilla) y
  Facturas (foto o PDF). En todos los casos la IA propone y el usuario confirma.
- Si la IA no está configurada o falla, todo se puede cargar a mano igual.
- Colito solo explica cómo usar el ERP: no guarda, no borra ni modifica datos.

=== PROBLEMAS FRECUENTES ===
- No puedo entrar a un módulo: probablemente el rol no tiene permiso. Lo revisa un
  admin en /admin/usuarios.
- La IA no lee una foto: probar con mejor luz, foto derecha y menos de 4 MB.
  Si sigue fallando, cargar a mano.
- El micrófono no graba: dar permiso de micrófono al sitio en el navegador y
  recargar la página.
- No aparece un frente o una persona: crearlos en /organigrama.
- Cambios que no se ven: recargar la página; si es después de una actualización,
  usar Ctrl+F5.
`;

export const SUGERENCIAS = {
  admin: [
    "¿Cómo cargo las horas mensuales?",
    "¿Cómo registro una factura y le imputo un pago?",
    "¿Cómo doy de alta un usuario nuevo?",
    "¿Cómo exporto las órdenes de compra a Excel?",
  ],
  subadmin: [
    "¿Cómo cargo las horas mensuales?",
    "¿Cómo registro una factura y le imputo un pago?",
    "¿Cómo genero una orden de compra?",
    "¿Cómo hago el control de stock?",
  ],
  encargado: [
    "¿Cómo cargo un parte diario?",
    "¿Cómo dicto un parte diario por audio?",
    "¿Cómo subo la planilla de horas?",
    "¿Cómo agrego herramientas a una caja de acopio?",
  ],
  supervision: [
    "¿Dónde veo los partes diarios?",
    "¿Cómo imprimo una planilla de horas?",
    "¿Puedo editar lo que cargó un encargado?",
  ],
  taller_stock: [
    "¿Cómo registro un ingreso de material?",
    "¿Cómo hago el control de stock?",
    "¿Cómo registro un trabajo de corte láser?",
    "¿Cómo uso el nesting?",
  ],
  operario: [
    "¿Cómo registro un ingreso o egreso?",
    "¿Cómo imprimo la plantilla de inglete?",
  ],
  grua: ["¿Cómo cargo un trabajo de grúa?", "¿Cómo exporto los trabajos a Excel?"],
  compras: [
    "¿Cómo genero una orden de compra?",
    "¿Cómo registro una factura y le imputo un pago?",
    "¿Cómo veo los pagos pendientes?",
    "¿Cómo creo un remito?",
  ],
  default: ["¿Cómo cargo un parte diario?", "¿Cómo subo la planilla de horas?"],
};
