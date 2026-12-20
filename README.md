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
4. **Propiedad** administra servicios, equipo, agenda, clientas y caja. **Recepción** opera agenda, clientas y caja. **Profesional** solo ve sus propios tramos y el acumulado de sus comisiones. Selecciona **Cerrar sesión** para salir.
5. Para probar el salón precargado, ve a [Entrar](http://127.0.0.1:3017/login) y elige **Explorar demo de Divinas**. Es una cuenta de prueba local compartida, sin emisión de códigos. Los salones nuevos no reciben sus datos.

## Administrar el catálogo

Entra con el rol **Propiedad** y abre [Servicios](http://127.0.0.1:3017/agenda?tab=Servicios). Si actualizas una copia existente, ejecuta `npm run db:local` para aplicar las migraciones. La demo de Divinas comparte los cambios entre sus usuarios locales. Para practicar en un catálogo vacío, registra un salón de prueba.

1. Pulsa **Nuevo servicio**. Escribe nombre y categoría. Puedes elegir una categoría existente o crear otra escribiéndola. El nombre debe ser único dentro de esa categoría en el salón, incluso si está inactivo. Usa **Orden en la lista** para mostrar primero los números menores. Los empates se ordenan por nombre.
2. Define el precio entero en COP entre 1 y 10.000.000 y la duración entre 5 y 720 minutos. Añade una descripción de hasta 240 caracteres y una foto propia opcional. Se aceptan JPG, PNG y WebP estáticos de hasta 800 KB y 16 megapíxeles. Se guarda una miniatura cuadrada de 288 px. Al quitar una foto personalizada del piloto vuelve la imagen de referencia, si existe.
3. Marca **Requiere consulta previa** cuando haga falta acordar condiciones. Deja el anticipo vacío o en cero si no aplica. Un anticipo positivo no puede superar el precio y obliga a consultar. Lo mismo ocurre si no hay profesional activo asignado. El formulario no procesa pagos ni envía mensajes.
4. Usa **Vista previa** para revisar los servicios activos. Los salones nuevos son privados. En Divinas puedes recargar la [ficha local](http://127.0.0.1:3017/divinas-salon#servicios) para ver los cambios. La asignación de profesionales se gestiona en la fase 6.
5. Busca por nombre o filtra por categoría y estado. **Editar** permite cambiar los datos y **Desactivar** retira el servicio del catálogo sin borrar citas ni alterar importes históricos. Para recuperarlo, filtra por **Inactivos** y pulsa **Reactivar**. Si otra sesión editó el mismo servicio, recarga antes de volver a guardar.

## Recorrido de cinco minutos

1. Abre el salón. Busca «uñas», revisa el carrusel y filtra por categorías. Selecciona **Cepillado y planchado** y **Builder gel**. Con los valores iniciales suman cuatro horas y $140.000 COP.
2. Pulsa **Continuar**, elige Laura para cabello y Diana para uñas. Busca un día con cuatro horas consecutivas libres. Usa exclusivamente los datos ficticios propuestos y acepta la simulación.
3. Confirma y abre la agenda con la cuenta de demo de Divinas. También puedes reprogramar una vez o cancelar en el cuadro de confirmación mientras siga abierto. El botón de WhatsApp abre un borrador de prueba y requiere envío manual.
4. En **Agenda** marca la visita como atendida y registra el pago. Puedes sumar una unidad del champú de muestra. **Caja** presenta las ventas registradas hoy en Cali, el total por medio de pago y las comisiones. Con el ejemplo original, Laura recibe $16.000 y Diana $45.000. El producto de prueba no genera comisión. No se mueve dinero.
5. En **Equipo** revisa jornada, bloqueos y porcentajes. En **Servicios** modifica duración, precio o visibilidad. Los cambios persisten y pueden alterar los escenarios de prueba. **Clientas** muestra el historial de visitas con filtro.
6. Prueba **Peinado**. Al mezclarlo con otros servicios, la visita completa pasa a consulta previa por WhatsApp sin crear una cita. «Con anticipación» no determina una suma a pagar.

## WhatsApp y configuración

`.env.local` contiene el número temporal indicado por Walter como `WHATSAPP_NUMBER`, en formato 57 seguido del celular sin espacios ni signo +. Se incluye en el enlace visible al navegador. Evita usar un número privado al publicar. Si se omite, la página permite copiar el texto. Reinicia el servidor tras modificar el entorno.

No hace falta rellenar otras variables para la demo. Mantén vacías las variables de nube al usar la demo. En una futura instalación alojada, configura NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, APP_URL y DATABASE_URL del mismo proyecto, con un rol de ejecución restringido. Mantén MIGRATION_DATABASE_URL solo para migraciones. El acceso rápido de demo y las escrituras públicas de prueba se desactivan al configurar la nube. Nunca cargues el seed local allí.

Antes de activar Google hay que configurar [el proveedor en Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) y registrar el retorno del proveedor en Google Cloud. Autoriza APP_URL/auth/callback en Supabase. Solo entonces activa GOOGLE_AUTH_ENABLED=true. La aplicación intercambia el código de autorización en servidor y dirige a la agenda. El inicio de sesión con Google y la entrega de correo quedan pendientes de validación externa.

## Comandos

| npm                                        | Uso                                                                                                                                                                                                                                                                                              |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run demo`                             | Inicializar PostgreSQL, aplicar las migraciones, iniciar Supabase Auth y ejecutar Next.                                                                                                                                                                                                          |
| `npm run db:local` / `npm run db:stop`     | Arrancar o detener el clúster privado de Windows. El seed de demostración es repetible.                                                                                                                                                                                                          |
| `npm run auth:local` / `npm run auth:stop` | Compilar si hace falta, iniciar Auth y preparar la cuenta de demo, o detener el proceso local. Requiere PostgreSQL iniciado.                                                                                                                                                                     |
| `npm run dev`                              | Iniciar solo Next en desarrollo.                                                                                                                                                                                                                                                                 |
| `npm run lint` / `npm run typecheck`       | ESLint y comprobación TypeScript con tipos de rutas.                                                                                                                                                                                                                                             |
| `npm test`                                 | Funciones puras, formatos y validación.                                                                                                                                                                                                                                                          |
| `npm run test:db`                          | Integración en la base local activa. Usa un salón transitorio, dos conexiones y limpieza limitada a ese identificador.                                                                                                                                                                           |
| `npm run test:e2e`                         | Playwright en 360 y 1440 px. Requiere la base y Auth activos, catálogo inicial y Chromium. Las identidades temporales de Playwright se limpian al terminar. Instalarlo una vez con `npx playwright install chromium` si falta. Genera capturas en `.local/` y deja una cita de prueba cancelada. |
| `npm run format` / `npm run format:check`  | Aplicar o verificar Prettier.                                                                                                                                                                                                                                                                    |
| `npm run build` / `npm start`              | Compilar y servir el resultado localmente con el puerto 3017 libre.                                                                                                                                                                                                                              |

## Alcance y límites

La fase 4 se probó con el servidor de Supabase Auth y PostgreSQL en Windows, únicamente en loopback. La cuenta de demo está disponible para cualquiera con acceso a la aplicación local. No abrir túneles ni registrar datos reales. El servidor verifica la identidad y vuelve a consultar la membresía en cada petición privada. Las sesiones y credenciales de desarrollo se guardan en el equipo.

No hay proyecto alojado de SalonYa. Se mantuvieron activos los dos proyectos existentes. Antes de compartir el entorno se requiere proyecto independiente con cupo, revisar permisos de funciones y migraciones en Supabase, probar pooler y Realtime, habilitar verificación de correo y desactivar el acceso rápido. La agenda se actualiza por consulta periódica. No hay entrega automática de recordatorios, pagos externos ni sincronización con AgendaPro. Consulta el [plan de implementación](PLAN-IMPLEMENTACION.md).

## Referencias

La [ficha del salón en AgendaPro](https://agendapro.com/site/co/divinas/369492) se usó para sede, horarios, valoración, fotografías y una selección del catálogo. El [directorio aportado](https://agendapro.com/mp/co/peinado-de-hombre-cali) indica que peinado requiere consulta previa. Datos de referencia consultados el 20 de diciembre de 2026, sujetos a cambios. Ver [inventario de imágenes](docs/FOTOS.md). Falta autorización para su publicación y confirmación del WhatsApp comercial, precios, reservas, anticipos y políticas.
