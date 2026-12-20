# SalonYa · Plan de implementación

Walter Estupiñán · 20 de diciembre de 2026 · Cali, Colombia

## Punto de partida

El original local «Plan de desarrollo SalonYa (SaaS para salones de belleza)» v1.0 termina en la sección 6, modelo de datos. Las fases siguientes traducen sus flujos y requisitos en entregas comprobables. Los tres archivos de TurnoYa orientan el formato. Su infraestructura, permisos, avances, límites y decisiones comerciales pertenecen a otro proyecto.

Divinas Salon es un candidato por contactar. El primer entregable es una demo local con catálogo de referencia y datos operativos ficticios. Walter confirmó un proyecto independiente de TurnoYa con Divinas como piloto. El WhatsApp temporal es de Walter y solo sirve para ensayar el enlace de consulta. Separar siempre credenciales y datos. El acceso a AgendaPro es de consulta pública. No hay sincronización de cupos. El salón debe elegir una agenda oficial antes de abrir reservas para evitar cruces entre plataformas.

## Decisiones de producto para validar

- Cada salón tiene una URL. La raíz muestra al piloto durante la demo. Reservar sin cuenta, desde 360 px, en menos de un minuto. Alta del salón en menos de diez minutos.
- El orden de selección define tramos consecutivos, sin solaparlos ni modelar el tiempo de reposo del tinte. Una profesional por tramo, elegible para ese servicio. «Cualquiera» asigna una persona concreta. Precios en pesos colombianos. El porcentaje de cada línea queda congelado en puntos básicos.
- Coordinar por WhatsApp los servicios que lo indican. Si la selección incluye uno, consultar el conjunto completo sin ocupar horas. Anticipación significa consultar antes. No se deduce un anticipo económico. Acordar monto, devolución, medio y conciliación antes de activarlo.
- En la simulación, confirmación inmediata de servicios habilitados, intervalos de 15 minutos y 30 minutos de antelación. Conservar el historial tras cancelar y permitir un solo cambio de horario como propone la ficha. Horarios semanales locales y citas en UTC. Política final en entrevista.
- Roles por salón. Propiedad administra configuración, reportes y suscripción. Recepción opera citas, clientas y caja. Profesional accede a su agenda y comisión. Una visita pública solo obtiene catálogo, disponibilidad y operaciones acotadas por token.
- Ningún envío, cobro, alta de recursos de pago, publicación de la marca o uso de datos reales forma parte de la demo. La suscripción del salón y los pagos de clientas son flujos separados.

## Entregas en orden

El horizonte de 10 a 12 semanas del DOCX es una meta. Cada fila tiene una prueba de salida. El avance local y la validación con proveedores se registran por separado.

