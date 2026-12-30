export type ChangelogEntry = {
  version: string;
  date: string;
  title: string;
  items: string[];
};

/** Historial de novedades de la app. La primera entrada es la versión actual. */
export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "0.32.0",
    date: "2026-12-29",
    title: "Sistema más rápido y modo rápido para LISANDRO",
    items: [
      "Modo rápido por sucursal: tema Original sin fondo animado, sin efectos ni desenfoques y sin la versión LITE. Queda prendido para LISANDRO y se cambia en Usuarios → Sucursales",
      "Las respuestas del servidor viajan comprimidas: las listas grandes (productos, clientes) pesan hasta 10 veces menos",
      "Presupuestos muestra la lista apenas llegan los presupuestos; productos, clientes y colecciones terminan de cargar atrás, y al volver a la pantalla no se espera de nuevo",
      "Productos y Clientes muestran de a tandas con «Mostrar más», para no trabar la pantalla con miles de filas",
    ],
  },
  {
    version: "0.31.0",
    date: "2026-12-29",
    title: "CRM rediseñado y el bot en un solo lugar",
    items: [
      "CRM con diseño nuevo: paneles como tarjetas, botones redondeados, letra más legible, iconos en la barra lateral y modo claro y oscuro",
      "Todo lo del bot quedó en CRM → Bot, ordenado en grupos: Probar, Cómo habla, Qué sabe (con Entrenamiento), Cuándo responde, Ventas, Mensajes guardados (seguimientos, plantillas y respuestas rápidas) y Avanzado",
      "Configuración → Chatbot ahora lleva al CRM. Ningún ajuste cambió y las direcciones viejas (Entrenamiento, Seguimientos, Plantillas, Respuestas) siguen funcionando",
      "Si dejás cambios del bot sin guardar y pasás por otra pantalla del bot, no se pierden",
    ],
  },
  {
    version: "0.30.0",
    date: "2026-12-28",
    title: "Formal a Consumidor Final, WiFi automático y pregunta de PC armada",
    items: [
      "Tema Año Nuevo por defecto para todos los usuarios (reemplaza a Navidad): rojos, blancos y dorados metalizados con fuegos artificiales, copas que brindan al hacer clic y mensaje de bienvenida \"Gracias por ser parte de nuestra historia\" al ingresar",
      "En el presupuesto formal, si no tenés los datos del cliente, un botón usa la empresa «Consumidor Final» ya cargada",
      "La nota de placa WiFi ahora arranca apagada salvo en una PC armada, y se apaga sola si algún ítem trae WiFi (WIFI, WF, WFE…) para no ofrecerla dos veces",
      "LITE: al crear con «PC armada» tildada pregunta «¿El presupuesto creado se considera PC armada?». Si respondés No, se crea sin la leyenda automática de PRESUPUESTO THEGAMERSHOP y sin nota de WiFi",
    ],
  },
  {
    version: "0.29.5",
    date: "2026-12-14",
    title: "Duplicar en LITE abre la copia y se puede restaurar",
    items: [
      "Al tocar «Duplicar» se crea un presupuesto nuevo y se abre enseguida para editarlo",
      "Al editar un presupuesto aparece «Restaurar al original»: vuelve los productos y precios a como se creó (se aplica al guardar)",
    ],
  },
  {
    version: "0.29.4",
    date: "2026-12-14",
    title: "Arreglo: duplicar presupuestos en LITE",
    items: [
      "«Duplicar» en el listado y en las colecciones volvía a andar: fallaba en los presupuestos sin productos entregados por el cliente",
    ],
  },
  {
    version: "0.29.3",
    date: "2026-12-14",
    title: "PC en AcuStock: más datos de AcuStock",
    items: [
      "La foto de cada pieza y si está publicada en la web (o solo para armado) salen de AcuStock en el momento, no de la copia del catálogo",
      "En «Revisar y mandar» se ve qué va a pasar en la web antes de mandar: se publica, no se publica porque faltan piezas con stock, o se guarda sin publicar",
      "«Abrir en AcuStock» usa el link que da AcuStock",
      "Los errores de AcuStock vienen en castellano y nombran la pieza exacta que falla; si AcuStock pide esperar, «Reintentar» cuenta el tiempo que indica",
      "Si en AcuStock bloquearon la PC para cambios desde Smart Quotes, se avisa «Esta PC está bloqueada en AcuStock para cambios desde Smart Quotes», con el link para abrirla allá, y no se puede mandar (la vista previa sigue andando)",
    ],
  },
  {
    version: "0.29.2",
    date: "2026-12-09",
    title: "Arreglo: duplicar ítems en LITE",
    items: [
      "Al duplicar un ítem de un componente, el renglón nuevo ya no se pisa ni se corta con el componente siguiente: el componente crece con sus renglones",
    ],
  },
  {
    version: "0.29.0",
    date: "2026-12-07",
    title: "PC armada a AcuStock, paso a paso",
    items: [
      "Mandar una PC a AcuStock ahora es un paso guiado en tres partes: Piezas, Datos de la PC y Revisar y mandar. Se abre desde Publicación Web («Crear en AcuStock» o «Actualizar en AcuStock») y también desde el presupuesto, con el botón «PC en AcuStock»",
      "Piezas: cada ítem del presupuesto muestra el producto de AcuStock elegido con su foto, stock y venta web. Se cambia con «Cambiar» (sugeridos o buscador), se saca con «No va» y se puede marcar «Vender sin stock» para que esa pieza no frene la publicación. Si una pieza no está publicada en la web, avisa que se va a publicar solo para armado",
      "Datos de la PC: nombre editable con «Sugerir nombre» (lo arma AcuStock con las fichas), precio del presupuesto, otro precio fijo o suma de piezas + armado (en pesos o en %), categoría de la web, publicarla ya o guardarla sin publicar, descripción automática o escrita a mano y la foto del presupuesto",
      "Revisar y mandar: antes de guardar, AcuStock calcula el precio final, el armado, el costo, la ganancia, cuántas PCs se pueden armar con el stock de hoy y los avisos de stock, compatibilidad y margen, explicados en castellano. Si la PC ya existe en AcuStock, avisa que se van a pisar los cambios hechos allá",
      "Después de mandar queda claro en qué terminó: creada, actualizada, publicada en la web o «No se publicó: faltan piezas con stock», con los botones «Publicar igual», «Ver en la web» y «Abrir en AcuStock»",
      "Si AcuStock rechaza algo, se ve qué pieza o qué dato falla y se va directo a corregirlo. Si se corta la conexión se reintenta solo, y si AcuStock pide esperar aparece «Reintentar» con la cuenta regresiva",
    ],
  },
  {
    version: "0.28.2",
    date: "2026-12-05",
    title: "AcuStock en el buscador de presupuestos",
    items: [
      "El buscador tiene la fuente «AcuStock» propia (celeste), al lado de Mis productos, Web y los distribuidores: se prende, se apaga o se deja sola con doble clic. Antes los productos de AcuStock salían escondidos dentro de Mis productos",
      "Una pieza de AcuStock entra con el costo real de AcuStock y la venta web como precio",
      "En CREAR PRESUPUESTO WEB el buscador trae AcuStock y la Web",
      "También en LITE (los dos buscadores) y en «Cambiar producto»",
    ],
  },
  {
    version: "0.28.1",
    date: "2026-12-05",
    title: "AcuStock: leer el catálogo ahora",
    items: [
      "Configuración → AcuStock: botón «Leer el catálogo ahora», que trae el catálogo completo en el momento sin esperar la lectura automática",
      "Mientras se lee aparece «Leyendo el catálogo de AcuStock…» y la pantalla se actualiza sola hasta que termina; si falla, el error queda a la vista",
    ],
  },
  {
    version: "0.28.0",
    date: "2026-12-05",
    title: "AcuStock: catálogo con costo y PCs armadas desde los presupuestos",
    items: [
      "Configuración → AcuStock: se cargan la dirección de la API de AcuStock y sus dos claves, la de lectura y la de escritura (quedan cifradas)",
      "El catálogo AcuStock trae todos los productos, publicados en la web o no, con el costo real (con IVA) y la venta web. Se actualiza solo y liviano: completo de madrugada y los cambios cada 3 horas en horario de local. El catálogo tiene un filtro por publicados",
      "Al armar un presupuesto, una pieza del catálogo AcuStock o de la tienda web entra con el costo de AcuStock y la venta web. Si AcuStock no tiene el costo, queda vacío y hay que cargarlo",
      "Publicación Web → botón AcuStock en cada PC: Smart Quotes sugiere qué producto de AcuStock es cada ítem (se puede cambiar o marcar que no va), muestra la vista previa de AcuStock (precio, margen, compatibilidad y stock) y crea o actualiza la PC allá con el precio del presupuesto, sin duplicarla",
      "Desde el mismo botón se publica y se despublica la PC en la tienda, y se ve su estado y el link. Con la clave de escritura cargada, las PCs se publican solo por AcuStock: por WordPress queda únicamente Despublicar",
      "El armado y la garantía del presupuesto no van como piezas: AcuStock pone su propio armado",
    ],
  },
  {
    version: "0.27.1",
    date: "2026-11-30",
    title: "Vuelve el Catálogo AcuStock como estaba",
    items: [
      "Se saca la lectura del costo desde AcuStock: el Catálogo AcuStock y las piezas de la tienda web vuelven a cargarse como antes de la 0.27.0",
      "Los costos y ventas de cada presupuesto los seguís poniendo vos; AcuStock los toma de acá al importar el presupuesto",
    ],
  },
  {
    version: "0.27.0",
    date: "2026-11-30",
    title: "Catálogo AcuStock con el costo real",
    items: [
      "Una pieza del Catálogo AcuStock entra con el costo real de AcuStock (con IVA) y la venta de la web como precio sugerido. Antes tomaba la venta de la web como costo y le sumaba 25 %",
      "Una pieza de la tienda web entra con el costo de AcuStock de ese mismo SKU. Si AcuStock no lo tiene, el costo queda vacío y hay que cargarlo antes de guardar (antes quedaba costo = venta, o $0 en LITE)",
      "El buscador y la pantalla del catálogo muestran «Costo AcuStock» y «Venta web» por separado",
      "Configuración → AcuStock → Catálogo con costos: se pega la dirección y la clave que genera AcuStock (queda cifrada). El catálogo se actualiza solo y liviano: completo una vez por día de madrugada y los cambios cada 3 horas en horario de local",
      "Los presupuestos ya guardados no cambian",
    ],
  },
  {
    version: "0.26.3",
    date: "2026-11-30",
    title: "LITE más cómodo, PC armada por defecto y tema Navidad",
    items: [
      "Tema nuevo Navidad (Configuración → Temas): nieve, Papá Noel con renos, luces en la barra, cursor navideño y cuenta regresiva al 25/12",
      "\"PC armada\" arranca tildada en los presupuestos nuevos, en LITE y en la versión común",
      "La columna de costo es más angosta y entra más del nombre del producto",
      "Costo en azul y venta en verde en cada renglón, con \"$\" delante, y el total en negrita",
      "Navidad queda como tema de todos los usuarios; cada uno puede cambiarlo en Configuración → Temas",
      "LITE: se saca el logo de la barra",
      "LITE: \"Cambiar\" busca en el mismo renglón, como en la versión común, sin abrir otra ventana",
      "Versión común: los componentes cargados se ven con más color y negrita",
      "Los controles de arriba ocupan menos alto y cada componente va en un solo renglón: se ve de procesador a gabinete sin scroll",
      "Editar y Cambiar pasan a ser botones de ícono al lado del nombre",
      "En LITE, Presupuesto Web va en violeta y la nota de WiFi en verde y amarillo",
      "La nota de WiFi y Presupuesto Web quedan chicos, en la misma fila que PC armada; se oculta \"Imagen de referencia\" en LITE",
    ],
  },
  {
    version: "0.26.2",
    date: "2026-11-30",
    title: "Nota de placa WiFi tildada por defecto y nuevo rótulo de efectivo",
    items: [
      "La nota de placa WiFi PCIe arranca tildada para todos los usuarios, en la versión común, LITE y Presupuesto Web. Se puede destildar en cada presupuesto",
      "Los presupuestos ya guardados conservan lo que tenían al editarlos",
      "El rótulo de efectivo pasa a \"Super descuento TGS solo efectivo / transferencia:\"",
      "Los presupuestos ya generados toman el rótulo nuevo al volver a abrir el PDF",
    ],
  },
  {
    version: "0.26.1",
    date: "2026-11-26",
    title: "Financiación: BBVA sobre el efectivo, lista +23 % y sin Mercado Pago 3 sin interés",
    items: [
      "BBVA: 1 pago es efectivo / transferencia + 8 %; 3 y 6 cuotas son ese total dividido 3 y 6",
      "Cualquier banco: 1 pago es efectivo / transferencia + 23 % (el precio de lista); 3 y 6 cuotas son la lista dividida 3 y 6",
      "Se saca el \"3 cuotas sin interés\" de Mercado Pago",
      "El rótulo \"20% de descuento\" pasa a \"Super descuento TGS solo en efectivo o transferencia\"",
      "La misma cuenta en LITE, PDF, calculadora, tienda web y bot",
      "El bot explica las formas de pago con estas reglas",
    ],
  },
  {
    version: "0.26.0",
    date: "2026-11-26",
    title: "Nota de placa WiFi en el presupuesto común y margen por defecto 25 %",
    items: [
      "Check naranja \"Agregar Nota de Placa Wifi\" arriba del editor (versión común y LITE): el PDF sale igual que siempre, con el bloque naranja que ofrece la placa WiFi PCIe sin sumarla al total. El formal también lo muestra",
      "El precio es el del Presupuesto Web: $18.200 en la PC básica y $47.400 con placa de video o refrigeración líquida",
      "Si alguna línea ya trae WiFi (WIFI, WI-FI, WF, WLAN, inalámbrico, AX...) la nota no sale, para no ofrecerla dos veces",
      "El margen de ganancia por defecto de los productos nuevos pasa de 20 % a 25 %",
    ],
  },
  {
    version: "0.25.3",
    date: "2026-11-26",
    title: "API de colecciones para AcuStock",
    items: [
      "AcuStock puede leer todas las colecciones con sus presupuestos: todas las versiones, ítems, costos, markup y ganancia",
      "En Configuración → AcuStock se genera la clave para AcuStock (se ve una sola vez), se revoca y se ve cuándo la usó por última vez. No incluye datos de clientes",
    ],
  },
  {
    version: "0.25.2",
    date: "2026-11-25",
    title: "Catálogo AcuStock sin sincronizar con el feed viejo",
    items: [
      "El worker ya no descarga el feed de AcuStock cada 15 minutos: no se hace ninguna llamada al feed anterior",
      "Se quitó el botón Recargar catálogo. La pantalla del catálogo sigue mostrando los productos que ya estaban guardados",
    ],
  },
  {
    version: "0.25.1",
    date: "2026-11-16",
    title: "Presupuesto Web separado del común",
    items: [
      "En la versión común y en LITE el switch solo habilita el botón CREAR PRESUPUESTO WEB. Crear, Guardar, Formal y Detallado siguen armando el presupuesto común, sin armado, licencia ni garantía",
      "El presupuesto web se crea y se descarga aparte: no reemplaza lo que estás armando, ni se lleva la imagen de referencia ni las colecciones",
      "Un ítem escrito a mano en esta sesión conserva su precio. El resto se busca en la tienda, también al reabrir un presupuesto guardado",
      "El switch usa los colores del tema. El recuadro de avisos aparece solo si hay un aviso o el presupuesto venció",
    ],
  },
  {
    version: "0.25.0",
    date: "2026-11-16",
    title: "Presupuesto Web: modo propio, checklist y vencimiento a 2 días",
    items: [
      "En la versión común y en LITE hay un switch violeta CREAR PRESUPUESTO WEB: el buscador trae solo productos publicados en la web, a su precio de venta, y el botón de crear pasa a ser CREAR PRESUPUESTO WEB",
      "Al crearlo se abre una checklist (Windows 11 Pro, TGS Garantía Extendida y Placa WiFi PCIe) que recuerda lo que tildaste para los próximos presupuestos. El armado siempre va",
      "El costo sale solo de INVID, ELIT y NEW BYTES. Al crear, el aviso muestra la comparación entre el presupuesto común y el web",
      "PDF web: ARMADO, CONFIGURACIÓN Y PRUEBAS DE RENDIMIENTO en rojo primero; debajo del último ítem +Licencia Original Windows 11 Pro (azul) y +TGS Garantía Extendida (gris), sin importe; y un bloque naranja con la placa WiFi debajo del precio efectivo / transferencia",
      "WiFi: $ 18.200 en la PC básica y $ 47.400 en las demás. Ya no se escribe en las observaciones",
      "El presupuesto web vence a los 2 días de crearlo. Si se edita y se guarda, el vencimiento pasa a ser esa edición más 2 días. Pasado el plazo se revisan los productos en la tienda: si cambió un precio se actualiza (en borrador), y si algo quedó sin stock o dejó de publicarse aparece un ícono de aviso en los listados y la explicación en el detalle. Hay un botón para revisar ahora",
      "El margen por defecto de los presupuestos pasa de 30 % a 20 %. El presupuesto común no suma armado, garantía ni licencia: eso es solo del web, y solo si se tilda",
    ],
  },
  {
    version: "0.24.1",
    date: "2026-11-16",
    title: "LITE: Duplicar y Presupuesto Web desde el panel",
    items: [
      "En el panel de presupuestos de LITE, cada uno tiene Duplicar y Web. Web arma un presupuesto nuevo con el precio de la tienda y el costo de NODO, sin modificar el original",
      "Crear Presupuesto Web también está en la barra de filtros de ese panel y usa lo que está cargado en el creador",
    ],
  },
  {
    version: "0.24.0",
    date: "2026-11-12",
    title: "Presupuesto Web en LITE y en la versión común",
    items: [
      "Botón Crear Presupuesto Web en LITE y en Presupuestos: toma el precio de la tienda, el costo de NODO, y puede sumar armado, garantía extendida TGS, Windows y una placa WiFi opcional en las observaciones",
      "Solo ese presupuesto muestra el precio de cada componente en el PDF. Una PC armada común sigue con la línea del total y los componentes sin importe",
    ],
  },
  {
    version: "0.23.1",
    date: "2026-11-04",
    title: "Colecciones: nueva distribución y diseño según el tema",
    items: [
      "Colecciones de LITE reubicada para usarla más cómoda: lista de colecciones más angosta a la izquierda, y en el detalle el título con el botón Descargar colección arriba, una barra propia con el buscador y el candado, y una sola línea por presupuesto (número, nombre y cliente, total y acciones)",
      "Cada tema le da su propio aspecto: acento, esquinas y tipografía de los títulos (Anton en TGS, Pirata One en Halloween, Orbitron con esquinas en ángulo en Gamer, Bebas y amarillo en Gotham), sin cajas y con líneas finas en SuperMinimalist, tarjetas suaves en Simplicity",
    ],
  },
  {
    version: "0.23.0",
    date: "2026-11-04",
    title: "Ajustes rápidos al crear un PDF detallado o formal",
    items: [
      "Al tocar PDF detallado o Presupuesto formal en LITE se abre un modal con ajustes rápidos para ese presupuesto: mostrar o no el precio total, mostrar las cuotas elegidas debajo del precio de cada producto (y entonces se oculta el total), ocultar la información de cuotas y bancos, ocultar efectivo / transferencia y cheque, desglosar o no el IVA y mostrar o no la observación",
      "Lo último que elegiste para cada tipo queda recordado en ese navegador; los ajustes solo afectan al PDF que se está creando",
    ],
  },
  {
    version: "0.22.1",
    date: "2026-10-28",
    title: "Reintento del web en Railway",
    items: [
      "El 0.22.0 quedó en master pero el servicio web de Railway no terminó de desplegar; se vuelve a disparar el build con más memoria y más tiempo de arranque",
    ],
  },
  {
    version: "0.22.0",
    date: "2026-10-26",
    title: "Editar y cambiar productos del presupuesto, y colecciones protegidas",
    items: [
      "Cada producto del presupuesto tiene un botón Editar (modifica el producto en la base de datos: nombre, costo, margen e IVA) y un botón Cambiar (abre un buscador \"Cambiar X por…\" y lo reemplaza sin cancelar el presupuesto). En la versión común, el ajuste rápido solo para esa venta pasó a llamarse Ajustar",
      "Las colecciones nacen protegidas 🔒: si editás un presupuesto que está en una, se crea otro igual con tus cambios y el original no se toca. El candado junto al nombre de la colección la protege o desprotege y avisa cómo quedó",
      "Colecciones de LITE rediseñadas: letra más grande, tarjetas con más aire, acciones principales a la vista y el resto en un menú Más",
    ],
  },
  {
    version: "0.21.36",
    date: "2026-10-23",
    title: "PDF: dólares en lugar de Mercado Pago y precios más claros",
    items: [
      "En el PDF, el bloque de Mercado Pago (3 cuotas sin interés) se reemplazó por DOLAR USD: se puede abonar en dólares a la cotización del día, en efectivo o por transferencia",
      "El precio efectivo / transferencia se ve un poco más grande",
      "Las 3 y 6 cuotas sin interés con cualquier banco tienen el mismo tamaño que el resto de las cuotas",
    ],
  },
  {
    version: "0.21.35",
    date: "2026-10-23",
    title: "El teléfono debajo del domicilio ahora sí sale al bajar el PDF",
    items: [
      "Si el local no tiene teléfono cargado, se usa el de Empresa (como dice Usuarios)",
      "Al descargar de nuevo se regenera el PDF con el diseño nuevo; el anterior quedaba cacheado y parecía que el cambio no había salido",
    ],
  },
  {
    version: "0.21.34",
    date: "2026-10-22",
    title: "El teléfono de la empresa va debajo del domicilio en el presupuesto",
    items: [
      "En Datos fiscales (plantilla moderna y clásica) aparece Teléfono debajo de Domicilio, con el número de Empresa o del local",
    ],
  },
  {
    version: "0.21.33",
    date: "2026-10-22",
    title: "RepeBot más pulido, con tope por hora y botones legibles en Halloween",
    items: [
      "El chat de IA ahora usa la foto de REPE como imagen del bot, tiene bordes más redondos y animaciones nuevas de apertura, cierre y de \"pensando / escribiendo\"",
      "Límite de 10 consultas por hora en cada chat (se controla en el servidor y se muestra cuántas quedan)",
      "En Halloween (claro y oscuro) los botones principales como Crear presupuesto o Crear y descargar PDF son naranja sólido con texto legible y ahora reaccionan al pasar el mouse",
    ],
  },
  {
    version: "0.21.32",
    date: "2026-10-22",
    title: "Reintento de deploy en Railway después del corte",
    items: [
      "Se vuelve a disparar el deploy (el 0.21.30 quedó en master pero Railway tenía los builds pausados)",
      "El health de / y /health se registra después de arrancar Nest, para que Railway no siga viendo 404",
    ],
  },
  {
    version: "0.21.31",
    date: "2026-10-21",
    title: "Botón Crear y descargar PDF legible en modo oscuro, con hover",
    items: [
      "El botón principal de abajo en LITE ya no se ve negro sobre negro en modo oscuro: tiene el color del tema con texto legible",
      "Ahora reacciona al pasar el mouse (se levanta, se ilumina y cambia de tono) y se hunde un poco al apretarlo",
    ],
  },
  {
    version: "0.21.30",
    date: "2026-10-21",
    title: "Railway deja de marcar la API como caída",
    items: [
      "La API responde 200 en / y /health (además de /api/health), que es lo que Railway usa para saber si el servicio está vivo",
      "Al arrancar ya no aparecen errores falsos de Prisma cuando una migración vieja no estaba fallida",
      "El worker abre el puerto de Railway y responde ok en / y /health",
    ],
  },
  {
    version: "0.21.29",
    date: "2026-10-21",
    title: "RepeBot: chat con IA más redondo y animado",
    items: [
      "El asistente ahora se llama RepeBot",
      "Bordes todavía más redondeados en el panel, las burbujas y los botones",
      "Animaciones de apertura y cierre del panel, de entrada de cada sección, de envío (el mensaje sale volando del botón), de respuesta y de error",
    ],
  },
  {
    version: "0.21.28",
    date: "2026-10-21",
    title: "PDF: «sin interés» bajo «cuotas» en 3 y 6 cuotas",
    items: [
      "En la primera fila de cuotas sin interés (cualquier banco) cada tile de 3 y 6 cuotas ahora dice «sin interés» debajo de la palabra «cuotas»",
    ],
  },
  {
    version: "0.21.27",
    date: "2026-10-21",
    title: "PDF Halloween con telarañas de esquina y calabazas de fondo",
    items: [
      "Telarañas (imagen propia) como parte de tres esquinas del presupuesto, en violeta",
      "Un par de calabazas de fondo, muy transparentes, que no molestan la lectura",
    ],
  },
  {
    version: "0.21.26",
    date: "2026-10-21",
    title: "LITE con la tipografía del tema Halloween",
    items: [
      "El título, las pestañas, los títulos de paneles y el total de LITE ahora usan la misma tipografía gótica (Creepster y Pirata One) que el modo común; el texto corrido sigue legible",
    ],
  },
  {
    version: "0.21.25",
    date: "2026-10-21",
    title: "Chat con IA más lindo y con personalidad",
    items: [
      "El asistente ahora es Tito: saluda según la hora y tiene avatar propio en cada respuesta",
      "Panel mucho más redondeado y translúcido, con borde de aurora animado, encabezado con brillo y burbujas con cola suave",
      "Las respuestas se escriben de a poco, con indicador de \"Pensando…\", sugerencias con íconos y entrada tipo píldora",
    ],
  },
  {
    version: "0.21.24",
    date: "2026-10-21",
    title: "Chat con IA flotante en el presupuesto",
    items: [
      "Globo flotante en LITE: al tocarlo se abre un chat con la IA que conoce SOLO el presupuesto que estás armando (ítems, cantidades y precios; sin costos ni clientes)",
      "Sirve para preguntar rendimiento en juegos, compatibilidades, fuente, cuellos de botella o pedirle una explicación para el cliente",
      "Siempre usa GPT-4o mini (la API key sigue siendo la de Ajustes → IA)",
    ],
  },
  {
    version: "0.21.23",
    date: "2026-10-21",
    title: "Halloween: mano esqueleto, barra morada y modo oscuro por defecto",
    items: [
      "Cursor de mano esqueleto en todo el sistema con el tema Halloween",
      "El goteo ahora cuelga debajo de la barra superior, que pasa a un morado oscuro; el modo claro es más Halloween (atardecer durazno y violeta)",
      "Tipografía gótica (Pirata One) en títulos, pestañas y menú; el texto corrido sigue igual de legible",
      "El modo oscuro es el predeterminado para todos los usuarios",
      "PDF Halloween: sin murciélagos ni calabazas; telaraña en una esquina, calavera enorme casi invisible de fondo y naranja oscuro con violeta",
    ],
  },
  {
    version: "0.21.22",
    date: "2026-10-20",
    title: "La web en Vercel vuelve a conectar con la API",
    items: [
      "Si entrabas por Vercel, el login y el resto de la app fallaban: el proxy de /api apuntaba a una dirección interna de Railway que Vercel no puede resolver",
      "Ahora, en Vercel, se usa la URL pública de la API. En Railway no cambia nada",
    ],
  },
  {
    version: "0.21.21",
    date: "2026-10-20",
    title: "Presupuestos: IVA, financiación y total como en LITE",
    items: [
      "El IVA de cada ítem se puede cambiar sin entrar a Editar (borde punteado = sugerido). Al agregar de catálogo, web, NODO o combo, se sugiere la alícuota de la memoria",
      "Aparece la financiación en vivo (mismas cuotas que LITE y el PDF), se puede editar el total de la venta sin haber guardado, y si un ítem queda por debajo del costo se marca en rojo",
      "Columna de subtotal, botón para duplicar una línea y el ajuste de total usa la misma cuenta proporcional que LITE",
    ],
  },
  {
    version: "0.21.19",
    date: "2026-10-20",
    title: "Halloween por defecto y botones seleccionados legibles",
    items: [
      "El tema Halloween queda como predeterminado para todos los usuarios; cada uno puede cambiarlo en Configuración → Temas. Requiere migración de base de datos (deja a todos los usuarios con Halloween)",
      "En el tema Halloween, el botón Todos del filtro de presupuestos y los chips y pestañas seleccionados ya no quedan negros: se ven naranjas con texto blanco",
    ],
  },
  {
    version: "0.21.17",
    date: "2026-10-20",
    title: "Presupuesto: sin interés a la izquierda y cuotas más claras",
    items: [
      "En el presupuesto, SIN INTERÉS va a la izquierda del rectángulo y las 3 y 6 cuotas a la derecha, con el número grande, el monto y la etiqueta cuotas, separadas por una línea fina",
    ],
  },
  {
    version: "0.21.16",
    date: "2026-10-20",
    title: "Halloween: murciélagos, cursor y fondo violeta",
    items: [
      "El tema Halloween suma murciélagos que cruzan la pantalla aleteando, calabazas, calaveras y fantasmas flotando, telarañas en las esquinas y una luna",
      "Cursor nuevo: calabaza normal y calavera sobre botones y links",
      "El goteo naranja del borde superior es fijo y constante en todas las pantallas (también en LITE) y sin animación",
      "Fondo con degradado violeta en modo oscuro con un resplandor naranja; todo se apaga con el interruptor de efectos o con movimiento reducido",
    ],
  },
  {
    version: "0.21.15",
    date: "2026-10-20",
    title: "Presupuesto: sin interés centrado y más aire",
    items: [
      "El bloque de 3 y 6 cuotas sin interés queda centrado en su rectángulo, con título arriba y las cuotas debajo",
      "Más separación entre los textos de los bloques de cuotas (BBVA, GoCuotas y Mercado Pago)",
    ],
  },
  {
    version: "0.21.14",
    date: "2026-10-20",
    title: "Presupuesto: BBVA sobre el efectivo y bloques más claros",
    items: [
      "BBVA pasa a llamarse Cuotas exclusivas para clientes BBVA, solo 3 y 6 cuotas, con el 8 % calculado sobre el precio de efectivo/transferencia (antes se sumaba al de lista); las fechas del BBVA van dentro del bloque",
      "Las 3 y 6 cuotas sin interés con cualquier banco se muestran en grande y en violeta; el resto de los medios de pago, más chicos",
      "La nota Importante y los textos como Productos OEM tienen un formato más prolijo",
    ],
  },
  {
    version: "0.21.13",
    date: "2026-10-20",
    title: "Presupuesto más minimalista",
    items: [
      "Las cuotas pasan de tarjetas grandes a líneas compactas (n.º de cuotas y monto) con un acento de color fino; GoCuotas y Mercado Pago siguen en la misma fila",
      "Menos bordes, recuadros y fondos en el resto del presupuesto: efectivo/transferencia como una línea, tarjetas de datos sobrias y espacios más ajustados",
    ],
  },
  {
    version: "0.21.12",
    date: "2026-10-20",
    title: "Los presupuestos en borrador toman el diseño nuevo",
    items: [
      "Al volver a generar un presupuesto en borrador se usa el diseño actual del PDF; antes se reutilizaba el PDF viejo si los datos no habían cambiado",
      "Los presupuestos ya emitidos siguen igual (son inmutables): para ver el diseño nuevo hay que generar uno nuevo o volver a generar el borrador",
    ],
  },
  {
    version: "0.21.11",
    date: "2026-10-20",
    title: "El presupuesto siempre entra en una hoja",
    items: [
      "El presupuesto siempre se achica para entrar en una sola hoja: si se pasa a una 2ª o 3ª hoja, se reduce hasta el 70 % para que entre",
    ],
  },
  {
    version: "0.21.10",
    date: "2026-10-20",
    title: "Presupuesto compacto en una hoja",
    items: [
      "Los bloques de cuotas se achicaron para que el presupuesto entre en una sola hoja, y GoCuotas y Mercado Pago van en bloques distintos pero en la misma fila",
      "BBVA y GoCuotas ya no muestran el porcentaje de interés; BBVA aclara abajo: 3 o 6 cuotas sin interés - Super precio BBVA",
    ],
  },
  {
    version: "0.21.9",
    date: "2026-10-20",
    title: "Presupuesto: bloques por medio de pago",
    items: [
      "3 y 6 cuotas sin interés con cualquier banco aparecen siempre las dos; BBVA muestra 1 pago, 3 y 6 cuotas sin repetir planes",
      "Nuevos bloques de GoCuotas (rosado) y EXCLUSIVO TARJETA MERCADOPAGO (celeste, 3 cuotas sin interés), con el mismo estilo de tarjetas",
      "Se quitó la tabla de otras opciones de financiación, porque todo se muestra arriba",
    ],
  },
  {
    version: "0.21.8",
    date: "2026-10-20",
    title: "Tema Halloween inspirado en la web",
    items: [
      "El tema Halloween toma el estilo de thegamershop.com.ar: naranja #ff6a00 y violeta, fondo casi negro, títulos en Creepster con sombra dura, goteo naranja bajo la barra y tarjetas con sombra desplazada",
      "Las tarjetas de producto se mueven un poquito al pasar el mouse, como en la web (se apaga con movimiento reducido)",
    ],
  },
  {
    version: "0.21.7",
    date: "2026-10-20",
    title: "Presupuesto rediseñado y cuotas sin interés destacadas",
    items: [
      "El presupuesto estándar (plantilla Moderno) se reestructuró: tarjetas con borde de color, línea de título con acento, filas alternadas y el precio de efectivo/transferencia en un recuadro verde",
      "3 y 6 cuotas sin interés con cualquier banco aparecen en un bloque verde destacado con tarjetas grandes; el descuento exclusivo BBVA va en su propio bloque azul y el resto de las opciones en una tabla aparte",
    ],
  },
  {
    version: "0.21.6",
    date: "2026-10-20",
    title: "Tema Halloween para todo el sistema y temas del presupuesto desde Configuración",
    items: [
      "Nuevo tema Halloween para toda la app (Configuración → Temas): negro violáceo con naranja calabaza, modo claro en crema y una franja de murciélagos y calabazas al pie",
      "En Configuración → PDF se elige el tema del presupuesto (Original, Halloween o Navidad) con un toque, sin entrar al Editor de PDF",
    ],
  },
  {
    version: "0.21.5",
    date: "2026-10-20",
    title: "VER TODOS: link a NODO y recientes de vuelta",
    items: [
      "En VER TODOS se quitó el SKU de cada producto y los de NODO tienen un link Ver en NODO que abre la ficha del producto en nodohub.app",
      "LITE vuelve a mostrar los productos usados recientemente arriba de la lista de ítems",
    ],
  },
  {
    version: "0.21.4",
    date: "2026-10-20",
    title: "Temas de Halloween y Navidad para el presupuesto",
    items: [
      "Dos estilos nuevos en el editor del PDF: Halloween (murciélagos y calabaza, acento naranja) y Navidad (copos y arbolito, rojo con verde)",
      "Cada uno agrega una franja decorativa arriba y abajo y usa la misma estructura del estilo TGS rojo; funcionan en Simple, Detallado y Formal",
    ],
  },
  {
    version: "0.21.3",
    date: "2026-10-20",
    title: "Cuotas sin interés con cualquier banco y descuento BBVA",
    items: [
      "En el presupuesto, 3 y 6 cuotas son sin interés con cualquier banco; las cuotas que decían sin interés BBVA ahora dicen Descuento exclusivo para clientes BBVA",
      "La fila Efectivo / Transferencia aclara que es un 20% de descuento",
      "Los valores por defecto de Otros bancos (3 y 6 cuotas) quedan en 0% de interés",
    ],
  },
  {
    version: "0.21.2",
    date: "2026-10-19",
    title: "Presupuestos: el editor ya no se estira por toda la página",
    items: [
      "El cajón del presupuesto medía lo que midiera el contenido y estiraba la página entera: huecos enormes, campos separados y Guardar / Formal / Detallado al final del scroll",
      "Ahora el overlay queda recortado a la pantalla, el formulario y la tabla no se inflan, se scrollea adentro del cajón y los botones quedan fijos abajo",
      "Estado, PDF, historial y similares quedan plegados: no hace falta bajar una página vacía para armar o guardar",
    ],
  },
  {
    version: "0.21.1",
    date: "2026-10-16",
    title: "Presupuestos completos: más rápidos y sin tapar botones",
    items: [
      "Al filtrar o recargar la lista ya no se vuelven a pedir todos los catálogos, y abrir un presupuesto muestra el editor al toque (similares y habituales cargan atrás)",
      "Los botones de Guardar / Formal / Detallado / Cerrar quedaron fijos abajo: el globo de la imagen de referencia y el scroll ya no los tapan",
      "VER TODOS no pinta las tarjetas de rojo al pasar el mouse, la tabla de ítems entra en el cajón, y en el celular no se duplica el total ni la cinta tapa el local",
    ],
  },
  {
    version: "0.21.0",
    date: "2026-10-15",
    title: "VER TODOS en el buscador de productos",
    items: [
      "Arriba de los resultados del buscador hay un botón VER TODOS que abre un modal grande con todos los productos (propios, web y distribuidores) en tarjetas con imagen, o en lista",
      "El modal tiene filtros por proveedor, solo con stock, rango de precio y búsqueda, y orden por precio, nombre o stock",
      "Los productos se marcan con tilde y aura verde; Confirmar los carga todos juntos al presupuesto. Funciona en LITE y en la versión común",
    ],
  },
  {
    version: "0.20.10",
    date: "2026-10-14",
    title: "LITE y versión común ven lo mismo",
    items: [
      "En LITE, cada colección muestra todos sus presupuestos, igual que en la versión común, y solo se acota por el local de la colección",
      "Los presupuestos viejos sin local quedaron asignados a LISANDRO para que no desaparezcan al filtrar por local",
    ],
  },
  {
    version: "0.20.9",
    date: "2026-10-14",
    title: "Dirección correcta en el PDF",
    items: [
      "El PDF del presupuesto muestra la dirección del local de quien imprime; si no tiene local usa el del presupuesto, y ya no cae siempre en Carhue",
    ],
  },
  {
    version: "0.20.8",
    date: "2026-10-14",
    title: "Colecciones agrupadas por local",
    items: [
      "Al crear un presupuesto, las colecciones se muestran en filas por local (Naon: / Lisandro:)",
      "La colección PUBLICIDAD OCTUBRE TGS NAON pasó al local Naon",
    ],
  },
  {
    version: "0.20.7",
    date: "2026-10-14",
    title: "Colecciones por local",
    items: [
      "Cada colección pertenece al local donde se creó y se guarda solo ahí; las existentes pasaron a LISANDRO",
      "En Colecciones, en el listado de presupuestos y en el selector de colecciones al crear un presupuesto se puede cambiar de local para ver los de otro",
    ],
  },
  {
    version: "0.20.6",
    date: "2026-10-13",
    title: "LITE: vista previa de ítems ajustada",
    items: [
      "La tabla de ítems del presupuesto se adapta al ancho del panel: ya no se corta el Total ni quedan escondidos los botones de duplicar y quitar, y los títulos de columna coinciden con los valores",
      "Las filas quedan compactas (antes se estiraban para llenar el alto del panel) y los importes no se parten en dos renglones",
      "Sin PC armada, los ítems buscados se muestran con la misma estructura que PC armada (grupo con su título y filas alineadas); los cuatro interruptores van en una sola fila para dejar más lugar a la lista",
    ],
  },
  {
    version: "0.20.5",
    date: "2026-10-13",
    title: "Nuevo favicon",
    items: [
      "La pestaña del navegador muestra un ícono propio (favicon) en toda la web, en el modo normal y en LITE",
    ],
  },
  {
    version: "0.20.4",
    date: "2026-10-13",
    title: "LITE: pantalla fija con scroll por panel",
    items: [
      "En LITE la pantalla queda fija en escritorio: ya no se desplaza toda la página. La financiación, la lista de ítems del presupuesto y la lista de presupuestos de la derecha tienen cada una su propio scroll, y la barra del total queda siempre a la vista",
      "En la lista de la derecha los filtros quedan fijos y solo scrollean los presupuestos (tarjetas de tamaño normal, de a 100 por página). Se sacó la fila de productos recientes del armado para ganar espacio",
    ],
  },
  {
    version: "0.20.3",
    date: "2026-10-13",
    title: "LITE más limpio, con Limpiar y Nuevo presupuesto",
    items: [
      "Interfaz de LITE más liviana: textos más chicos, bastantes menos negritas, títulos en tipografía común y sin brillos, sombras ni animaciones de salto; todo se conserva y sigue en el mismo lugar",
      "Interruptores, financiación y barra del total más compactos; los subtítulos de los interruptores se achican en lugar de ocupar dos renglones",
      "Botón Limpiar: vacía los ítems, productos del cliente, imagen y colecciones del presupuesto en curso y deja elegido el cliente. Se puede deshacer durante unos segundos",
      "Botón Nuevo presupuesto: arranca en blanco (también sin cliente) y, si estabas editando uno guardado, sale de la edición. También se puede deshacer",
      "El tema Original conserva el aspecto anterior",
    ],
  },
  {
    version: "0.20.2",
    date: "2026-10-13",
    title: "LITE: ocultar la financiación",
    items: [
      "En LITE, el ojito de la columna de Financiación la tapa y deja todo el ancho para el presupuesto; al lado del título aparece otro ojito para volver a mostrarla",
      "La preferencia se guarda en la cuenta de cada usuario (no en el navegador), así que te acompaña en cualquier PC",
      "Requiere migración de base de datos (columna User.litePrefsJson)",
    ],
  },
  {
    version: "0.20.0",
    date: "2026-10-09",
    title: "Nuevo diseño y temas visuales por usuario",
    items: [
      "Nuevo apartado Configuración → Temas: cada usuario elige el suyo y se guarda en su cuenta (no afecta a nadie más). Cambia solo el aspecto —colores, tipografías, animaciones, barras y detalles—, nunca el funcionamiento ni la estructura, y vale para el modo normal y para LITE, en claro y oscuro",
      "Ocho temas: Original (la interfaz de antes), TGS (el predeterminado), SuperMinimalist, DarkBlueRed, DarkYellow, BeGamer, Gotham y Simplicity",
      "La primera vez que un usuario entra aparece un aviso (una sola vez) que presenta los temas y deja elegir uno al instante",
      "Tema TGS: negro profundo y rojo, títulos en Anton y texto en Lexend, botones con degradé y brillo, tarjetas que se elevan, entradas animadas y todos los modales con animación de cierre",
      "Fondo animado con partículas unidas por líneas de neón, anillos que giran, destellos que recorren la cuadrícula y ondas al hacer clic; interruptor Efectos (y Modo oscuro) en la barra lateral y en la barra de LITE para apagarlo",
      "Barra de LITE flotante estilo cristal líquido: se puede arrastrar y soltar donde quieras (doble toque en el asa para volver a su lugar), se comprime al hacer scroll y se esconde al bajar",
      "BeGamer: fondo con un reel de PCs gamer dibujado en vivo, rayos, componentes flotando en neón, humo y láseres; y una capa de glitch por encima de toda la interfaz al cambiar de pestaña, aplicar un filtro o abrirse una ventana. Si se copia un video propio a public/fx/gamer-showcase.mp4 se usa de fondo",
      "Gotham: ciudad nocturna con lluvia, relámpagos, niebla, skyline con ventanas encendidas y un reflector que cruza las nubes; barra de LITE fija y de punta a punta",
      "SuperMinimalist y Simplicity con más margen en financiación, vista previa y tarjetas de presupuestos, y textos con contraste corregido",
      "El presupuesto común suma Productos del cliente (se resta del total y se guarda con el presupuesto) y Copiar para WhatsApp, que copia un resumen en texto y lo confirma con un aviso",
      "Antes de generar la imagen de referencia se muestra un aviso sobre el costo de cada generación, con la opción de no volver a mostrarlo",
      "LITE muestra la versión en la barra: al tocarla se abre el historial de novedades, y al actualizar aparece un aviso con lo nuevo; el modo normal muestra la versión junto al nombre de la suite",
      "PDF detallado y Presupuesto formal en LITE pasan a texto de color; el menú del modo normal vuelve a abrirse en el teléfono y LITE muestra primero el presupuesto",
      "Requiere migración de base de datos (columna User.uiSkin)",
    ],
  },
  {
    version: "0.19.12",
    date: "2026-10-09",
    title: "LITE ya no falla con borradores viejos",
    items: [
      "Arreglo: abrir LITE en una PC con un presupuesto sin guardar de una versión anterior (sin el IVA por ítem) rompía la pantalla con un Application error. Ahora el borrador se restaura completando el IVA que falta",
      "Si una pantalla falla al cargar, ahora muestra el error real y botones para reintentar, en vez del mensaje genérico Application error",
    ],
  },
  {
    version: "0.19.11",
    date: "2026-10-09",
    title: "Guardar y descargar el presupuesto es más rápido",
    items: [
      "Al guardar, el PDF se arma y se descarga primero: ya no espera a recargar todo el listado, el catálogo y el historial",
      "Si ese PDF ya estaba generado y no cambió nada, se reutiliza en vez de volver a imprimirlo",
      "El armado del PDF no espera recursos de red ni reimprime cuatro veces para entrar en una hoja",
    ],
  },
  {
    version: "0.19.10",
    date: "2026-10-08",
    title: "Imagen de referencia fiel a la configuración",
    items: [
      "Antes de generar se pregunta el fondo: PC Gamer (setup gamer oscuro con monitores, periféricos y RGB) o PC de oficina (fondo limpio y minimalista). Se marca uno como sugerido según lo que lleva el presupuesto, pero siempre elige el usuario",
      "El prompt ahora fija requisitos obligatorios: el modelo exacto del gabinete, si lleva o no placa de video (sin placa, el slot PCIe queda vacío), si la RAM tiene RGB o no, y la refrigeración: líquida o cooler de aire si el presupuesto los incluye, y si no, el cooler de stock de AMD o Intel según el procesador",
      "La imagen de referencia ahora recibe fotos de los componentes y un fondo de ambiente: la API manda a OpenAI las fotos del gabinete, la placa de video, la refrigeración, la RAM y la motherboard (las que tengan foto) más una imagen de fondo gamer u oficina, y un prompt con el formato de 12 secciones donde los componentes recibidos son la fuente de verdad, con prioridades explícitas y reglas de no invención",
      "El fondo de cada estilo se genera una sola vez y queda guardado para reutilizarlo; los productos del catálogo propio usan su foto principal",
      "Nuevo método de la imagen de referencia: si hay foto del gabinete (la del producto o la que se encuentra en Google), ese gabinete real se recorta y se conserva; la IA solo arma el interior con los componentes del presupuesto (con o sin placa de video, RAM con o sin RGB, refrigeración que corresponda) y el sistema apoya el resultado sobre el fondo gamer u oficina con una sombra. Así la IA ya no puede cambiar el gabinete ni el ambiente. Sin foto del gabinete se genera la escena completa como antes",
      "Verificación automática de la imagen de referencia: después de generar, un modelo de visión (gpt-4o-mini) mira el resultado y lo compara con el presupuesto (placa de video sí o no, refrigeración, RAM con o sin RGB). Si no coincide, regenera con la corrección explícita (hasta 3 intentos) y la ventana muestra el resultado de la verificación; el prompt además le pide eliminar de la foto del gabinete lo que el pedido no lleva",
      "Toda imagen de referencia lleva una marca de agua discreta en la esquina inferior derecha: IMAGEN DE REFERENCIA BASADA EN EL PRESUPUESTO CREADA POR IA DE THEGAMERSHOP. Queda pegada a la imagen, así también sale en el PDF",
      "Si OpenAI rechaza el pedido, el error ahora muestra su mensaje original (límite por minuto o cuota agotada)",
      "La imagen de referencia busca en Google (Serper) el producto exacto: si el gabinete, la placa de video, el cooler o la mother no traen foto, baja la mejor foto de ese modelo y la manda como referencia, y lee las medidas reales del gabinete y el largo de la placa para que la IA respete la escala. Si Serper no está configurado, se arma igual con lo que haya",
      "Las animaciones y el hover de la imagen de referencia (menú de fondo Gamer / Oficina, ventana, globo y botón) ahora se ven aunque el sistema tenga activado reducir movimiento: la app apagaba todas las animaciones en ese caso",
      "En la lista de Lite el botón Ver pasa a PDF y cambia a turquesa para no confundirse con Eliminar ni con el rojo de Normal",
      "Las tarjetas de fondo (Gamer y Oficina) tienen hover animado en violeta (elevación, brillo que barre la tarjeta y dibujo animado); se corrigió el rojo que aparecía al pasar el mouse",
      "Un gabinete con ventiladores en el nombre (por ejemplo '… + 3 COOLERS A-RGB') ya se reconoce como gabinete",
    ],
  },
  {
    version: "0.19.9",
    date: "2026-10-08",
    title: "Versión completa al día con Lite",
    items: [
      "Imagen de referencia de la PC también en la versión completa: botón en el editor, generación en segundo plano con globo de estado y animaciones, advertencia de imagen ilustrativa y, si se incluye, aparece en el PDF",
      "IVA por ítem: columna IVA en la tabla de ítems (NODO trae la alícuota; el resto se sugiere según la categoría y se puede cambiar) y se guarda en cada presupuesto",
      "Lista de presupuestos: filtro por tipo (Normal rojo, Detallado amarillo, Formal azul), columna Tipo con un chip por cada PDF generado, franja de color por fila y cinta diagonal en las tarjetas del celular",
      "El botón de PDF detallado pasa a amarillo y las colecciones del presupuesto a una línea liviana sin cajas",
    ],
  },
  {
    version: "0.19.8",
    date: "2026-10-08",
    title: "Todos los tipos de PDF de un presupuesto",
    items: [
      "Si un presupuesto tiene más de un PDF generado (normal, detallado y/o formal), la lista muestra una fila Generado como con un chip de color por cada tipo; el último generado va resaltado y cada chip abre ese PDF",
    ],
  },
  {
    version: "0.19.7",
    date: "2026-10-08",
    title: "Imagen de referencia de la PC en el presupuesto",
    items: [
      "Nuevo botón Imagen de referencia en el creador: genera con IA una imagen ilustrativa de cómo quedaría la PC con todo lo presupuestado (parte de la foto del gabinete si la tiene), la muestra en una vista previa y el usuario elige si la incluye, la regenera o la descarta",
      "Si se incluye, queda guardada en el presupuesto y aparece en el PDF (normal, detallado y formal) con una nota de que es ilustrativa. Es opcional",
      "La imagen se genera en segundo plano: se puede cerrar la ventana y seguir trabajando. Un globo flotante avisa que se está generando (con tiempo y pasos), cuando está lista (con Incluir, Ver y Descartar al toque) o si falló, y la pestaña del navegador muestra ⏳ / ✅",
      "Ventana con pasos (Generar, Revisar, Incluir), animaciones de espera y revelado de la imagen; avisa si cambiaste productos después de generarla",
      "Advertencia visible: es una imagen ilustrativa generada con IA, puede no coincidir al 100 % con los componentes y conviene revisarla antes de incluirla",
      "Necesita la clave de OpenAI (Configuración → IA); cada imagen cuesta aprox. US$ 0,04 a 0,25",
    ],
  },
  {
    version: "0.19.6",
    date: "2026-10-08",
    title: "Cinta de tipo en cada presupuesto",
    items: [
      "Cada presupuesto de la lista lleva una cinta diagonal en la esquina superior derecha con su tipo y la línea de color a la izquierda: Normal rojo, Detallado amarillo, Formal azul (el tipo es el del último PDF que se generó)",
      "Se quitó la etiqueta Borrador de la lista",
      "Colecciones del presupuesto con diseño nuevo y más liviano: una sola línea de texto, con + para sumarlas y un tilde rojo en las elegidas (sin cajas ni bordes)",
      "El botón PDF detallado del creador ahora es amarillo; Normal pasa a rojo en el filtro y en el botón Ver",
    ],
  },
  {
    version: "0.19.3",
    date: "2026-10-08",
    title: "Columnas con IVA en el detallado y cheque a 30 días en el Formal",
    items: [
      "El PDF detallado pasa a las columnas Producto | Cantidad | Precio unitario | IVA | Importe (precio con IVA × cantidad); el precio unitario se muestra sin IVA",
      "El Presupuesto Formal usa las mismas columnas, con el rectángulo de Precio de lista y Efectivo / Transferencia a todo el ancho",
      "El Presupuesto Formal suma debajo el precio de Cheque a 30 días (efectivo/transferencia + 8 %). Aparece solo ahí, no en el simple ni en el detallado",
      "Configuración → Financiación: el recargo del cheque a 30 días y el IVA son editables",
      "Lista de presupuestos: nuevo filtro por tipo (Normal verde, Detallado amarillo, Formal azul) junto a Local, estados como botones y filtros activos como etiquetas que se quitan con un toque; cada presupuesto muestra qué PDFs tiene generados",
      "El IVA ahora es por producto: los ítems de NODO traen la alícuota que informa el distribuidor y el sistema arma una memoria de IVA por categoría (mother, procesador, placa de video…) que ya viene cargada con el mapeo de las 11.108 ofertas de NODO (134 categorías). Entiende sinónimos y abreviaturas (MB, MOBO, PLACA MADRE, CPU, MICRO, PROCES.…). Al elegir un producto o crear uno propio te sugiere el IVA que corresponde (borde punteado = sugerido, siempre se puede cambiar), y lo que elegís a mano también enseña a la memoria. Configuración puede volver a mapear NODO con POST /nodo/iva-sync",
      "El PDF detallado y el Formal muestran Producto | Cant. | Precio sin IVA | IVA | Precio con IVA | Importe total, cada ítem con su propio IVA",
      "Las colecciones del presupuesto pasan a un bloque con líneas arriba y abajo y etiquetas cuadradas con casilla, para no confundirlas con los distribuidores",
    ],
  },
  {
    version: "0.19.2",
    date: "2026-10-07",
    title: "Presupuesto Formal para empresas",
    items: [
      "Nuevo botón azul \"Presupuesto Formal\" junto a PDF detallado (LITE y sistema completo): PDF de estilo empresarial a nombre de una empresa, con cantidad, precio unitario e importe, y debajo el precio de lista y el efectivo / transferencia. Sin armado, demora, línea de PC armada, cuotas ni textos de la tienda",
      "Si no hay una empresa elegida como cliente, se abre un modal para crearla (razón social, CUIT, condición frente al IVA, domicilio, teléfono, email y contacto); si ya hay una empresa elegida se genera directo",
      "Al crear un cliente se elige si es Consumidor final o Empresa; la empresa suma sus datos fiscales. El CUIT se valida (dígito verificador)",
      "El desplegable de clientes agrupa Empresas y Consumidores finales y se lee bien en tema claro y oscuro",
    ],
  },
  {
    version: "0.19.1",
    date: "2026-10-07",
    title: "Distribuidores conectados entre Configuración y Presupuestos",
    items: [
      "Prender o apagar un distribuidor en los globos del presupuesto y en Configuración → Distribuidores es lo mismo: lo que cambiás en un lado se ve en el otro",
      "Las dos distribuidoras de demostración (Demo Norte y Demo Sur) quedan apagadas por defecto para todos los usuarios; cada uno puede prenderlas si quiere",
      "Los globos de distribuidores se leen bien al pasar el mouse y los colores claros llevan texto oscuro",
    ],
  },
  {
    version: "0.19.0",
    date: "2026-10-07",
    title: "Cada usuario elige sus distribuidores",
    items: [
      "Configuración → Distribuidores ahora es personal: cada usuario (no solo los administradores) elige en cuáles busca. Lo que apaga deja de aparecer solo para esa persona",
    ],
  },
  {
    version: "0.18.9",
    date: "2026-10-07",
    title: "Distribuidores: avisos claros cuando algo falla",
    items: [
      "Si los distribuidores no se pueden cargar, el buscador lo avisa con el motivo en vez de esconder la fila de fuentes",
      "Las claves de NODO se aceptan también con los nombres API_KEY_NODO y API_SECRET_NODO",
      "Configuración → Distribuidores muestra un mensaje claro cuando la cuenta no es de administrador",
    ],
  },
  {
    version: "0.18.8",
    date: "2026-10-07",
    title: "Buscar en distribuidores y en la tienda web",
    items: [
      "Al armar un presupuesto (LITE y sistema completo) hay un selector \"Buscar en\" con Mis productos, Productos web (thegamershop.com.ar) y cada distribuidor de NODO. Se prenden y apagan a gusto y se recuerda la elección",
      "Los distribuidores muestran nombre, stock y costo + IVA en pesos (el dólar se convierte con la cotización de la key de NODO). Cada uno tiene su color",
      "Los productos de la web entran con su precio de venta y el costo en cero para completarlo; los de distribuidores entran con el costo + IVA y margen del 30 %",
      "Todo lo que viene de distribuidores o de la web se agrega al presupuesto en mayúsculas, y en el PDF todos los productos salen siempre en mayúsculas",
      "Funciona también al elegir el producto de cada componente en PC armada",
      "Configuración → Distribuidores: tarjetas con el logo de cada uno y un switch para elegir cuáles aparecen al buscar. Lo que se apaga desaparece para todos los usuarios, en LITE y en el sistema completo",
      "En esa pantalla hay un botón \"Sincronizar ahora\" y se ve cuándo fue la última sincronización de cada distribuidor",
      "Los logos de los distribuidores y de la web se ven en los resultados de la búsqueda",
      "Cada ítem agregado desde un distribuidor o la web lleva una etiqueta con su origen mientras se arma el presupuesto. Es solo para identificarlo: no se guarda ni va al PDF",
    ],
  },
  {
    version: "0.18.7",
    date: "2026-10-07",
    title: "El bot y el CRM pasan a GPT-5.2",
    items: [
      "El modelo de fábrica deja de ser GPT-4o mini (se quedaba corto en la charla de venta) y pasa a GPT-5.2",
      "Si tenías el mini, se actualiza solo. Si ya habías elegido otro modelo, no se toca",
      "Se elige en Configuración → IA, con tarjetas: GPT-5.2 (recomendado), GPT-4o o el mini. El bot puede heredar ese modelo o usar uno propio en Chatbot → Avanzado",
    ],
  },
  {
    version: "0.18.6",
    date: "2026-10-07",
    title: "LITE: más acciones en Colecciones y botones de colores",
    items: [
      "Colecciones (LITE): botón para descargar toda la colección en un .zip con los PDF",
      "Cada presupuesto de la colección se puede renombrar en el lugar, editar (se abre en Presupuestos), duplicar, sacar de la colección (sin borrarlo) o eliminar del sistema",
      "Duplicar crea un presupuesto nuevo fuera de la colección y deja en el nombre \"(copia de colección …)\" para saber de dónde viene",
      "Todos los botones de Colecciones tienen su color: editar azul, renombrar celeste, PDF verde, detallado ámbar, duplicar violeta, sacar naranja, eliminar rojo, descargar índigo",
    ],
  },
  {
    version: "0.18.5",
    date: "2026-10-05",
    title: "El bot no ofrece cosas fuera del presupuesto y se corrige antes de mandar",
    items: [
      "Si el cliente tiene un presupuesto (el que dijo o el del anuncio por el que escribió), el bot solo ve las PCs publicadas que le entran. Si no hay ninguna, pide el presupuesto a medida en vez de ofrecer algo más caro",
      "Cada respuesta se revisa antes de salir: si usa una frase prohibida o menciona un precio por encima del presupuesto (sin que el cliente haya pedido algo mejor), se vuelve a redactar corrigiendo eso",
    ],
  },
  {
    version: "0.18.4",
    date: "2026-10-05",
    title: "Fede habla menos formal",
    items: [
      "El bot imita ejemplos reales de cómo hablamos (\"Jaja ojala pudiera! Pero te armo algo que te quede comodo de precio\"). Se editan en Configuración → Chatbot → Reglas de venta → Ejemplos de cómo habla",
      "Muletillas formales prohibidas: entiendo que, sin embargo, te gustaria que, puedo ayudarte a, no dudes en, con gusto, por supuesto",
      "Las respuestas del chat se redactan con más naturalidad (antes la IA tenía el mismo ajuste rígido que usa para extraer datos)",
    ],
  },
  {
    version: "0.18.3",
    date: "2026-10-05",
    title: "Los avisos de presupuestos llegan a los números entrenadores",
    items: [
      "Cada solicitud nueva que pide el bot avisa por WhatsApp a los mismos números que entrenan al bot. Se cambia en Configuración → Chatbot → Presupuestos y avisos",
    ],
  },
  {
    version: "0.18.2",
    date: "2026-10-05",
    title: "El bot ahora es Fede: reglas nuevas armadas con las charlas reales",
    items: [
      "Personalidad nueva: Fede, del local de Liniers. Amigable, tutea siempre, explica simple y es honesto con lo que conviene",
      "Reglas de venta nuevas: primero muestra lo del anuncio y después pregunta, una pregunta por mensaje, dos opciones con precio, siempre cierra con una pregunta concreta, periféricos recién después de elegir la PC, responde las objeciones de precio e invita al local",
      "Lo que sabe, actualizado: local y horario de Liniers, envíos (pide código postal y localidad), seña y plazos, formas de pago y BBVA, garantía, Windows, que no instalamos programas, usados, sponsoreos y cupón de la silla. Las respuestas anteriores quedan apagadas, no borradas",
      "Palabras prohibidas (querido, papa, posta…), editables en Reglas de venta. Si se le escapa una como apodo, se saca sola antes de enviar",
      "Pasa a una persona para los datos de pago de la seña, la licencia de Windows, cotizar un envío, usados y reclamos. Ignora las respuestas automáticas de otros negocios",
    ],
  },
  {
    version: "0.18.1",
    date: "2026-10-05",
    title: "El presupuesto del cliente se guarda bien",
    items: [
      "Cuando el cliente decía su presupuesto (\"1.5M\", \"un millon y medio\"), a veces quedaba guardado cien veces más chico ($15.000). Ahora la IA lo informa en pesos y el sistema lo convierte",
      "Se corrigieron las fichas y solicitudes que ya habían quedado mal",
    ],
  },
  {
    version: "0.18.0",
    date: "2026-10-05",
    title: "LITE: financiación a la vista, productos del cliente y nueva cara",
    items: [
      "El creador LITE muestra a la izquierda cómo queda financiado lo que se carga: un bloque por plan con el logo del banco, la cuota, el recargo o «Sin interés» y el total. Se calcula como el PDF (precio de lista + interés del plan). Tiene un campo para probar un monto a mano y un engranaje que lleva a Configuración → Financiación",
      "Productos entregados por el cliente: se cargan en un modal con su valor y una casilla para mostrar o no a cuánto se toman. Se restan del total y de las cuotas, se guardan en la versión del presupuesto y el PDF los muestra bajo Efectivo / Transferencia junto al «Precio final con entrega de productos del cliente»",
      "Barra fija del total con costo y ganancia, y un botón para modificar a mano el total de la venta (los precios se ajustan en proporción). Con PC armada el buscador de productos queda deshabilitado",
      "Más rápido: productos recientes, duplicar y deshacer ítems, borrador que se recupera al recargar, atajos (/ para buscar, Enter vuelve al buscador, Ctrl+Enter crea el PDF) y aviso si se vende por debajo del costo",
      "Editor de PDF: se pueden reescribir los rótulos de plantilla (título, encabezados de la tabla, rótulos de totales y de observación)",
      "El PDF se ajusta solo a una hoja cuando se pasa a la segunda por poco",
      "Rediseño minimalista de LITE (claro y oscuro), logo LITE y etiqueta con el local de la sesión en la barra. Requiere la migración que agrega QuoteVersion.tradeIns",
    ],
  },
  {
    version: "0.17.9",
    date: "2026-10-04",
    title: "El bot no da vueltas: si piden el presupuesto, lo pide al equipo",
    items: [
      "Si el cliente dice que se lo manden o que le sumen algo, se crea la solicitud en ese turno. Las frases se editan en Presupuestos y avisos; no volver a preguntar lo mismo está en Reglas de venta y el guion por etapa",
      "Ya no recomienda de memoria un monitor o una PC que no esté en el catálogo, un anuncio o Qué sabe. Las reglas de anuncio dejaron de estar fijas en el código: se ven y se editan en el mismo lugar",
    ],
  },
  {
    version: "0.17.8",
    date: "2026-10-04",
    title: "El bot manda los mensajes y cada anuncio tiene su ficha",
    items: [
      "En Solo sugerir el cliente ya no ve que el bot escribe: esa respuesta no sale hasta que la aprueben. Para que WhatsApp reciba los mensajes, el modo tiene que ser Automático",
      "En Configuración → Chatbot → Anuncios se carga el precio, la información y el presupuesto de cada aviso. El bot lo usa cuando el chat viene de ese anuncio, y en Probar se puede simular",
    ],
  },
  {
    version: "0.17.7",
    date: "2026-10-04",
    title: "La API vuelve a compilar",
    items: [
      "El deploy de Probar el bot no armaba la imagen: el tipo de la respuesta pedía un campo que WhatsApp no manda. Ya compila",
    ],
  },
  {
    version: "0.17.6",
    date: "2026-10-04",
    title: "Probar el bot es una charla de cliente, y se puede editar cómo presenta productos y presupuestos",
    items: [
      "Probar guarda la memoria y la etapa de esa charla, respeta horario y derivación, y no manda nada por WhatsApp. Si el bot está apagado o el local cerrado, se puede pedir ver la respuesta igual",
      "El texto de la foto de un producto y la instrucción del PDF del presupuesto se editan en Configuración → Chatbot. Las reglas de venta ya eran editables; lo estricto de cada respuesta de Qué sabe es el porcentaje de coincidencia",
    ],
  },
  {
    version: "0.17.5",
    date: "2026-10-04",
    title: "Se puede volver a cambiar el horario del bot",
    items: [
      "Al guardar Configuración → Chatbot (horario u otra cosa) salía \"Unrecognized key(s) in object: 'followups'\": el seguimiento de presupuestos se había colado en ese formulario. Ya se guarda el horario; los seguimientos siguen en el CRM",
    ],
  },
  {
    version: "0.17.4",
    date: "2026-10-04",
    title: "La API vuelve a arrancar",
    items: [
      "La migración del sueldo duplicado seguía fallando (Postgres no acepta ese índice) y no se podía entrar. Ya arranca; los sueldos de más de este mes se cancelan igual",
    ],
  },
  {
    version: "0.17.3",
    date: "2026-10-04",
    title: "La API vuelve a arrancar",
    items: [
      "El arreglo del sueldo duplicado dejó una migración que Postgres rechazaba (un índice con zona horaria) y la API no levantaba. Ya arranca; el neto de este mes sigue sin duplicarse",
    ],
  },
  {
    version: "0.17.2",
    date: "2026-10-04",
    title: "Empleados: el sueldo de este mes ya no se duplica",
    items: [
      "Al abrir Empleados el listado y el resumen pedían el sueldo del mes al mismo tiempo y se cargaba dos veces: el neto a pagar salía al doble en todos. Queda un solo sueldo por empleado por mes; los duplicados de este mes se cancelan",
    ],
  },
  {
    version: "0.17.1",
    date: "2026-10-02",
    title: "Al entrar se abre el sistema completo, no LITE",
    items: [
      "Entrar a la app abre el dashboard de siempre. LITE queda si lo elegís con el interruptor de la barra; ya no arranca solo porque la última vez lo usaste",
    ],
  },
  {
    version: "0.17.0",
    date: "2026-10-02",
    title: "El bot agarra al cliente en caliente: pide el presupuesto al equipo y lo manda solo",
    items: [
      "Si lo que busca el cliente no está en el catálogo ni en las PCs publicadas, el bot no sigue preguntando: con el uso y el presupuesto le promete opciones a medida y crea la solicitud en Solicitudes",
      "Promete según la cola del equipo: con 0 o 1 pendientes \"ya te lo mando\", con 2 a 4 \"ahora te lo armo\", con 5 o más \"en un ratito\". Si ya tiene una solicitud en curso, no le vuelve a pedir los datos",
      "Aviso al equipo en la campana del CRM y por WhatsApp desde el número del bot a los vendedores que configures (Configuración → Chatbot → Presupuestos y avisos)",
      "Apenas el vendedor guarda el presupuesto de la solicitud, el bot se lo manda al cliente con el PDF y un mensaje cálido. Si el chat lo tomó un vendedor o pasaron 24 h, avisa para mandarlo a mano",
      "Un chat cuyo último mensaje fue nuestro (del bot o de un vendedor) ya no figura como no leído",
    ],
  },
  {
    version: "0.16.1",
    date: "2026-10-02",
    title: "Arreglos: \"Demasiadas solicitudes\" y el bot que no contestaba un \"Hola\"",
    items: [
      "Con un chat abierto el CRM se recargaba solo unas 40 veces por minuto (marcar como leído contaba como novedad y volvía a recargar): ya no",
      "El límite de pedidos ahora es por usuario y no compartido por toda la empresa, así que nadie se queda sin servicio por lo que hace otro",
      "Un \"Hola\" del cliente se confundía con el mensaje automático de bienvenida de WhatsApp y el bot no lo contestaba",
    ],
  },
  {
    version: "0.16.0",
    date: "2026-10-02",
    title: "Todas las reglas del bot se pueden editar",
    items: [
      "Configuración → Chatbot → Reglas de venta: las reglas de estilo y de venta que el bot cumple en cada respuesta, una por una, para editar, reordenar, quitar o agregar. Botón para volver a las de fábrica",
      "Guion por etapa de la venta (nuevo, calificando, presupuesto, negociación, seña, ganado, perdido), también editable",
      "Interruptores de cómo escribe: sin tildes, sin ¿ ¡, sin punto final y sin formato de documento. Se aplican también al mensaje del PDF del presupuesto y al de recontacto",
      "Las pantallas del CRM y la configuración del bot usan todo el ancho de la ventana (antes se cortaban antes del borde)",
    ],
  },
  {
    version: "0.15.5",
    date: "2026-10-01",
    title: "El bot ofrece PCs con más calidez",
    items: [
      "Cuando recomienda PCs, primero muestra que entendió lo que busca, después cuenta cada opción como un vendedor (\"una con Ryzen 5 5500 y una 1660 Super, sale...\") y cierra con una pregunta para ayudarlo a elegir",
      "Nunca más negritas, títulos en mayúsculas de la tienda, listas tipo documento ni links con corchetes: el link va pegado solo, en su propia burbuja",
    ],
  },
  {
    version: "0.15.4",
    date: "2026-10-01",
    title: "Sin punto final en los mensajes del bot",
    items: [
      "Los mensajes del bot no terminan en punto (\"Dale, te lo armo\"). Los puntos entre oraciones y los puntos suspensivos se mantienen",
    ],
  },
  {
    version: "0.15.3",
    date: "2026-10-01",
    title: "El bot escribe como en el celular",
    items: [
      "Las respuestas del bot salen sin tildes y sin signos de apertura (¿ ¡), como escribe una persona por WhatsApp: \"Que juegos usas?\". La ñ y los links se respetan. Los mensajes de los vendedores no se tocan",
    ],
  },
  {
    version: "0.15.2",
    date: "2026-10-01",
    title: "Chats que el bot atiende a cualquier hora",
    items: [
      "En el panel del chat, en \"Bot en este chat\": casilla \"Responde siempre (ignora el horario)\". Ese chat se atiende aunque el local esté cerrado; el resto sigue la configuración de horario",
      "Activado para el número de prueba 11 4085-9342",
    ],
  },
  {
    version: "0.15.1",
    date: "2026-10-01",
    title: "Registro de por qué el bot no contesta",
    items: [
      "Cuando el bot decide no responder (chat derivado a una persona, tomado por un vendedor, fuera de horario, bot apagado o modo sugerencia) queda registrado el motivo, para diagnosticar al instante",
    ],
  },
  {
    version: "0.15.0",
    date: "2026-10-01",
    title: "CRM nuevo, etapa 7: temperatura de la venta, embudo guiado y reportes",
    items: [
      "Cada chat tiene temperatura (🔥 caliente, 🌡 tibio, ❄ frío, de 0 a 100) e intención del cliente (precio, armar PC, formas de pago, listo para comprar, reclamo…), que el bot actualiza en cada mensaje",
      "Nueva vista 🔥 Calientes en la bandeja: los que están por comprar, para atenderlos primero. La temperatura también se ve en la lista, en el encabezado del chat y en las tarjetas del embudo",
      "El bot sigue un guion de venta según la etapa (nuevo → calificando → presupuesto → negociación) y propone el próximo paso, que aparece en la ficha del cliente. Avanza la etapa solo hacia adelante y nunca marca ganado ni perdido por su cuenta",
      "Pantalla Reportes: quién espera respuesta ahora, tiempo de primera respuesta del bot y de las personas, embudo con conversión entre etapas, qué piden los clientes, por qué se pierden ventas, rendimiento por vendedor, por anuncio y del bot",
      "El simulador muestra la temperatura, la intención y el próximo paso que detectaría",
    ],
  },
  {
    version: "0.14.0",
    date: "2026-10-01",
    title: "CRM nuevo, etapa 6: seguimientos automáticos",
    items: [
      "Pantalla Seguimientos: si se mandó un presupuesto y el cliente no contesta, se le escribe solo a las horas configuradas (de fábrica: 2 h, 23 h y 48 h, con textos editables y {nombre})",
      "Se corta en cuanto el cliente responde, y el reloj vuelve a cero si un vendedor escribe. Con la ventana de 24 h cerrada solo sale si el paso tiene una plantilla aprobada; si no, se saltea",
      "Lista de próximos seguimientos para ver qué va a salir antes de activarlo. Arranca apagado",
      "En el chat, los seguimientos y los mensajes al entrenador se ven marcados como tales",
    ],
  },
  {
    version: "0.13.0",
    date: "2026-10-01",
    title: "El bot responde con datos reales del sistema",
    items: [
      "Antes de cada respuesta el bot consulta el catálogo: si preguntan por un producto (\"¿tienen la 4060?\", \"¿cuánto sale el Ryzen 5 5600?\") ve el precio vigente de contado y si figura con stock",
      "Cuando alguien busca una PC, el bot ve las PCs publicadas en la tienda más cercanas a su presupuesto, con precio, cuotas, juegos que corre y link, y puede recomendar una o dos",
      "Si el chat ya tiene un presupuesto, el bot sabe qué trae, el total y cuánto queda en cuotas",
      "El stock exacto para reservar o cobrar lo sigue confirmando una persona",
    ],
  },
  {
    version: "0.12.1",
    date: "2026-10-01",
    title: "El bot entiende audios y fotos",
    items: [
      "Los audios de los clientes se transcriben y el bot los responde como cualquier mensaje (antes todo audio derivaba a una persona). En el chat se ve el audio y su transcripción",
      "Las fotos que mandan (una PC, una captura con specs o precios, un comprobante) se describen para que el bot y el vendedor sepan de qué habla el cliente",
      "Configuración → Chatbot → Derivar a una persona: interruptores para transcribir audios y describir fotos, cuántos segundos espera a que el cliente termine de escribir y si un chat tomado vuelve solo al bot después de X horas",
    ],
  },
  {
    version: "0.12.0",
    date: "2026-10-01",
    title: "CRM nuevo, etapa 5: embudo de ventas y ficha del cliente",
    items: [
      "Cada chat es un lead con etapa: Nuevo, Calificando, Presupuesto enviado, Negociación, Seña/Pago, Ganado o Perdido (con motivo)",
      "Pantalla Embudo: columnas por etapa con cantidad y monto, tarjetas que se arrastran para cambiar de etapa, filtro \"solo mías\" y tus tareas pendientes",
      "El lead guarda de qué anuncio vino y toma como valor el precio del anuncio (\"PC Completa por $650.000\") o, si no hay, el presupuesto que mencionó el cliente; al mandar un presupuesto toma su total",
      "La etapa avanza sola: a \"Calificando\" cuando el bot ya sabe el uso y el presupuesto, y a \"Presupuesto enviado\" cuando sale un presupuesto",
      "Ficha del cliente que el bot completa sola con la charla: uso, juegos o programas, presupuesto, ciudad, cómo quiere pagar y si es envío o retiro. Se puede corregir a mano",
      "Tareas por chat con vencimiento (\"avisarle cuando llegue la 5070\"); al vencer avisan en la campana",
    ],
  },
  {
    version: "0.11.0",
    date: "2026-10-01",
    title: "CRM nuevo, etapa 4: entrenamiento del bot",
    items: [
      "Número entrenador (arranca con el 11 4870-4101): cuando le escribe al WhatsApp del bot, no lo atiende como cliente. Se le pueden enseñar datos (\"el envío a CABA sale $15.000\") y reglas (\"si preguntan por notebooks, derivá\"), probarlo como cliente (\"probá: ¿hacen envíos a Córdoba?\") o preguntarle qué sabe",
      "Todo lo que aprende queda como propuesta: se aplica recién cuando respondés \"Sí\" por WhatsApp o lo aprobás en el CRM. \"No\" lo descarta",
      "Cuando un cliente pregunta algo que el bot no sabe, lo anota (agrupando las preguntas parecidas) y le consulta al entrenador por WhatsApp, sin insistir más de una vez cada 2 horas",
      "Si un vendedor corrige mucho una sugerencia del bot antes de mandarla, se propone como algo para aprender",
      "Pantalla Entrenamiento en el CRM: propuestas para aprobar (editables), preguntas sin responder con su respuesta, indicaciones vigentes, simulador, números entrenadores e historial",
      "El bot ahora conoce toda la información cargada a la vez (antes solo la respuesta más parecida al mensaje) y sigue las indicaciones aprobadas por encima del resto: si le preguntan dos cosas, responde las dos",
      "Bandeja: el chat del entrenador se marca como tal; la vista activa se lee bien en modo oscuro",
    ],
  },
  {
    version: "0.10.0",
    date: "2026-10-01",
    title: "CRM nuevo, etapa 3: bandeja y conversación rediseñadas",
    items: [
      "CRM con barra lateral propia (Bandeja, Respuestas rápidas, Plantillas, Bot) y tema claro, oscuro o automático que se guarda por usuario",
      "Bandeja con vistas y contadores: Todas, Mías, Sin asignar, Derivadas, Con el bot, Sin leer, Esperando al cliente, Pospuestas y Resueltas. Búsqueda por nombre, número, mensaje o etiqueta",
      "Cada chat muestra quién lo atiende (bot o vendedor), si está derivado, la ventana de 24 h, sus etiquetas y quién más lo está mirando o escribiendo",
      "Resolver, reabrir y posponer chats (1 h, 3 h, mañana, lunes, una semana o fecha a elección). Un mensaje del cliente reabre solo lo resuelto o pospuesto",
      "Notas internas con @menciones (el mencionado recibe un aviso) y respuestas rápidas que se insertan escribiendo \"/\"",
      "Se ven y escuchan las fotos, audios, videos y documentos que manda el cliente",
      "Nombre del cliente editable, etiquetas con sugerencias, asignación al equipo, modo del bot y solicitudes en la ficha de la derecha",
      "Ctrl+K para buscar cualquier chat o acción; J/K para pasar de chat, E para resolver, I para la ficha. Sonido y aviso del navegador cuando entra un mensaje",
      "Las plantillas se pueden mandar con la ventana cerrada sin depender de los recontactos, y en el historial queda el texto que recibió el cliente",
      "Funciona en el celular: lista o chat a pantalla completa y barra de navegación abajo",
    ],
  },
  {
    version: "0.9.1",
    date: "2026-10-01",
    title: "CRM nuevo, etapa 2: tiempo real",
    items: [
      "La bandeja se actualiza al instante (en ~1 segundo) cuando entra un mensaje, se entrega o se lee, el bot responde o se pausa, o alguien asigna un chat. Antes se refrescaba cada 10 segundos",
      "Si la conexión en vivo se corta, vuelve sola y mientras tanto la bandeja se refresca como antes",
      "Un mensaje que llega con el chat abierto se marca como leído al momento",
      "Base de presencia: el servidor ya sabe quién está mirando o escribiendo en cada chat (se muestra en la bandeja nueva)",
    ],
  },
  {
    version: "0.9.0",
    date: "2026-10-01",
    title: "CRM nuevo, etapa 1: el bot no se pisa con los vendedores",
    items: [
      "Cada chat lo atiende el bot o un vendedor, nunca los dos. Si un vendedor escribe desde el CRM (texto, plantilla, presupuesto o producto), el bot se pausa en ese chat y se cancela lo que tenía en cola",
      "Panel derecho del chat: \"Quién atiende\", con \"Tomar conversación\" y \"Devolver al bot\". El bot vuelve solo con el botón (o con la vuelta automática, si se configura)",
      "El bot espera a que el cliente termine de escribir (10 s por defecto) y responde una sola vez a todo junto, en vez de contestar mensaje por mensaje",
      "Mientras redacta, el cliente ve los tildes azules y \"escribiendo…\", y entre burbuja y burbuja vuelve a aparecer. Las pausas entre burbujas dependen del largo del texto",
      "Si el cliente escribe de nuevo o un vendedor toma el chat mientras el bot redacta, esa respuesta se descarta: nunca sale algo viejo",
      "Los mensajes de los vendedores ya no se bloquean cuando el bot está apagado o el chat fue derivado",
      "La bandeja se ordena por el último mensaje: abrir, asignar o cambiar el modo de un chat ya no lo mueve de lugar",
      "Si la IA falla al responder, queda registrado en el chat en vez de perderse en silencio",
    ],
  },
  {
    version: "0.8.5",
    date: "2026-09-30",
    title: "Simulador: saludo una sola vez",
    items: [
      "Probar el bot: el saludo fijo (\"Hola! Somos The Gamer Shop!\") sale solo en la primera respuesta de la charla de prueba, igual que en un chat real. Antes se repetía en cada mensaje",
      "Si la IA parte una lista en varias burbujas, se reúne en un solo mensaje con su título (\"Las formas de pago son:\" + los renglones)",
    ],
  },
  {
    version: "0.8.4",
    date: "2026-09-30",
    title: "Chatbot: reutiliza solo respuestas vigentes",
    items: [
      "La reutilización de respuestas (para no gastar IA) solo toma respuestas a clientes reales generadas con la configuración actual: después de cambiar la configuración el bot ya no repite respuestas viejas, y las pruebas del simulador no se reutilizan",
      "Una respuesta reutilizada conserva sus burbujas originales",
    ],
  },
  {
    version: "0.8.3",
    date: "2026-09-30",
    title: "Chatbot: burbujas más naturales",
    items: [
      "Si la IA repite el saludo o el cierre fijos, se quitan: el saludo sale una sola vez",
      "Una lista (medios de pago, locales, etc.) sale entera en un mensaje con sus renglones, como la manda el equipo, en vez de aplastarse en una línea",
      "El link de una respuesta configurada (por ejemplo, Google Maps) sale como mensaje aparte",
    ],
  },
  {
    version: "0.8.2",
    date: "2026-09-30",
    title: "Chatbot: palabras clave por palabra completa",
    items: [
      "Las palabras que derivan a una persona y los activadores de las respuestas ahora se comparan por palabra completa y sin importar tildes: \"rma\" ya no se activa con \"información\" ni \"formas\", y \"seña\" no se activa con \"diseñar\"",
    ],
  },
  {
    version: "0.8.1",
    date: "2026-09-30",
    title: "Chatbot: no inventa precios ni stock",
    items: [
      "El bot ya no afirma precios, stock, plazos, cuotas ni promociones que no estén en una respuesta configurada: si le preguntan eso sin datos, deriva a una persona. El ejemplo de formato del prompt tenía un precio y lo inducía a inventar",
    ],
  },
  {
    version: "0.8.0",
    date: "2026-09-30",
    title: "Chatbot: configuración nueva, simulador y burbujas en sugerencias",
    items: [
      "Configuración → Chatbot rediseñada: el estado (encendido y modo Apagado / Solo sugerir / Automático) queda siempre arriba con un resumen de horario, burbujas, respuestas y derivación. Pestañas nuevas: Probar, Cómo habla, Mensajes y burbujas, Qué sabe, Horario, Derivar a una persona y Avanzado",
      "Probar: simulador de chat que muestra qué contestaría el bot, en cuántas burbujas, qué respuesta configurada usó, qué adjuntaría y si derivaría. No manda nada por WhatsApp ni aparece en la bandeja",
      "Mensajes y burbujas: vista previa en vivo de cómo le llega la respuesta al cliente, con las esperas entre burbujas",
      "Qué sabe: respuestas plegables con resumen, buscador, duplicar y pausar. Horario con atajos (Lun a Vie 9–18, copiar el lunes) y resumen legible",
      "Barra fija de guardado con aviso de cambios sin guardar y opción de descartarlos. Los ajustes que solo usaba la extensión de Chrome quedan aparte en Avanzado",
      "Bandeja: al aprobar una sugerencia sale en varias burbujas (igual que en Automático), cada una editable por separado, e incluye los adjuntos de la respuesta configurada (imagen, PDF y seguimiento), que antes se perdían",
      "Bandeja: las respuestas en varias burbujas se ven separadas en el hilo, y los mensajes muestran el PDF o la foto que se adjuntó",
    ],
  },
  {
    version: "0.7.13",
    date: "2026-09-30",
    title: "CRM: buscador de productos",
    items: [
      "Bandeja → Producto: el buscador del catálogo ya no falla con \"Invalid enum value… price-asc\" y vuelve a listar productos para enviar",
    ],
  },
  {
    version: "0.7.12",
    date: "2026-09-30",
    title: "CRM: modo del bot por conversación",
    items: [
      "Bandeja: en el panel derecho se elige el modo del bot solo para ese chat (Modo general, Apagado, Solo sugerir o Automático), como hacía la extensión",
      "Si el chat está escalado aparece \"Reanudar el bot\" para quitar la escalación",
    ],
  },
  {
    version: "0.7.11",
    date: "2026-09-30",
    title: "WhatsApp: Sugerir sin duplicar y bot automático",
    items: [
      "Bandeja: \"Sugerir\" ya no vuelve a agregar el último mensaje del cliente (aparecía duplicado); usa el que llegó por el webhook",
      "Chatbot en modo automático: responde a los mensajes que llegan por la Cloud API. Antes el motor los tomaba como duplicados y no contestaba",
    ],
  },
  {
    version: "0.7.10",
    date: "2026-09-30",
    title: "WhatsApp: solo el número configurado",
    items: [
      "El webhook de WhatsApp procesa únicamente los mensajes y estados del Phone Number ID configurado. Si la app de Meta recibe eventos de otros números de la empresa, se ignoran y no entran a la bandeja ni al chatbot",
    ],
  },
  {
    version: "0.7.9",
    date: "2026-09-29",
    title: "Colecciones, PDF y local del empleado",
    items: [
      "Colecciones: click en la tarjeta abre un preview con los presupuestos asociados, Descargar y Ver más",
      "Presupuestos: filtros con etiquetas, contador, Limpiar, y se recuerdan al recargar la página",
      "PDF: estilo global del documento, presets (TGS rojo, azul, oscuro, etc.), más opciones por bloque, deshacer/rehacer y zoom en el editor",
      "Sidebar: se ve el local del usuario y se puede pasar a modo oscuro (queda guardado)",
      "Empleados: al crear o editar se puede asignar el local",
    ],
  },
  {
    version: "0.7.8",
    date: "2026-09-29",
    title: "Deploys de Railway más cortos",
    items: [
      "Railway: cada servicio instala solo lo que usa (la API ya no buildea la extensión ni el plugin en cada push). Chromium queda cacheado con el lockfile, no se vuelve a bajar por un cambio chico",
      "Worker: el Dockerfile ya no compila @tgs/contracts (el worker no lo usa); ese paso tumbaba el deploy",
    ],
  },
  {
    version: "0.7.7",
    date: "2026-09-29",
    title: "Deploy de la API en Railway",
    items: [
      "API: el ZIP de colecciones no compilaba (un texto partido) y el deploy de Railway fallaba; la web se quedaba colgada esperando a la API",
    ],
  },
  {
    version: "0.7.6",
    date: "2026-09-29",
    title: "Gastos: monto, pagado y mes siguiente en un paso",
    items: [
      "Gastos mensuales: al agregar un gasto ya se puede cargar el monto y marcar si está pago, sin pasos extra. En cada fila el tilde Pagado confirma o da de baja el pago",
      "Se puede registrar un pago del mes siguiente (por ejemplo el 29, como si ya fuera el día 1): botón Mes siguiente, aviso en el mes actual, y tilde en el alta",
    ],
  },
  {
    version: "0.7.5",
    date: "2026-09-23",
    title: "Ver una colección como lista de presupuestos",
    items: [
      "Colecciones: las tarjetas muestran el número y nombre reales (ya no 'undefined'). El botón es Ver: entra a la colección, ves sus presupuestos y podés editar, imprimir, crear uno similar y lo demás igual que en Presupuestos. Editar colección está en esa vista",
    ],
  },
  {
    version: "0.7.4",
    date: "2026-09-23",
    title: "Colecciones: solo los presupuestos asociados",
    items: [
      "Colecciones: cada tarjeta lista los presupuestos que tiene (no todos los del sistema). Al lado de Eliminar hay Editar; adentro se buscan para agregar y se ven solo los asociados, con Quitar",
    ],
  },
  {
    version: "0.7.3",
    date: "2026-09-22",
    title: "Margen fijo al editar el costo",
    items: [
      "Presupuestos: al cambiar el costo de un ítem se mantiene el % de ganancia y se recalcula el precio de venta. El margen solo cambia si lo editás vos, redondeás o usás el ajuste de precio final objetivo",
    ],
  },
  {
    version: "0.7.2",
    date: "2026-09-17",
    title: "Total objetivo libre y totales en vivo",
    items: [
      "Ajustar total: acepta cualquier valor, también por debajo del costo (queda ganancia negativa y márgenes negativos por ítem). Si la ganancia actual es cero, reparte el mismo % a todos. Ya no tira \"El total objetivo no puede ser menor al costo total\"",
      "Márgenes negativos permitidos en los ítems (vender por debajo del costo); el piso es -100 % (venta /usr/bin/bash)",
      "Totales del presupuesto (costo, venta, ganancia y markup efectivo) siempre visibles debajo de la lista de componentes y calculados en vivo con lo que hay en pantalla; antes aparecían arriba y solo después de guardar. La fila del pie dice \"Total de venta\"",
    ],
  },
  {
    version: "0.7.1",
    date: "2026-09-17",
    title: "Crear uno similar",
    items: [
      "Presupuestos: \"Duplicar\" pasa a llamarse \"Crear uno similar\" (nuevo presupuesto con los mismos productos y precios). El botón \"Versiones\" se muestra solo si el presupuesto tiene más de una versión (ahora \"Historial\"), y el panel del editor explica que guardar no crea versiones",
    ],
  },
  {
    version: "0.7.0",
    date: "2026-09-17",
    title: "Versiones con sentido, tienda al día y ganancia general",
    items: [
      "Guardar un borrador ya no crea una versión: se edita en el lugar. Solo editar un presupuesto ya enviado o aceptado crea una versión nueva (la versión es \"qué se le mandó al cliente\", no cuántas veces se apretó guardar). Las fotos y descripciones cargadas a mano en cada componente se conservan al guardar",
      "Publicación web: el estado pasa a \"Publicada · al día\" o \"Publicada · cambios sin publicar\" según el contenido (ítems, totales, título, miniatura) haya cambiado después de la última publicación, no según el número de versión. El botón dice \"Actualizar la tienda\"",
      "Actualización automática de precios desde el catálogo: republica solo los precios y las cuotas sobre la foto de lo último publicado; una edición a medias no se sube hasta que la actualices",
      "Presupuestos: \"Ganancia general\" aplica un % a todos los ítems de una vez; el % de cada línea y el general se eligen de un desplegable (10, 15, 20… 60 %) o se escriben a mano",
    ],
  },
  {
    version: "0.6.2",
    date: "2026-09-17",
    title: "Presupuestos: precios exactos, ajustes que se quedan y numeración correlativa",
    items: [
      "Redondeo y \"Total de venta objetivo\" ahora se mantienen: los precios guardados vuelven exactos al reabrir (antes el editor los recalculaba desde el % de ganancia truncado y 50.000 volvía como 49.998,50 en la siguiente guardada) y, después de ajustar el total o sincronizar precios, ya no se pisa el resultado con el borrador viejo del navegador",
      "\"Error interno\" al guardar (ej. TGS-20260804-0005): el borrador guardado en el navegador traía un cliente que se había borrado; ahora se avisa \"El cliente elegido ya no existe\" y el borrador recuperado no lo manda. El aviso de borrador recuperado es más claro y explica que el nombre/cliente/precios pueden diferir de lo guardado",
      "Número de presupuesto: TGS-fecha-correlativo con correlativo único para todo el sistema (antes arrancaba de 1 cada día y se repetían -0003 en distintas fechas). Sigue desde el mayor existente",
    ],
  },
  {
    version: "0.6.1",
    date: "2026-09-15",
    title: "Miniatura de combos con la plantilla TGS",
    items: [
      "Combos: la miniatura usa la plantilla TGS (logo, fondo, badges) con el título completo en capitalize, una fila por producto incluido, collage con las fotos recortadas de los productos (hasta 4) y etiqueta −X % de descuento; tanto en Preparar y publicar como en Generar del editor (antes salía la plantilla de PC con un gabinete)",
      "El título de los combos se guarda en capitalize (Combo Gamer Esencial: Teclado + Mouse) y no en mayúsculas",
    ],
  },
  {
    version: "0.6.0",
    date: "2026-09-15",
    title: "Potenciá tu setup, combos y publicación más prolija",
    items: [
      "Preparar y publicar: el título y la miniatura se rehacen solos cuando cambian los componentes (antes quedaban con el procesador o el gabinete de la versión anterior); lo que cargaste a mano se respeta siempre",
      "Editor web: selector \"Versión a publicar\" para preparar y subir cualquier versión del presupuesto (por ejemplo, volver a la que está en la tienda si en la nueva se deshabilitó algo); los botones dicen qué versión suben",
      "Miniatura y foto principal: el gabinete es el de la línea Gabinete; si no tiene foto ya no se usa otro componente (avisa para cargarla)",
      "Quitar fondo: el modelo decide también los huecos blancos encerrados; ya no se agujerea el frente blanco de la caja de un procesador",
      "Combos para la tienda: presupuesto con \"Es combo para la tienda\" (Presupuestos → Nuevo), % de descuento inverso (el precio del presupuesto es el final; el tachado sale de precio / (1 − %)) y visible u oculto en la tienda, todo desde Publicación web → pestaña Combos; título, textos y miniatura collage con IA/sistema",
      "Combos por PC: en el editor web de cada PC, \"Combos para esta PC\" elige cuáles se le ofrecen y en qué orden; si la PC está publicada, se re-publica sola",
      "Plugin de WordPress 2.23.4 (hay que subirlo): sección \"Potenciá tu setup\" en la ficha con una pestaña por categoría (monitores, teclados, mouse, auriculares, red, sillas, escritorios, mouse pads y dos libres), un producto por categoría, descuento \"fuego\" de N extras × % calculado en el carrito, guía lateral de secciones (hoja inferior en celular), aviso post-carrito con los combos de esa PC, combos ocultos solo comprables desde ahí",
    ],
  },
  {
    version: "0.5.0",
    date: "2026-09-11",
    title: "Publicación web: un botón que prepara todo",
    items: [
      "\"Preparar y publicar\": busca las fotos que falten, describe los componentes, genera textos con IA, arma la miniatura y publica, mostrando cada paso",
      "La publicación ya no se pierde al crear una versión nueva: la tienda sigue mostrando la que publicaste hasta que la actualices con \"Actualizar a vN\"",
      "Título de la tienda con formato fijo: PC GAMER | procesador - RAM - disco - placa | WINDOWS 11, armado solo desde los componentes; botón para regenerarlo con IA",
      "Bajada, descripción corta, puntos fuertes y para quién es la PC; juegos con resolución y calidad estimadas",
      "Las fotos automáticas tienen que coincidir con el modelo del componente; antes traía cualquier cosa",
      "Un fallo de WordPress al actualizar ya no saca la PC de \"Publicados\"; se reintenta solo cada hora",
      "Borrar un presupuesto lo despublica de la tienda; se arregló el worker que fallaba cada hora con \"SETTINGS_ENC_KEY debe contener 32 bytes\"",
      "Ficha de la tienda rediseñada (diseño Landing Gamer): barra de compra más limpia, juegos como tarjetas con barra de rendimiento, fotos de componentes grandes y hero proporcionado",
      "Quitar fondo híbrido: el recorte por color de siempre (respeta los blancos internos del producto) más un modelo de segmentación local solo en los bordes, que saca la sombra del piso, halos y escalones",
      "Detección del gabinete por puntaje (línea, nombre, marcas; los accesorios como fans o kits restan), y búsqueda de fotos más precisa: Serper en Argentina/español, tipo de componente en la consulta, tiendas y fabricantes con fotos de catálogo primero, y se prefiere la primera foto con fondo liso",
      "Quitar fondo más prolijo: borra también los huecos blancos encerrados (aro del cooler, entre ventiladores) y limpia el filete claro del borde",
      "Ficha: asterisco de condiciones en toda mención a cuotas sin interés (texto editable en la variante), aviso de \"generado con IA\" al pie de cada sección y tipografías Inter + Rajdhani cargadas por el plugin",
      "Ficha en celular: la barra de compra va en dos filas (precio + cuotas arriba, botón a lo ancho abajo) y ya nada desborda la pantalla",
      "Juegos: la IA analiza la lista de la tienda (Fortnite, CS2, Valorant, GTA V, FC 25… 20 títulos), editable en Ajustes → IA",
      "Ficha: visor de fotos al tocar el gabinete o un componente, sección Envíos y retiro con las zonas y costos reales de WooCommerce, y datos estructurados para Google",
      "Plugin de WordPress 2.14.0 (hay que subirlo): migra los productos viejos sin duplicar, no pisa el slug, carga descripción, galería y puntos fuertes",
      "Miniaturas automáticas (Ajustes → Miniaturas): plantilla TGS armada por el sistema (logo, título con procesador o placa de video según el precio, filas de specs con ícono, gabinete y badges), opción de rellenar el gabinete con IA, y modo alternativo de escena generada con IA; botón \"Generar miniatura\" en Publicación Web",
      "Juegos: además de resolución y calidad, la IA estima un rango de FPS por juego (editable en Publicación Web); las PCs ya publicadas se regeneran al volver a preparar",
      "Ficha: sección \"Sumale un monitor\" con los monitores de una categoría de WooCommerce; al elegir uno, \"Agregar al carrito\" suma la PC y el monitor",
      "Plugin: Publicar/Despublicar desde Productos, diseño predeterminado para las PCs nuevas (con opción de aplicarlo a todas) y lista de métodos de envío a ocultar, categoría predeterminada para las PCs nuevas y monitores elegidos a mano para \"Sumale un monitor\"; las tarifas planas que solo aplican a otras clases de envío ya no se muestran",
      "Checklist de WhatsApp: el paso del webhook se marca cuando llega el primer evento real de Meta",
      "Publicación Web ya no tira \"Demasiadas solicitudes\": el listado y el editor piden todo en una sola llamada",
    ],
  },
  {
    version: "0.4.0",
    date: "2026-09-08",
    title: "CRM propio y WhatsApp por API oficial",
    items: [
      "Nuevo CRM en /crm: bandeja de conversaciones, historial, envío y estados reales de entrega",
      "WhatsApp pasa a la API oficial de Meta: se terminan el escaneo del navegador y la extensión",
      "Ahora se ve si el cliente recibió y leyó cada mensaje, algo que antes había que adivinar",
      "Aviso claro de la ventana de 24 h: pasado ese plazo solo se puede escribir con plantillas",
      "Plantillas de WhatsApp con variables, para retomar conversaciones frías",
      "El sistema ahora usa páginas de verdad: cada sección carga solo su código y abre más rápido",
    ],
  },
  {
    version: "0.3.11",
    date: "2026-08-28",
    title: "Calculadora más ordenada para capturar",
    items: [
      "La tarjeta arma una grilla pareja: 4 medios en 2×2, cada uno en su recuadro, sin huecos",
      "Efectivo y lista van en dos bloques claros; las leyendas quedan abajo de cada medio",
    ],
  },
  {
    version: "0.3.10",
    date: "2026-08-28",
    title: "Vercel vuelve a desplegar la web",
    items: [
      "Vercel otra vez dispara en cada push: buildea solo Next.js (`apps/web`), no todo el monorepo",
      "El build de la base genera Prisma antes de TypeScript, para no fallar por InputJsonValue",
    ],
  },
  {
    version: "0.3.9",
    date: "2026-08-28",
    title: "Calculadora compacta para captura",
    items: [
      "La tarjeta de financiación entra en una captura: medios en grilla, no uno abajo del otro",
      "Cada cuota muestra el valor y, abajo en chiquito, el total",
      "Leyendas por medio (días de BBVA sin interés, promos, etc.) editables en el engranaje",
      "Visa, Mastercard y otros bancos van juntos en un solo recuadro, con los dos logos",
      "El interés de cada medio es sobre el efectivo, una sola vez: 13% de $ 10 es $ 11, no $ 13",
    ],
  },
  {
    version: "0.3.8",
    date: "2026-08-28",
    title: "Calculadora de financiación",
    items: [
      "Nuevo módulo Calculadora, suelto en el menú, para armar una tarjeta linda de cuotas y sacarle una captura",
      "Dashboard, Solicitudes, Presupuestos, Colecciones y Mi cuenta quedan siempre visibles, fuera del acordeón de Operación",
      "Los intereses arrancan con los de Configuración → Financiación; el engranaje deja subir iconos (Mercado Pago, BBVA, Visa, Master, Go Cuotas) y ajustar tasas sin pisar los presupuestos",
    ],
  },
  {
    version: "0.3.7",
    date: "2026-08-28",
    title: "Importes en pesos, sin centavos",
    items: [
      "En el editor de presupuestos (y en el resto de la app) los montos se muestran y se cargan en pesos enteros, sin decimales: $ 50.000, no $ 50.000,00",
    ],
  },
  {
    version: "0.3.6",
    date: "2026-08-28",
    title: "Sueldo mensual automático",
    items: [
      "Al cambiar de mes se actualiza el sueldo de todos los empleados con el IPC de hace 2 meses y se devenga en la cuenta corriente",
      "Lo que no se pagó (sueldo, deudas, cuotas) se arrastra al mes siguiente",
      "El botón ahora es Actualizar sueldo: se puede sumar un aumento extra en % o en pesos, encima del IPC",
    ],
  },
  {
    version: "0.3.5",
    date: "2026-08-28",
    title: "IPC de hace 2 meses al cargar sueldo",
    items: [
      "El aumento por IPC usa el índice de hace 2 meses: en agosto, el de junio; en septiembre, el de julio",
    ],
  },
  {
    version: "0.3.4",
    date: "2026-08-27",
    title: "Pago con el neto ya cargado",
    items: [
      "Al tocar Pagar, el monto viene preescrito con el 100% del neto a pagar (se puede cambiar)",
    ],
  },
  {
    version: "0.3.3",
    date: "2026-08-27",
    title: "Eliminar cuotas sin que vuelvan a aparecer",
    items: [
      "Eliminar una cuota la saca del saldo de verdad: ya no se recrea al recargar la ficha",
      "Si la deuda es en dos o más cuotas, se pregunta si querés borrar solo ese mes o toda la deuda",
      "Los movimientos eliminados ya no aparecen mezclados en la lista",
    ],
  },
  {
    version: "0.3.2",
    date: "2026-08-27",
    title: "Deudas de The Gamer Shop al empleado",
    items: [
      "Al cargar una deuda se elige quién debe: el empleado a TGS, o TGS al empleado",
      "Si la empresa le debe, el importe suma al neto a pagar (igual que el sueldo)",
      "En cuotas, el saldo solo se mueve por la cuota del mes: se ve cuántas quedan y cuál era el total",
    ],
  },
  {
    version: "0.3.1",
    date: "2026-08-25",
    title: "Empleados: cuenta corriente, sueldos y pagos más claros",
    items: [
      "La carga de sueldo (con IPC) y deudas es más simple, con montos formateados en tiempo real y neto a pagar",
      "El sueldo devengado entra a la cuenta corriente, con desglose al registrar un pago",
      "Se corrigió el costo del catálogo para que se sincronice al editarlo desde un presupuesto",
      "La lista de presupuestos se puede filtrar por local, y el historial de versiones muestra los nombres de componentes",
    ],
  },
  {
    version: "0.3.0",
    date: "2026-08-18",
    title: "Impresión por local, buscador más rápido y datos de cliente en el PDF",
    items: [
      "El PDF ahora muestra el local de quien imprime, no el de quien creó el presupuesto",
      "El buscador de productos ordena por precio de menor a mayor y ya no se traba con resultados viejos",
      "En PC armada, al elegir una línea el buscador se enfoca automáticamente",
      "Se corrigió un bug que creaba versiones de más al generar el PDF sin editar nada",
      "Restaurar una versión ahora vuelve a esa versión sin crear una copia nueva, como corresponde",
      "Al guardar cambios se puede poner un nombre de referencia, y se pueden borrar versiones borrador viejas desde el historial",
      "El listado de presupuestos muestra el local donde se creó cada uno, y el dashboard filtra por local",
      "Los clientes pueden tener dirección y condición fiscal, mostradas en el PDF cuando hay cliente vinculado",
      "Se ajustaron tamaños y espaciados del PDF para que se vea más prolijo",
    ],
  },
  {
    version: "0.2.9",
    date: "2026-07-27",
    title: "Líneas en el presupuesto, ocultas en el PDF si vacías",
    items: [
      "En PC armada las líneas se listan en el presupuesto para cargar productos",
      "Si una línea queda vacía no se guarda ni aparece en el PDF",
      "Se quitó la preview duplicada de arriba; el aprendizaje de líneas se mantiene",
    ],
  },
  {
    version: "0.2.8",
    date: "2026-07-27",
    title: "Preview de líneas, redondeo y total claro",
    items: [
      "En PC armada vuelve el orden de armado (preview) con estado vacío/completo",
      "Opción para redondear precios de venta a $100 / $500 / $1.000 / $5.000",
      "El total del presupuesto queda más visible al pie de la tabla y del editor",
    ],
  },
  {
    version: "0.2.7",
    date: "2026-07-27",
    title: "Líneas PC opcionales",
    items: [
      "En PC armada las líneas vacías ya no aparecen en el presupuesto",
      "Se agregan productos con botones por línea; ninguna línea es obligatoria",
    ],
  },
  {
    version: "0.2.6",
    date: "2026-07-27",
    title: "PC armada por líneas",
    items: [
      "Al marcar PC armada aparecen todas las líneas como ranuras para elegir producto",
      "Al asignar un producto a una línea, el sistema recuerda esa asociación",
      "Sugerencias por línea (historial + usos previos) y componentes habituales clickeables",
      "Base lista para futuras sugerencias de armado y detección de compatibilidad",
    ],
  },
  {
    version: "0.2.5",
    date: "2026-07-27",
    title: "Líneas PC solo como referencia",
    items: [
      "Líneas PC: solo nombre, orden y activa (sin concepto/aliases/clave en la UI)",
      "Ya no se asocia línea por defecto a productos",
      "En presupuestos de PC armada se muestra el orden de referencia; los ítems se ordenan a mano",
      "Se quitó el campo duplicado de orden de líneas en Configuración → PDF",
    ],
  },
  {
    version: "0.2.4",
    date: "2026-07-26",
    title: "Buscadores con teclado",
    items: [
      "En pickers de productos/combos/presupuestos: ↑↓ para moverse y Enter para seleccionar",
      "Escape cierra el desplegable",
    ],
  },
  {
    version: "0.2.3",
    date: "2026-07-26",
    title: "Solicitudes: asociar y arrastrar",
    items: [
      "Asociar un presupuesto existente a una solicitud, con 3 sugerencias según el pedido",
      "Arrastrar tarjetas del kanban entre columnas",
      "Seguir creando un presupuesto nuevo desde la solicitud",
    ],
  },
  {
    version: "0.2.2",
    date: "2026-07-26",
    title: "Último uso de productos",
    items: [
      "Cada producto muestra la fecha de último uso en presupuestos",
      "Al abrir un producto se listan los presupuestos donde aparece",
      "El buscador de presupuestos también muestra cuándo se usó por última vez",
    ],
  },
  {
    version: "0.2.1",
    date: "2026-07-26",
    title: "Productos: borrado masivo y unificación",
    items: [
      "Selección múltiple y eliminación masiva de productos",
      "Buscar duplicados por similitud de nombre y unificar eligiendo cuál conservar",
      "Al unificar, los ítems de presupuestos y combos pasan al producto elegido",
    ],
  },
  {
    version: "0.2.0",
    date: "2026-07-26",
    title: "Combos y novedades",
    items: [
      "Nuevo módulo Combos en Catálogo para agrupar productos frecuentes",
      "En el buscador de presupuestos podés elegir un combo y se expanden los productos individuales con su precio actual",
      "Changelog visible en el menú lateral con el historial de versiones",
    ],
  },
  {
    version: "0.1.0",
    date: "2026-07-26",
    title: "Suite base",
    items: [
      "Presupuestos, solicitudes, productos, clientes y colecciones",
      "Logo de empresa, PDF y extensión Chrome",
      "Crear presupuesto desde una solicitud de WhatsApp",
    ],
  },
];

export function currentAppVersion(): string {
  return CHANGELOG[0]?.version ?? "0.0.0";
}
