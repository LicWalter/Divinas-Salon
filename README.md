# SalonYa · Divinas Salon

Aplicación independiente de reservas, agenda y caja para salones colombianos. Divinas Salon, en Cali, es el piloto propuesto por Walter. La demo funciona en el equipo local y utiliza profesionales, horarios individuales y comisiones de ejemplo.

[Ver salón](http://127.0.0.1:3017/divinas-salon) · [Crear cuenta](http://127.0.0.1:3017/registro) · [Entrar](http://127.0.0.1:3017/login) · [Abrir panel](http://127.0.0.1:3017/agenda) · [Plan](PLAN-IMPLEMENTACION.md) · [Guía de trabajo](AGENTS.md)

## Inicio rápido en este equipo

El entorno comprobado usa Windows x64, Node 26.13.1, npm 11.20.0 y PostgreSQL 17.12 local. Desde la carpeta del proyecto, una vez instaladas las dependencias, basta con ejecutar:

```powershell
npm run demo
```

En una copia nueva ejecuta primero `npm ci`. La primera ejecución de `npm run demo` descarga Go 1.27.5 y el código de [Supabase Auth v2.200.0](https://github.com/supabase/auth/releases/tag/v2.200.0), verifica sus sumas SHA-256 y compila en `.local/`. Puede tardar varios minutos y requiere conexión. El script de Windows usa un socket estándar en lugar de SO_REUSEPORT de Unix. El binario es para desarrollo local. Si vas a reinstalar en Windows, detén Next y usa `npm run db:stop` antes de reemplazar los binarios. El script de la demo prepara PostgreSQL en el puerto 55437, Supabase Auth en el 55438 y Next en el 3017. Solo escucha en el equipo local. No requiere Docker ni credenciales de nube. Con Ctrl+C se detiene Next. Detén primero Auth con `npm run auth:stop` y después la base con `npm run db:stop`. El directorio `.local/` conserva el clúster y los secretos, queda excluido de Git y no se debe compartir.

Si ya está abierto el servidor, entra por los enlaces de arriba. Cuando la base está fuera de servicio se conserva una copia estática del catálogo, sin horarios disponibles.

## Cuentas y roles

1. Abre [Registro](http://127.0.0.1:3017/registro). Usa un correo ficticio único y una contraseña de prueba de al menos diez caracteres. En local Auth confirma automáticamente el correo, sin comprobar que controlas el buzón. Nunca reutilices una clave personal.
2. Escribe tu nombre y el del salón. El identificador se genera automáticamente y puedes ajustarlo. La cuenta queda como propietaria de un salón vacío en el plan gratuito. El identificador queda reservado y la página aún no se publica.
3. En **Equipo**, elige **Recepción** o **Profesional** y pulsa **Generar código**. Cópialo en ese momento. Permite un solo ingreso durante 24 horas y no se envía por correo. Usa otra sesión del navegador para crear una segunda cuenta. Pulsa **Tengo un código de equipo** e introduce tu nombre y el código. Cada cuenta admite una membresía activa en esta versión.
4. **Propiedad** administra servicios, equipo, agenda, clientas, inventario, caja y planes. **Recepción** opera agenda, clientas y caja. **Profesional** solo ve sus propios tramos y el acumulado de sus comisiones. Selecciona **Cerrar sesión** para salir.
5. Para probar el salón precargado, ve a [Entrar](http://127.0.0.1:3017/login) y elige **Explorar demo de Divinas**. Es una cuenta de prueba local compartida, sin emisión de códigos. Los salones nuevos no reciben sus datos.

## Gestionar el equipo

Con una cuenta de propiedad, abre [Equipo](http://127.0.0.1:3017/agenda?tab=Equipo). En una instalación existente ejecuta `npm run db:local` y `npm run auth:local` antes de entrar. Divinas permite practicar con tres profesionales ficticias. Para probar invitaciones, usa un salón nuevo.

1. **Invita y revisa los cupos.** El plan gratuito admite cuatro cuentas activas en total. Propiedad, recepción y profesionales cuentan por igual. Las invitaciones pendientes no ocupan cupo. Se puede revocar un código sin usar y el último lugar se adjudica al aceptar o reactivar una cuenta. Si alguien acaba de aceptar, recarga Equipo.
2. **Configura cada profesional.** Pulsa **Editar**, cambia el nombre y define su comisión base. Busca por servicio o categoría y marca lo que realiza. Para dejar de ofrecer un servicio con esa persona, desmárcalo y guarda. Quitar una asignación conserva los datos de las citas anteriores.
3. **Personaliza los importes.** Escribe la tarifa en pesos enteros y la comisión con hasta dos decimales. Los campos vacíos siguen el precio del catálogo y la comisión base. Un 0 % explícito elimina la comisión de esa línea. Una tarifa de $72.000 al 42,50 % genera $30.600 de comisión. El anticipo debe caber en cada tarifa.
4. **Activa la disponibilidad.** En **Jornada y bloqueos** añade la entrada y la salida de cada día que trabaje. Una cuenta nueva empieza sin horarios. Si las tarifas varían, la ficha de Divinas muestra el precio mínimo con «Desde». Incluso al elegir **Cualquier profesional**, el resumen indica el nombre y el precio por servicio antes de confirmar.
5. **Gestiona el acceso.** Desactiva recepción o profesionales para retirar su acceso y liberar un cupo. Primero resuelve las citas confirmadas pendientes de esa persona. Para su regreso usa **Reactivar**. Recuperará sus asignaciones si hay cupo y no pertenece a otro salón. La cuenta de propiedad queda protegida.

## Configurar jornadas, descansos y vacaciones

Con el rol de **Propiedad** entra en [Equipo](http://127.0.0.1:3017/agenda?tab=Equipo) y despliega **Jornada y bloqueos** en la tarjeta de la profesional. Si ya tenías la aplicación instalada, ejecuta `npm run db:local` para aplicar la migración antes de entrar. Las fechas y horas corresponden a Cali. La profesional puede consultar su propio horario desde **Mi agenda**.

1. **Jornada semanal.** Pulsa **Editar** en el día deseado. Con **Añadir turno** crea, por ejemplo, un turno de 08:00 a 12:00 y otro de 14:00 a 18:00. Los espacios entre turnos quedan libres de citas. Cada turno termina dentro del mismo día. Elimina todos los turnos de un día para dejarlo libre.
2. **Pausas recurrentes.** Dentro de un turno, pulsa **Almuerzo** o **Descanso** y define inicio y fin. Si usas un turno de 09:00 a 18:00 con almuerzo de 12:00 a 13:00, un servicio puede terminar a las 12:00 o empezar a las 13:00. Ningún servicio puede atravesar la pausa ni repartirse entre dos turnos.
3. **Repetir la jornada.** Marca los otros días que deben tener esos mismos turnos y pausas. **Guardar jornada** sustituye el contenido de los días seleccionados en una operación. Si alguno entra en conflicto con una cita confirmada, se conserva la semana anterior.
4. **Excepciones por fecha.** Pulsa **Añadir ausencia**. Las vacaciones incluyen el primer y el último día de Cali. Para una sola fecha, elige la misma en ambos campos. Una ausencia admite días completos o un intervalo de horas, incluso entre dos fechas. Para modificar el almuerzo o el descanso de una sola fecha puedes añadir un bloqueo puntual. Este bloqueo se suma a las pausas semanales.
5. **Cambios y regreso.** Puedes editar o eliminar los bloqueos vigentes o futuros. Cuando terminan, la jornada semanal vuelve a regir automáticamente. Si dos sesiones editan a la vez, recarga antes de repetir el cambio. Si hay una cita incompatible, resuélvela en la agenda o elige otro horario.

## Administrar el catálogo

Entra con el rol **Propiedad** y abre [Servicios](http://127.0.0.1:3017/agenda?tab=Servicios). Si actualizas una copia existente, ejecuta `npm run db:local` para aplicar las migraciones. La demo de Divinas comparte los cambios entre sus usuarios locales. Para practicar en un catálogo vacío, registra un salón de prueba.

1. Pulsa **Nuevo servicio**. Escribe nombre y categoría. Puedes elegir una categoría existente o crear otra escribiéndola. El nombre debe ser único dentro de esa categoría en el salón, incluso si está inactivo. Usa **Orden en la lista** para mostrar primero los números menores. Los empates se ordenan por nombre.
2. Define el precio entero en COP entre 1 y 10.000.000 y la duración entre 5 y 720 minutos. Añade una descripción de hasta 240 caracteres y una foto propia opcional. Se aceptan JPG, PNG y WebP estáticos de hasta 800 KB y 16 megapíxeles. Se guarda una miniatura cuadrada de 288 px. Al quitar una foto personalizada del piloto vuelve la imagen de referencia, si existe.
3. Marca **Requiere consulta previa** cuando haga falta acordar condiciones. Deja el anticipo vacío o en cero si no aplica. Un anticipo positivo no puede superar el precio y obliga a consultar. Lo mismo ocurre si no hay profesional activo asignado. El formulario no procesa pagos ni envía mensajes.
4. Usa **Vista previa** para revisar los servicios activos. Los salones nuevos son privados. En Divinas puedes recargar la [ficha local](http://127.0.0.1:3017/divinas-salon#servicios) para ver los cambios. La asignación de profesionales se gestiona en Equipo.
5. Busca por nombre o filtra por categoría y estado. **Editar** permite cambiar los datos y **Desactivar** retira el servicio del catálogo sin borrar citas ni alterar importes históricos. Para recuperarlo, filtra por **Inactivos** y pulsa **Reactivar**. Si otra sesión editó el mismo servicio, recarga antes de volver a guardar.

## Reservas y agenda del salón

1. **Publica una ficha local.** En un salón nuevo, abre **Servicios → Página del salón**, escribe dirección y presentación, marca **Mostrar ficha local** y guarda. Abre el enlace que aparece. Las fotos de servicios alimentan la galería y las jornadas se muestran por día. El enlace del mapa abre una búsqueda externa. Para ocultar el catálogo vuelve a desmarcar la opción. Divinas conserva su ficha de referencia.
2. **Recibe una reserva.** Selecciona hasta diez servicios en orden. Elige profesional o deja que la agenda asigne a alguien disponible. Revisa horarios y tarifas antes de confirmar. La autorización para agendar es obligatoria. Los avisos son opcionales y permiten añadir un correo de respaldo. Usa solo datos ficticios.
3. **Gestiona el día.** En [Agenda](http://127.0.0.1:3017/agenda) filtra por día y profesional. Desde **Nueva cita**, propiedad y recepción pueden agendar servicios de reserva directa aunque el catálogo esté oculto. Para probar la actualización automática abre otra ventana con la ficha y reserva para la misma fecha. El panel espera a que cierres el diálogo o termines de escribir antes de refrescarse.
4. **Guarda el enlace privado.** Al confirmar, pulsa **Copiar enlace** o **Gestionar mi cita**. Se permite cambiar una vez la visita completa, con las mismas profesionales y precios. La cancelación libera todos los tramos. El enlace funciona en este equipo hasta el inicio de la visita. Para sustituirlo o anularlo, abre la cita en el panel y despliega **Enlace privado**. Guarda la nueva URL antes de salir. No la incluyas en capturas ni informes.
5. **Busca la ficha de una clienta.** En [Clientas](http://127.0.0.1:3017/agenda?tab=Clientas) filtra por nombre o celular, abre **Ver ficha** y consulta el historial. Propiedad guarda preferencias y, con autorización explícita, notas sobre tratamientos y precauciones. Al retirar el permiso y guardar se borran esas notas. Recepción y propiedad pueden revocar recordatorios. Ninguna de estas opciones autoriza marketing.

## Simular recordatorios y respuestas

Con la demo abierta y una reserva que tenga permiso para recibir avisos, ejecuta en otra terminal:

```powershell
npm run reminders:local
```

Se imprime el recuento de simulaciones, fallos y omisiones. El comando procesa hasta 25 avisos vencidos de la instalación local. Usa `npm run reminders:local -- --watch` para repetir cada minuto y Ctrl+C para terminar. Para ensayar el respaldo usa `npm run reminders:local -- --watch --fallo-whatsapp` con una cita nueva y correo ficticio. El segundo intento llega al minuto y el tercero dos minutos después. En el ciclo siguiente queda disponible el aviso por correo. No ejecutes el modo continuo durante las pruebas de base de datos.

El trabajador prepara solicitudes de WhatsApp y correo en memoria, sin transporte externo. Los estados simulados quedan diferenciados de una entrega real. El programador firma cada solicitud con una clave que `npm run db:local` genera en `.local/jobs.key`. Las rutas de prueba verifican la firma del cuerpo original y rechazan eventos duplicados o los reconocen sin repetir su efecto. Las pruebas de navegador usan claves de simulación derivadas en el equipo. Mantén vacías las variables de los proveedores para ejecutarlas.

Para una futura prueba autorizada, revisa [la configuración de desarrollo](supabase/optional/recordatorios-dev.sql) y las decisiones de las fases 13 y 14 en el plan. El SQL está separado de las migraciones. Las rutas actuales admiten solo la instalación local. Las variables opcionales de `.env.example` no activan envíos. Turnstile también queda desactivado por defecto. Su prueba con proveedor requiere ambas claves y un host permitido.

## Vender y cerrar la caja

Si actualizas una instalación existente ejecuta `npm run db:local` para aplicar las tres migraciones. Usa datos ficticios y preferiblemente un salón de prueba propio. Los cambios guardados en Divinas se comparten entre sesiones locales.

1. **Inventario.** En [Caja](http://127.0.0.1:3017/agenda?tab=Caja), propiedad puede usar **Nuevo producto** o **Editar**. Indica precio unitario en COP, unidades disponibles y si está activo. Desmarca **Disponible para vender** para retirarlo del cobro. Si cambian las existencias en otra sesión, actualiza antes de intentar guardar.
2. **Venta.** En [Agenda](http://127.0.0.1:3017/agenda), selecciona el día de la cita, pulsa **Marcar atendida** y luego **Registrar pago**. Introduce las cantidades de productos y elige un medio de pago o **Varios medios**. Puedes combinar efectivo, Nequi, transferencia y tarjeta. Confirma cuando el importe cuadre. Solo se registra la venta local, sin transacciones externas.
3. **Revisión.** Caja muestra el total de servicios y productos, el desglose de pagos, las comisiones por profesional y el detalle en **Ventas del día**. La venta se registra en el día de Cali en que la cobras. El inventario siempre muestra las cantidades actuales.
4. **Cierre.** Al terminar todas las ventas del día, pulsa **Cerrar caja**. Verifica cada medio, escribe el importe comprobado y marca la confirmación. Propiedad y recepción pueden cerrar. **El cierre es definitivo e impide registrar más ventas ese día.** Para consultar una fecha anterior, usa **Fecha en Cali** y **Consultar**.

## Probar planes sin cobros

Solo propiedad tiene acceso a [Planes](http://127.0.0.1:3017/agenda?tab=Planes). La vista permite revisar el consumo del mes actual y de los dos siguientes. Las condiciones son provisionales para las pruebas locales.

| Plan   | Cuentas activas | Visitas por mes | Mensualidad simulada |
| ------ | --------------: | --------------: | -------------------: |
| Gratis |               4 |             100 |                   $0 |
| Pro    |              10 |             500 |          $49.900 COP |
| Plus   |      Sin límite |      Sin límite |          $89.900 COP |

1. **Probar 14 días** habilita Pro una vez por salón desde Gratis. Al vencer la prueba vuelves a Gratis sin cargos.
2. Pulsa **Elegir Pro** o **Elegir Plus** y selecciona el resultado. **Pendiente** deja una orden abierta. **Resolver pendiente** permite aprobarla, rechazarla o anularla con la misma referencia. Solo una aprobación inicia el mes nuevo. Los cambios son inmediatos, sin prorrateo. Para bajar de Plus a Pro el equipo debe caber en el plan.
3. En **Simular renovación** elige **Rechazado**. El salón conserva acceso durante 72 horas. Usa **Simular fin de gracia** para comprobar el bloqueo de nuevas reservas y altas. **Reintentar pago** recupera el acceso si se aprueba. Durante la gracia o la mora puedes volver a Gratis.
4. **Cancelar renovación** conserva el acceso hasta el final del periodo. Antes de esa fecha puedes reactivar la renovación. **Simular fin del periodo** adelanta la vuelta a Gratis. Se conservan miembros y reservas existentes. Los límites vuelven a aplicarse a nuevas altas.
5. Revisa los últimos 12 intentos en el historial. Las operaciones cambian el estado del salón local y quedan fuera de Caja. Utiliza un salón de prueba.

Con la demo iniciada, ejecuta en otra terminal `npm run subscriptions:local` para procesar hasta 25 salones vencidos. Añade `-- --watch` para repetir cada minuto o `-- --fallo` para rechazar los cobros vencidos de esa ejecución. El proceso aprueba por defecto y reintenta fallos cada 24 horas dentro del periodo de gracia. Si lo detienes, las renovaciones esperan hasta la siguiente ejecución. Actualiza la vista tras procesar. Una orden pendiente requiere resolución desde el panel.

La demo no requiere claves de pago ni tarjetas. Consulta la [preparación para Wompi](docs/WOMPI.md) antes de conectar un entorno de pruebas.

Una visita con varios servicios ocupa un solo cupo en el mes de la cita. Se incluyen las reservas públicas y las registradas en recepción. Cancelar libera el cupo. Reprogramar a otro mes exige disponibilidad allí. Si el mes se llena, la ficha deja de ofrecer horarios de ese mes.

## Recorrido de cinco minutos

1. Abre el salón. Busca «uñas», revisa el carrusel y filtra por categorías. Selecciona **Cepillado y planchado** y **Builder gel**. Con los valores iniciales suman cuatro horas y $140.000 COP.
2. Pulsa **Continuar**, elige Laura para cabello y Diana para uñas. Busca un día con cuatro horas consecutivas libres. Usa exclusivamente los datos ficticios propuestos y acepta la simulación.
3. Confirma y abre la agenda con la cuenta de demo de Divinas. Conserva el enlace privado para reprogramar una vez o cancelar. El botón de WhatsApp abre un borrador de prueba y requiere envío manual.
4. En **Agenda** marca la visita como atendida y registra el pago. Puedes añadir varias unidades del champú de muestra. **Caja** presenta las ventas registradas hoy en Cali, el total por medio de pago y las comisiones. Con el ejemplo original, Laura recibe $16.000 y Diana $45.000. El producto de prueba no genera comisión. No se mueve dinero.
5. En **Equipo** revisa jornada, bloqueos y porcentajes. En **Servicios** modifica duración, precio o visibilidad. Los cambios persisten y pueden alterar los escenarios de prueba. **Clientas** muestra el historial de visitas con filtro.
6. Prueba **Peinado**. Al mezclarlo con otros servicios, la visita completa pasa a consulta previa por WhatsApp sin crear una cita. «Con anticipación» no determina una suma a pagar.

## WhatsApp y configuración

`.env.local` contiene el número temporal indicado por Walter como `WHATSAPP_NUMBER`, en formato 57 seguido del celular sin espacios ni signo +. Se incluye en el enlace visible al navegador. Evita usar un número privado al publicar. Si se omite, la página permite copiar el texto. Reinicia el servidor tras modificar el entorno.

No hace falta rellenar otras variables para la demo. Mantén vacías las variables de nube al usar la demo. En una futura instalación alojada, configura NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, APP_URL y DATABASE_URL del mismo proyecto, con un rol de ejecución restringido. Mantén MIGRATION_DATABASE_URL solo para migraciones. El acceso rápido de demo y las escrituras públicas de prueba se desactivan al configurar la nube. Nunca cargues el seed local allí.

Antes de activar Google hay que configurar [el proveedor en Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) y registrar el retorno del proveedor en Google Cloud. Autoriza APP_URL/auth/callback en Supabase. Solo entonces activa GOOGLE_AUTH_ENABLED=true. La aplicación intercambia el código de autorización en servidor y dirige a la agenda. El inicio de sesión con Google y la entrega de correo quedan pendientes de validación externa.

## Comandos

| npm                                        | Uso                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run demo`                             | Inicializar PostgreSQL, aplicar las migraciones, iniciar Supabase Auth y ejecutar Next.                                                                                                                                                                                                                          |
| `npm run db:local` / `npm run db:stop`     | Arrancar o detener el clúster privado de Windows. El seed de demostración es repetible.                                                                                                                                                                                                                          |
| `npm run auth:local` / `npm run auth:stop` | Compilar si hace falta, iniciar Auth y preparar la cuenta de demo, o detener el proceso local. Requiere PostgreSQL iniciado.                                                                                                                                                                                     |
| `npm run dev`                              | Iniciar solo Next en desarrollo.                                                                                                                                                                                                                                                                                 |
| `npm run lint` / `npm run typecheck`       | ESLint y comprobación TypeScript con tipos de rutas.                                                                                                                                                                                                                                                             |
| `npm test`                                 | Funciones puras, formatos y validación.                                                                                                                                                                                                                                                                          |
| `npm run test:db`                          | Integración en la base local activa. Usa un salón transitorio, dos conexiones y limpieza limitada a ese identificador.                                                                                                                                                                                           |
| `npm run test:e2e`                         | Playwright en 360 y 1440 px. Requiere la base y Auth activos, catálogo inicial y Chromium. Las identidades temporales de Playwright se limpian al terminar. Instalarlo una vez con `npx playwright install chromium` si falta. Genera capturas en `.local/` y deja visitas ficticias canceladas en el historial. |
| `npm run format` / `npm run format:check`  | Aplicar o verificar Prettier.                                                                                                                                                                                                                                                                                    |
| `npm run build` / `npm start`              | Compilar y servir el resultado localmente con el puerto 3017 libre.                                                                                                                                                                                                                                              |

## Alcance y límites

La fase 4 se probó con el servidor de Supabase Auth y PostgreSQL en Windows, únicamente en loopback. La cuenta de demo está disponible para cualquiera con acceso a la aplicación local. No abrir túneles ni registrar datos reales. El servidor verifica la identidad y vuelve a consultar la membresía en cada petición privada. Las sesiones y credenciales de desarrollo se guardan en el equipo.

No hay proyecto alojado de SalonYa. Se mantuvieron activos los dos proyectos existentes. Antes de compartir el entorno se requiere proyecto independiente con cupo, revisar permisos de funciones y migraciones en Supabase, probar pooler y Realtime, habilitar verificación de correo y desactivar el acceso rápido. La agenda local se actualiza con eventos del servidor. No hay entrega automática de recordatorios, pagos externos ni sincronización con AgendaPro. Consulta el [plan de implementación](PLAN-IMPLEMENTACION.md).

## Referencias

La [ficha del salón en AgendaPro](https://agendapro.com/site/co/divinas/369492) se usó para sede, horarios, valoración, fotografías y una selección del catálogo. El [directorio aportado](https://agendapro.com/mp/co/peinado-de-hombre-cali) indica que peinado requiere consulta previa. Datos de referencia consultados el 20 de diciembre de 2026, sujetos a cambios. Ver [inventario de imágenes](docs/FOTOS.md). Falta autorización para su publicación y confirmación del WhatsApp comercial, precios, reservas, anticipos y políticas.

## Reportes, agenda móvil y privacidad

- Con una cuenta propietaria abre [Reportes](http://127.0.0.1:3017/agenda?tab=Reportes) y elige hasta 366 días. Las ventas incluyen productos. Las comisiones por profesional corresponden a servicios. La comparación usa el intervalo anterior de la misma duración en Cali.
- Abre [Agenda](http://127.0.0.1:3017/agenda) en un navegador compatible. Desde su menú puedes instalar SalonYa. Con sesión iniciada en el día actual, espera el aviso de disponibilidad, desconecta la red y recarga la misma pestaña. Se muestran horas y estados de solo lectura. La copia caduca al cambiar el día o al cumplir ocho horas. **Cerrar sesión** la borra. No permite agendar sin red.
- En **Clientas → Ver ficha** puedes retirar avisos. Propiedad puede eliminar las notas sensibles al quitar el permiso y guardar. Para retirar los identificadores, resuelve las citas confirmadas, abre **Privacidad de la ficha**, verifica la solicitud y confirma **Anonimizar ficha**. Es irreversible. Prueba únicamente con registros ficticios.
- Consulta los [planes](http://127.0.0.1:3017/precios) y el [aviso de uso de datos](http://127.0.0.1:3017/precios/privacidad).

## Ensayo operativo local

Con PostgreSQL iniciado, `npm run restore:drill` exporta las tablas de `salon` a un archivo transitorio en `.local`, restaura sus filas en tablas temporales y compara el contenido completo. Elimina la copia al terminar. No recupera Auth, permisos, funciones ni archivos. No sustituye una copia de seguridad persistente. Úsalo solo con datos ficticios. Si el proceso se interrumpe verifica que no queden archivos `ensayo-*.json`.

Con la demo activa, `npm run health:local` comprueba Next y PostgreSQL, imprime estado y duración y devuelve un código de error si falla. Añade `-- --watch` para observar cada minuto. Los avisos aparecen en la terminal. Consulta la [lista de salida a beta](docs/BETA.md) antes de desplegar.