| Fase                     | Implementación                                                                                                                                 | Prueba para cerrar                                                                                                                                  |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0 · Descubrimiento       | Revisar DOCX, ficha pública, fotos, entorno, cuentas y modelo independiente. Documentar evidencia en docs/.                                    | Identificar sede, separar supuestos, confirmar autorización del piloto antes de publicar.                                                           |
| 1 · Base                 | Next.js App Router, TypeScript, Tailwind, npm, formato, ESLint, Vitest, Playwright, .env.example.                                              | Instalar desde lock, ejecutar controles y abrir a 360 px sin desborde.                                                                              |
| 2 · Aislamiento          | PostgreSQL, migraciones SQL, Drizzle, acceso con rol restringido por transacción. Preparar entorno aislado de desarrollo.                      | Dos negocios, intentos de lectura y escritura cruzados, rol anónimo y reutilización de conexión. Repetir con pooler Supabase antes de datos reales. |
| 3 · Dominio              | Salones, miembros, servicios, horarios, bloqueos, clientas, permisos, citas por ítem, ventas y cola. RLS forzada, índices y claves compuestas. | Rechazar cruces de salón, duplicados, importes inválidos y solapamientos. Admitir citas contiguas.                                                  |
| 4 · Acceso               | Supabase Auth por correo y Google, alta atómica de salón y dueño, slugs reservados, sesión y panel por rol.                                    | Crear dos cuentas, recargar, cerrar sesión, comprobar cada permiso en servidor y PostgreSQL.                                                        |
| 5 · Catálogo             | Crear, editar y desactivar servicios. Definir precio, duración, consulta previa y anticipo opcional.                                           | Desactivar sin alterar el precio histórico. Rechazar precios manipulados.                                                                           |
| 6 · Equipo               | Invitar, aceptar, desactivar, asignar servicios, tarifa y comisión particular.                                                                 | La profesional ve solo lo propio. Validar límites del plan de forma concurrente.                                                                    |
| 7 · Jornadas             | Tramos locales por día y profesional, descansos y ausencias con instantes UTC.                                                                 | Dos turnos, hora de almuerzo, domingo y cambio de fecha en Bogotá.                                                                                  |
| 8 · Cupos                | Motor de disponibilidad para varios servicios y profesionales.                                                                                 | Comprobar duraciones distintas, fin exacto, bloqueo intermedio, orden y «cualquiera».                                                               |
| 9 · Página pública       | /[slug], selección múltiple, consulta WhatsApp, fechas y resumen. Catálogo, galería, horarios y mapa.                                          | Recorrer en móvil con teclado, buscar sin tildes y comprobar que la respuesta no contiene datos de clientas.                                        |
| 10 · Reserva             | Transacción, teléfono +57, consentimiento versionado, idempotencia, límites por origen y Turnstile antes de apertura pública.                  | Dos solicitudes por el mismo tramo producen una cita. Un fallo del último ítem revierte toda la operación.                                          |
| 11 · Agenda              | Agenda diaria por profesional, estados, recepción, alta manual y Realtime con sesión.                                                          | Dos navegadores ven el cambio sin recargar, una profesional no recibe eventos ajenos.                                                               |
| 12 · Clientas            | Buscar por nombre y teléfono, historial, preferencias y notas restringidas.                                                                    | Revocar autorización bloquea notas sensibles incluso en consultas directas.                                                                         |
| 13 · Recordatorios       | Confirmación, 24 h y 2 h con cola persistente, reintentos y bloqueo. Activar pg_cron, pg_net y Vault en desarrollo.                            | Dos trabajadores sin duplicados, firma y caducidad verificadas, sin envíos tras cancelar.                                                           |
| 14 · Canales             | WhatsApp Cloud API con plantillas y botones, Resend de respaldo.                                                                               | Firmas inválidas rechazadas, eventos repetidos sin efecto extra, prueba autorizada en entorno de pruebas.                                           |
| 15 · Autogestión         | Enlace opaco revocable, cancelar o mover la cita completa, recalcular recordatorios.                                                           | Rechazar token ajeno o vencido, conservar la cita anterior si falla el cambio.                                                                      |
| 16 · Caja                | Productos, existencias, venta por cita atendida y pagos en efectivo, Nequi, transferencia o tarjeta.                                           | Pago igual al total, sin doble venta ni existencias negativas ante reintentos.                                                                      |
| 17 · Comisiones y cierre | Congelar porcentaje por línea, redondear al peso más cercano, sumar por profesional y medio de pago.                                           | Cuadrar ventas del día local con datos conocidos y comprobar que cambiar tarifas no altera el cierre.                                               |
| 18 · Planes              | Derechos de prueba, plan gratuito y niveles de pago definidos con el piloto.                                                                   | Reglas por plan aplicadas al crear miembros y reservas incluso bajo concurrencia.                                                                   |
| 19 · Suscripciones       | Elegir pasarela tras verificar recurrencia COP, tokenización, costes y requisitos comerciales.                                                 | Renovar, fallar, cancelar y repetir webhooks en sandbox sin doble cobro.                                                                            |
| 20 · Reportes            | Ventas, comisiones, recurrencia e inasistencia por periodo en Bogotá.                                                                          | Excluir canceladas del indicador de inasistencia y comparar contra línea base. Objetivo relativo de reducción del 30 %.                             |
| 21 · PWA y UX            | Evaluar Serwist, agenda del día sin conexión por usuario, navegación móvil, accesibilidad y página comercial.                                  | Borrar la copia al salir, probar mala red y Lighthouse móvil superior a 90.                                                                         |
| 22 · Datos y operación   | Revisar autorizaciones y finalidades, borrado o anonimización, retención, políticas y proveedores con responsable.                             | Probar retiro de consentimiento y borrado sin romper totales ni exponer notas.                                                                      |
| 23 · Entrega             | CI, Vercel y Supabase separados por entorno, respaldo y restauración, alertas, Sentry y analítica sin información personal.                    | Ensayo integral en staging, restauración, aprobación del piloto, publicación y medición de la beta.                                                 |

## Bitácora local del 20 de diciembre de 2026

| Fases | Evidencia y pendientes                                                                                                                                                                                                                                                                                                               |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0–1   | Proyecto Git independiente. El DOCX se conservó. Se consultaron las fotos y los datos públicos. Next.js, TypeScript, Tailwind y pruebas disponibles. La identidad visual usa componentes propios.                                                                                                                                    |
| 2–3   | PostgreSQL 17.12 local en Windows, seis migraciones en supabase/migrations, rol de ejecución restringido, Drizzle y permisos por transacción. Las pruebas cubren aislamiento, conflictos, cambios de horario, cancelación, ventas y comisión histórica. Aún falta repetir desde Supabase y auditar cada política con los tres roles. |
| 4     | Supabase Auth verificado en Windows. Registro, inicio y cierre de sesión, alta atómica de salón y permisos por rol. Pendientes la validación alojada, Google y el correo real.                                                                                                                                                       |
| 5     | Catálogo por salón implementado en local. Alta, edición, consulta previa, anticipos, vista previa privada, desactivación y reactivación.                                                                                                                                                                                             |
| 6     | Equipo local operativo con invitaciones, asignaciones, tarifas, comisiones, control de cupos y reactivación.                                                                                                                                                                                                                         |
| 7     | Turnos por profesional, pausas semanales, días libres y vacaciones o ausencias puntuales. Las reservas y reprogramaciones respetan los bloqueos.                                                                                                                                                                                     |
| 8–9   | Cupos por tramo, página configurable por salón, galería y consulta previa disponibles en local.                                                                                                                                                                                                                                      |
| 10–12 | Reservas con consentimiento, agenda por día, actualización por eventos, alta manual y fichas restringidas. Pendiente validar protección y Realtime alojados.                                                                                                                                                                         |
| 13–15 | Trabajador local, firmas, reintentos, canales simulados y autogestión por enlace. Pendientes los proveedores y el programador de nube.                                                                                                                                                                                               |
| 16–17 | Inventario, ventas de varios productos, pagos mixtos, comisiones y cierre diario conciliado en local.                                                                                                                                                                                                                                |
| 18    | Límites de Gratis, Pro, Plus y prueba única aplicados en equipo y reservas.                                                                                                                                                                                                                                                          |
| 19    | Suscripciones simuladas y adaptador de Wompi probado sin red. Pendiente validar con el comercio y en sandbox.                                                                                                                                                                                                                        |
| 20    | Reportes por periodo, recurrencia y comparación de inasistencia en local.                                                                                                                                                                                                                                                            |
| 21    | PWA de lectura, precios y prueba sin red. Pendiente piloto en teléfonos reales.                                                                                                                                                                                                                                                      |
| 22    | Retiro y eliminación de identificadores en local. Faltan aprobación y plazos definitivos.                                                                                                                                                                                                                                            |
| 23    | Ensayo local de operación. Staging, recuperación alojada, Sentry y beta pendientes.                                                                                                                                                                                                                                                  |

El recorrido de demo utiliza datos de prueba para validar las decisiones del producto. No se han enviado mensajes, creado recursos en la nube, cobrado dinero ni publicado el sitio.

## Fase 4 · Entrega local del 20 de diciembre de 2026

- Supabase cotizó USD 0 al mes, pero rechazó crear salonya-dev por el límite de dos proyectos gratuitos activos. Walter eligió mantener ambos disponibles y seguir localmente. No se cambió su estado, plan ni configuración.
- GoTrue de Supabase v2.200.0 se compiló para Windows con el ajuste del socket documentado en scripts/build-auth.ps1. Usa el esquema auth y un rol propio, con contraseñas generadas solo para este equipo. El correo se autoconfirma únicamente en desarrollo.
- /login y /registro gestionan la cuenta. El proxy refresca cookies. El servidor valida el usuario con getUser antes de consultar su membresía. /onboarding permite crear el salón o canjear una invitación. /agenda obtiene la identidad del servidor y aplica los permisos en cada acción, junto con RLS.
- La migración 20261220073202_identidad_salones.sql registra salón, propietario y suscripción gratuita en una sola transacción. Los nombres reservados y la unicidad se validan en PostgreSQL. Se admite una membresía activa por cuenta. El seed se limitó a los pilotos para mantener vacíos los negocios nuevos.
- Se adelantó una parte de la fase 6 para probar los roles de recepción y profesional con usuarios reales del servicio local. El propietario genera códigos de uso único, válidos 24 horas. Se guarda el resumen criptográfico y el rol se fija en la base. Quedan pendientes invitaciones por correo, asignación de servicios y administración completa de miembros.
- Verificación local con Playwright en 360 y 1440 px y tres identidades de prueba. Se comprobó la persistencia al recargar, la salida, los enlaces directos restringidos y el acceso a la demo. Pruebas SQL con el rol de ejecución cubren altas simultáneas, dos salones, colisiones, reutilización de código, cambio de permisos y desactivación.
- Para validar en nube hacen falta un cupo independiente, pruebas del rol restringido con el pooler, redirecciones autorizadas, verificación del correo y un cliente OAuth de Google. La integración Google queda desactivada hasta entonces. CI remota pendiente.

## Fase 5 · Catálogo por salón en local

1. Se reprodujo la falta de alta de servicios con pruebas del modelo y del rol de ejecución. La migración `20261220074546_catalogo_servicios.sql` añade permisos de alta para propiedad, validaciones, revisión, orden, descripción, foto y publicación privada por defecto. Se mantienen RLS forzada y las claves por salón. El seed habilita solo la ficha de Divinas y evita asignar el equipo a los servicios nuevos al reiniciar.
2. En **Servicios** la propiedad crea, personaliza, desactiva y reactiva. La búsqueda y los filtros incluyen inactivos. La vista previa es privada y solo incluye activos. El servidor genera el identificador y verifica cuenta, pertenencia y rol en cada escritura. La revisión evita sobrescribir una edición más reciente.
3. Los cambios y las reservas comparten el bloqueo transaccional por salón. La API rechaza importes del cliente. La base rechaza versiones obsoletas y servicios inactivos. Las citas conservan los datos y comisiones del momento de reserva. Con consulta, anticipo o falta de profesional, la ficha local dirige la visita a consulta sin reservar cupo ni cobrar.
4. Las miniaturas se procesan en el servidor con Sharp y se almacenan como WebP en PostgreSQL para la prueba local. Antes de escalar, evaluar almacenamiento por salón y carga bajo demanda. Los demás salones siguen sin página pública. El despliegue y la comprobación con proveedores continúan pendientes.
5. Se probaron permisos de propiedad, recepción y profesional, dos catálogos independientes, rechazo de precios enviados por el cliente, ediciones simultáneas con revisión anterior, conservación del historial y el recorrido de una cuenta temporal en Playwright. Capturas del panel y el editor en 360 y 1440 px en `.local/`.

## Fase 6 · Equipo y tarifas en local

1. La migración `20261220080153_equipo_tarifas.sql` aplica el máximo de la suscripción. Walter confirmó cuatro cuentas activas en el plan gratuito, incluidas propiedad y recepción. Los códigos pendientes caducan en 24 horas y no reservan cupo. Se permite el alta en suscripciones activas, de prueba y en gracia. Los límites provisionales de los planes se documentan en la fase 18.
2. Se reprodujo el exceso de cupo con dos conexiones. La aceptación y la reactivación ahora comprueban el límite bajo bloqueo por salón y validan la identidad. Se conserva una sola membresía activa por cuenta. El seed retiró del recuento la antigua identidad ficticia de propiedad de Divinas. La cuenta verificada de la demo permanece activa.
3. La propiedad puede consultar y revocar invitaciones, editar integrantes, asignar y retirar servicios, fijar tarifas y comisiones, desactivar y reactivar. Se impide desactivar a una profesional con citas confirmadas pendientes. La migración `20261220144036_permisos_equipo.sql` retira el permiso de edición directa de integrantes y devuelve un identificador de invitación para ocultar códigos revocados.
4. Las asignaciones se guardan juntas con control de versión. Retirar una conserva las referencias históricas. Los precios se almacenan en pesos enteros y las comisiones en puntos básicos. La tarifa particular y la comisión por servicio tienen prioridad sobre los valores base. La ficha muestra el mínimo, determina la profesional elegible por tramo y confirma importes antes de reservar. PostgreSQL recalcula los valores y los conserva en cita y venta.
5. Las pruebas locales cubren el último cupo entre dos altas y entre una reactivación y un alta, el rechazo de cambios ajenos, invitaciones revocadas, comisiones históricas y reserva por profesional. La interfaz se revisó en 360 y 1440 px. Las invitaciones siguen siendo manuales por código. El despliegue, el correo real y las pruebas de Supabase alojado quedan pendientes.

Validación final local de la fase 6 con 9 pruebas unitarias, 12 de base y 6 de navegador aprobadas. También pasaron ESLint, TypeScript, comprobación de formato y compilación. Se comprobó con dos profesionales del mismo salón que la segunda no podía consultar agenda, ventas ni asignaciones de la primera.

## Fase 7 · Jornadas y ausencias en local

1. Se reprodujo la limitación del editor anterior. Cada escritura reemplazaba la jornada entera por un turno. La migración `20261220144759_jornadas_ausencias.sql` conserva los intervalos existentes y añade pausas por turno, tipo de ausencia, día completo y revisión por profesional. Se revocó el acceso a los escritores anteriores. El seed no restaura los días de un calendario vaciado deliberadamente.
2. Propiedad administra varios turnos por día y puede copiar una jornada a otros días. Las pausas de almuerzo y descanso se guardan dentro del turno semanal. Los turnos no atraviesan la medianoche. Cada servicio debe caber completo en un turno, sin cruzar pausas ni bloqueos. La profesional consulta su propia jornada sin permisos de edición.
3. Las vacaciones incluyen el último día seleccionado. Los permisos por horas y días se convierten de America/Bogota a rangos de instantes con fin exclusivo. Al modificar o retirar una ausencia no se alteran los turnos semanales. No se guardan explicaciones personales de las ausencias.
4. Horarios, reservas y reprogramaciones usan la misma comprobación de disponibilidad. La escritura se serializa por salón y se rechaza si la revisión cambió. Ante una cita confirmada incompatible se revierte la operación completa. Las pruebas en PostgreSQL incluyen domingo, dos turnos, descanso, almuerzo, fin exacto, cambio de fecha UTC, dos profesionales y una reserva simultánea con un bloqueo.

Validación local de la fase 7 con 11 pruebas unitarias, 16 de base de datos y 6 de navegador aprobadas. Pasaron ESLint, TypeScript, formato y compilación. Se revisaron las capturas de jornadas, turnos y vacaciones en 360 y 1440 px. En una instancia aislada sin conexión a PostgreSQL la ficha mostró el aviso y deshabilitó la selección de servicios. No se modificaron horarios comerciales reales ni se desplegó en nube.

## Fases 8 a 15 · Entrega local

### 8 · Disponibilidad

La migración `20261220145955_disponibilidad_publicacion.sql` valida la selección y la revisión de cada servicio antes de calcular opciones. Se probaron el orden inverso, las duraciones diferentes, el último comienzo válido, un bloqueo intermedio y la asignación automática. Se rechazan duplicados. La reserva vuelve a comprobar los tramos al escribir.

### 9 · Página por salón

Cada negocio nuevo nace privado. Propiedad controla la ficha local desde Servicios. La página pública muestra datos editoriales, catálogo, fotos disponibles, horarios y mapa. Divinas mantiene la página de referencia y el contacto temporal de la demo se usa exclusivamente para borradores de prueba. El recorrido de navegador comprueba el slug de un segundo salón, la búsqueda sin tildes, la selección por teclado y la ausencia de la marca del piloto en esa ficha.

### 10 · Reserva

La migración `20261220150207_reservas_agenda_clientas.sql` conserva la transacción, los precios históricos, la exclusión de tramos y la idempotencia. Se normaliza el celular colombiano y se separan las versiones de autorización para agendar y recibir avisos. Solo se conserva el correo opcional si hay permiso. En local se admiten doce intentos por minuto y por salón desde el equipo o por miembro en el alta manual. El origen y el host deben coincidir. Antes de abrir a internet falta establecer el origen real mediante un proxy de confianza y probar [Turnstile](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) con el dominio permitido. La comprobación de servidor está preparada y desactivada en las pruebas locales.

### 11 · Agenda

Las consultas usan el día de Cali. Propiedad y recepción filtran por profesional y registran visitas directas aunque la ficha esté oculta. Los nombres buscados se filtran en memoria. Cada profesional ve su propio día. PostgreSQL notifica cambios sin datos personales y el servidor compara la agenda autorizada por sesión antes de emitir una señal SSE. La interfaz vuelve a consultar con sesión y permisos. Se mantiene una consulta periódica de respaldo si se pierde la conexión. El ensayo alojado de Supabase Realtime queda pendiente.

### 12 · Clientas

El directorio admite nombre o teléfono e historial por clienta. Se distinguen preferencias de uso general y datos sensibles. Las notas requieren rol de propiedad y permiso activo incluso en consultas directas. Al revocarlo se eliminan las notas y se conserva la revocación. Retirar el permiso de avisos desactiva recordatorios y retira el correo de respaldo. No se concede marketing.

### 13 · Cola y programador

La migración `20261220150540_cola_canales_autogestion.sql` añade el rol restringido de trabajador. Solo las visitas con permiso generan confirmación y avisos a 24 y 2 horas si aún corresponde. Las tomas usan bloqueo de filas con SKIP LOCKED y un identificador temporal de 90 segundos. Una toma vencida se recupera y la anterior ya no puede completar el aviso. Antes de finalizar se vuelve a comprobar la visita. Los fallos se reintentan al minuto y dos minutos después. Los avisos de WhatsApp agotados dan paso al correo si existe.

La simulación se ejecuta con `npm run reminders:local`. El programador local exige firma, ventana de cinco minutos e identificador único. El PostgreSQL integrado carece de pg_cron, pg_net y Vault. Se preparó un [script opcional](supabase/optional/recordatorios-dev.sql) para un proyecto futuro, siguiendo la [guía de programación de Supabase](https://supabase.com/docs/guides/functions/schedule-functions). Requiere un receptor HTTPS independiente configurado para desarrollo, secretos propios en Vault y prueba de la firma sobre el cuerpo enviado por pg_net. No se ejecutó en la nube.

### 14 · Canales simulados

Walter eligió simulación local. Se construyen solicitudes de [WhatsApp Cloud API](https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-message-templates/) y [Resend](https://resend.com/docs/api-reference/emails/send-email) sin transportarlas. Las plantillas propuestas son `salonya_confirmation`, `salonya_h24` y `salonya_h2`, con salón, fecha y botones de asistencia y solicitud de cambio. La migración `20261220151209_respuestas_avisos.sql` vincula cada respuesta con el aviso y el teléfono de destino. El botón registra la intención en la agenda. Mover una visita requiere el enlace privado.

Los webhooks de prueba en `/api/webhooks/whatsapp` y `/api/webhooks/resend` validan firmas y deduplican identificadores. Antes de activar envíos se necesita verificar dominio y remitente, aprobar plantillas, definir versión y número de Meta, montar el transporte autorizado, vincular estados del proveedor con cada entrega y probar respuestas, fallos y reintentos en sandbox. No introducir credenciales en el repositorio ni el chat.

### 15 · Autogestión

La URL contiene un token aleatorio en el fragmento. La aplicación lo remite en el cuerpo de la petición y almacena solo su hash. El acceso vence al inicio de la visita y depende del salón y del estado de la cita. Propiedad o recepción pueden rotarlo o revocarlo. Un solo cambio conserva profesionales, tramos y valores históricos. Si falla, se conserva la visita anterior. Reprogramar reconstruye la cola según el consentimiento y cancelar invalida toda toma pendiente. Se probó el caso particular del slug reservado del piloto.

### Validación de las fases 8 a 15

Pasaron 14 pruebas unitarias, 26 de PostgreSQL y 10 de navegador. Pasaron ESLint, TypeScript, la verificación de formato y la compilación de Next.js. Las pruebas se ejecutaron con PostgreSQL y Supabase Auth locales. Se revisaron las capturas de la página de Divinas, la ficha de clienta y la autogestión en 360 y 1440 px. Una instancia aislada de la compilación sin acceso a PostgreSQL mostró el aviso de desconexión y deshabilitó los 13 servicios del piloto.

Se reprodujo un 404 al gestionar una visita de Divinas. La ruta de gestión ahora permite el piloto mientras su nombre sigue reservado en el registro. Dos sesiones independientes comprobaron alta y cancelación sin recargar. También se verificaron la rotación del enlace, la edición y revocación de permisos, la recuperación de un bloqueo vencido, las firmas inválidas y la repetición de solicitudes. El comando local de recordatorios respondió con la cola vacía. Las pruebas con avisos pendientes se hicieron con un salón transitorio aislado. No hubo entregas externas.

## Fase 16 · Productos, inventario y pagos

La migración `20261220153431_productos_ventas.sql` permite a propiedad crear, editar, desactivar y reactivar productos. El stock se modifica con control de versión. Propiedad y recepción pueden registrar una venta por cita atendida y añadir varios productos en cantidades enteras. La aplicación valida la entrada y PostgreSQL comprueba pertenencia, estado, versiones, cantidades, tarifas y existencias. Los pagos pueden combinar efectivo, Nequi, tarjeta y transferencia y deben sumar el importe exacto. La actualización de stock, los valores históricos, las líneas y los pagos se confirman juntos. Si una línea falla se conserva el estado anterior.

La venta conserva los nombres de servicio, producto y profesional. Las ventas previas se completaron con los nombres de servicio guardados en la cita y los nombres disponibles de producto y profesional al migrar. No hay cargo bancario, impresora fiscal ni facturación electrónica.

## Fase 17 · Comisiones y cierre diario

La migración `20261220194220_cierre_diario.sql` separa el cálculo de ventas por línea de la suma de pagos. Así una venta con dos medios no duplica la comisión. El porcentaje de la reserva se copia al cobrar, se redondea al peso por línea y los productos mantienen comisión cero. La fecha de caja se determina al registrar el pago en America/Bogota. No depende de la fecha de la cita.

Propiedad o recepción pueden conciliar hoy o una fecha anterior. Cada medio debe coincidir por separado. El cierre guarda resumen, conteo, integrante y hora. Comparte bloqueo por negocio con las ventas. Un segundo cierre o una nueva venta para el día cerrado se rechazan, también desde las funciones de la demo anterior. En esta versión el cierre es definitivo. El historial se consulta desde Caja y está aislado por salón mediante RLS.

## Fase 18 · Derechos por plan

La migración `20261220194557_derechos_planes.sql` contiene los límites provisionales confirmados por Walter. La interfaz usa los datos de PostgreSQL. Gratis incluye cuatro cuentas y cien visitas mensuales. Pro admite diez y quinientas. Plus no tiene tope de cuentas ni de citas. Se puede activar una sola prueba Pro de 14 días por salón desde Gratis. La simulación de cambio de plan requiere propiedad y la instalación local. Falta acordar precios y condiciones comerciales con el piloto.

Los cupos de equipo incluyen todos los roles activos. Los cambios manuales a un plan inferior requieren que el equipo quepa en él. Al vencer la prueba vuelven los límites gratuitos sin expulsar miembros ni borrar registros. Si se supera un límite se bloquean nuevas altas de ese tipo. Los estados de mora, cancelación y gracia vencida impiden nuevas altas y reservas. El contador mensual considera visitas por fecha local, incluidas atendidas e inasistencias. Se excluyen canceladas. Mover dentro del mes conserva el cupo y cambiar de mes exige uno libre en destino. La escritura comprueba el límite bajo el bloqueo del salón después de reconocer reintentos.

### Validación y mantenimiento de GitHub Actions

Se reprodujeron en una copia limpia de Windows los 89 archivos con saltos CRLF y los fallos de apagado sin directorio de datos. `.gitattributes` conserva LF. El flujo usa las acciones v6 y comprueba si se intentó arrancar cada servicio antes de detenerlo. Los scripts también admiten una instalación vacía. Al superar ese paso apareció la ausencia de Get-FileHash en el ejecutor. El instalador de Auth verifica los mismos SHA-256 con .NET. La [ejecución de la corrección](https://github.com/LicWalter/Divinas-Salon/actions/runs/50644758578) pasó en Windows.

Se ensayaron pagos insuficientes, inventario simultáneo, ventas duplicadas, cierre concurrente, cambios de comisión, cruce de salón, dos solicitudes para la última reserva, traslado hacia un mes lleno y expiración de la prueba. El recorrido de navegador usa un salón temporal propio para probar el cierre sin modificar la caja del piloto.

El recorrido local de las fases 16 a 18 pasó con 16 pruebas unitarias, 30 de PostgreSQL y 11 de navegador. También pasaron ESLint, TypeScript, Prettier y la compilación. Se revisaron las capturas a 360 y 1440 px. En la ejecución remota posterior, al editar un servicio se escribió el precio en el nombre por un cambio tardío de foco. El editor enfoca el nombre al montar el formulario y la prueba comprueba los dos campos por separado antes y después de guardar.

## Fase 19 · Suscripción mensual del salón

1. **Condiciones de la simulación.** Walter confirmó Pro a $49.900 y Plus a $89.900 COP al mes y tres días de gracia. Se mantienen Gratis, la prueba única y los cupos de la fase 18. El cambio de plan inicia un mes sin prorrateo. Se conserva el aniversario en hora de Cali. Los reintentos se programan cada 24 horas dentro de las 72 horas de gracia. Estas reglas de simulación quedan pendientes de validación comercial.
2. **Persistencia y acceso.** La migración `20261220200804_suscripciones_locales.sql` retira la activación directa de planes pagos. Propiedad inicia una orden con una revisión vigente. Un bloqueo por salón, una sola orden pendiente y la unicidad de la aprobación por ciclo protegen los reintentos. La aplicación vincula referencia, transacción, monto y moneda antes de modificar derechos. Solo el rol de trabajo confirma resultados. Las suscripciones no generan ventas, comisiones ni movimientos de caja.
3. **Operación.** La pantalla Planes muestra precio, consumo, vencimiento y últimos intentos. Un alta o cambio rechazado mantiene el plan anterior. Una renovación fallida activa la gracia. Al vencer se suspenden nuevas altas y reservas hasta regularizar el pago o volver a Gratis. La cancelación programada conserva el acceso hasta el final del periodo. El proceso firmado se ejecuta con `npm run subscriptions:local`.
4. **Proveedor.** Se eligió Wompi Colombia para preparar la integración. Se revisaron recurrencia, tokenización, tarifas y requisitos publicados. La [guía de integración](docs/WOMPI.md) enlaza las fuentes y detalla las validaciones pendientes. El simulador solo acepta eventos locales firmados. El adaptador para fuentes y transacciones de sandbox se prueba con transporte ficticio. No se configuraron llaves, pagos ni envíos.
5. **Verificación local.** Pasaron 19 pruebas unitarias, 33 de PostgreSQL y 11 de navegador, junto con formato, lint, TypeScript y compilación. Se probaron concurrencia, aislamiento entre salones, resolución de pendientes, firmas alteradas, discrepancias de importes y referencias, duplicados, fallos y recuperación. Se revisaron las capturas a 360 y 1440 px. La validación con Wompi en sandbox permanece pendiente.

## Fase 20 · Reportes

La función de propiedad `salon.report_period` suma ventas por fecha local de caja y redondea cada comisión histórica por línea. Las visitas son por fecha en Cali. Una clienta recurrente tiene dos o más visitas atendidas en el intervalo elegido. La inasistencia divide ausencias entre atendidas y ausencias, excluyendo canceladas y pendientes. Se compara con los días inmediatamente anteriores de la misma duración. Una tasa actual de hasta el 70 % de la anterior cumple la meta de reducción relativa. Si faltan resultados o la tasa inicial es cero, no se afirma mejora. Falta medir con el piloto.

## Fase 21 · Experiencia móvil

Para una sola navegación con respaldo de lectura se eligió un service worker nativo. Serwist añadiría otra integración de compilación para unas reglas que no requieren precargar activos ni almacenar páginas privadas. El manifiesto abre la agenda. La pestaña conserva solo horas, estados y una marca de usuario, salón y rol. Se invalida al salir, cambiar de cuenta, pasar ocho horas o llegar la medianoche local. No hay escritura sin red. La instalación desde cero requiere conexión.

Se probó la recarga sin conexión y el cierre de sesión con Chromium. Se revisó Reportes a 360 y 1440 px. Lighthouse móvil 12.8.2 sobre la compilación local dio 97 de rendimiento y 100 de accesibilidad en `/precios`, y 91 y 96 en `/divinas-salon`. Son mediciones de laboratorio de las páginas públicas.

## Fase 22 · Privacidad

La función `salon.anonymize` exige propiedad, rechaza citas confirmadas y revoca permisos, avisos y enlaces. Elimina contacto, preferencias y notas. Se conservan relaciones internas, fechas, ventas y comisiones. Se probaron permisos de recepción, aislamiento entre salones y conservación de totales. El aviso en `/precios/privacidad` es un borrador. Quedan pendientes revisión de finalidades, responsable, conservación y acuerdos con proveedores.

## Fase 23 · Ensayo local

Se verificó la restauración temporal de las filas de 24 tablas de `salon`. El ensayo forma parte del flujo de CI. La sonda de salud consulta PostgreSQL y genera alertas locales. La instrumentación registra tipo de error y fecha sin enviar la petición ni sus datos a terceros. Se validaron 21 pruebas unitarias, 34 de PostgreSQL y 11 de navegador, formato, lint, compilación y tipos.

**Pendiente antes de publicar** — Seguir la [lista de salida a beta](docs/BETA.md). Walter autorizó pruebas locales y GitHub, sin activar proveedores ni publicar la beta. Faltan los entornos separados de Vercel y Supabase, la restauración integral, la configuración externa de alertas y Sentry, la aprobación del salón y la medición de la beta.

## Antes de conectar el negocio

1. Preguntar a la administración qué usa hoy, cuánto paga, dónde pierde citas y quién mantiene la agenda. Confirmar permiso de marca y licencias de fotos. Solicitar catálogo y WhatsApp vigentes.
2. Probar una visita con dos profesionales y registrar cómo se reparten comisiones sobre descuentos, productos y anticipos. Definir cómo manejar cancelaciones y reembolsos. Confirmar horarios individuales y cambios permitidos.
3. Definir nombre, dominio, responsable de datos y condiciones comerciales. Decidir entre número propio o compartido en Meta y validar requisitos de formalización con el asesor del negocio.
4. Seleccionar un Supabase exclusivo para desarrollo, configurar Auth, migrar desde cero y repetir los ensayos de aislamiento. Configurar secretos exclusivamente en el entorno. Cambiar a datos reales solo con autorización y una agenda oficial definida.

Quedan fuera del primer MVP inventario avanzado, facturación electrónica para clientas, varias sedes, fidelización, tiempos de reposo y sincronización con Google Calendar.
