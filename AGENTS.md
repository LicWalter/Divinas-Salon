# Guía de trabajo de SalonYa

Aplica a toda esta carpeta. Lee primero [el plan](PLAN-IMPLEMENTACION.md) y [el README](README.md). El documento local de desarrollo de SalonYa v1.0 es la referencia funcional. Consérvalo intacto. TurnoYa es un proyecto independiente. No mezcles sus migraciones, conexiones, secretos, datos ni criterios de aceptación.

## Flujo de trabajo

1. Identifica la fase y comprueba sus dependencias. Separa los resultados en el entorno local de las validaciones con proveedores.
2. Reproduce el comportamiento con una prueba antes de corregirlo. Mantén los cambios de base en SQL incremental y acompáñalos de pruebas que usen el rol de ejecución.
3. Ejecuta `npm run lint`, `npm run typecheck`, `npm test`, `npm run format:check` y `npm run build`. Añade `npm run test:db` para datos y `npm run test:e2e` para experiencia de usuario. La base local debe estar activa con `npm run db:local`. Para Playwright inicia además `npm run auth:local`. Revisa las capturas en 360 y 1440 px.
4. Documenta decisiones y resultados en el plan, y cambios de instalación o uso en el README. Si una verificación no se pudo ejecutar, deja indicado qué falta. Usa npm con versiones directas exactas y conserva el lockfile.

## Código y rutas

- Next.js App Router y TypeScript estricto. Páginas en `src/app`, módulos en `src/features`, configuración en `src/config`, dinero y tiempo en `src/lib`, acceso a PostgreSQL en `src/server/db`. Usa el alias `@/`, componentes de servidor por defecto y componentes cliente para interacción.
- La demo vive en `/` y `/divinas-salon`. El panel local está en `/agenda`. Las consultas de horarios y operaciones públicas pasan por `/api/reservas`. Para generalizar la ruta, reserva los slugs estáticos y exige salón existente y publicado.
- Interfaz en español de Colombia, fechas de Cali, teclado y foco visibles, contraste suficiente, controles cómodos y movimiento reducido. Verifica mensajes de error, carga, ausencia de resultados y modo sin base.
- Tablas y columnas en inglés con snake_case. Funciones y componentes de producto en español cuando resulte natural. Comparte validaciones de entrada con Zod. Evita registrar datos de contacto, tokens o errores SQL en el cliente.

## Seguridad y dominio

- Supabase Auth local verifica las sesiones. El atajo de Divinas solo puede usar la identidad de demo local. Mantenerlo fuera de entornos compartidos y activar allí la verificación de correo. Validar sesión y pertenencia por petición. No confiar en un rol, negocio, precio o comisión enviados por el navegador.
- Usa `withPublic` o `withTenant` con el rol y los claims limitados a la transacción. El administrador local solo se usa para instalar migraciones y preparar o limpiar fixtures. El rol de la app no tiene BYPASSRLS. Migraciones en `supabase/migrations/` y fixtures en `supabase/seed.sql`. Nunca cargar el seed del piloto en producción.
- Habilitar y forzar RLS, verificar permisos mínimos y claves compuestas con business_id para cada nueva entidad del salón. Separar tablas globales. Fijar search_path en funciones con privilegios, revocar PUBLIC y probar dos salones. No reescribir SQL ya aplicado.
- Auth se configura en `src/server/auth`. Las cuentas pasan por `/registro`, `/login` y `/onboarding`. Usa `acceso` en operaciones privadas y consulta la membresía activa. El panel no admite identidades fijas ni roles de metadatos editables. La cuenta se une por un código de un solo uso o crea su salón. Mantén en sincronía las rutas reservadas de TypeScript y PostgreSQL.
- Cada servicio ocupa un tramo [inicio, fin) por profesional. Validar asignación, jornada, bloqueo, duración y consulta previa en el servidor. Conservar la exclusión GiST y la idempotencia. Probar dos conexiones simultáneas, cancelación y reversión completa si falla un tramo.
- Horas semanales locales y citas en timestamptz. Dinero entero en pesos, porcentaje en puntos básicos y redondeo por línea. Conservar nombre, precio y comisión históricos. Bloquear las ventas repetidas y descontar producto dentro de la transacción.
- En Caja usa `salon.checkout` y conserva el bloqueo común con el cierre. Suma pagos y líneas por separado, verifica la revisión del producto y concilia cada medio en COP. Prueba cierres únicamente en salones transitorios. El inventario actual es independiente de la fecha consultada.
- Consulta los límites efectivos desde PostgreSQL. Aplica el mes de la cita en Cali y cuenta cada visita una vez. Las simulaciones de plan requieren propiedad y modo local. Nunca conviertas la simulación en un mecanismo de activación de planes de pago en producción.
- Mantener separados consentimiento para agendar, recordatorios, marketing y notas sensibles. Nunca utilizar datos de clientas reales en pruebas. No enviar mensajes o pagos desde las pruebas. Verificar firmas e idempotencia antes de activar integraciones.
- Reportes es exclusivo de propiedad. Mantener la fecha de caja y la fecha local de visita separadas. No incluir contactos en la copia sin conexión, las alertas ni las pruebas de recuperación. Ejecutar `npm run restore:drill` únicamente en local con datos sintéticos. Consultar [los controles de beta](docs/BETA.md) antes de cualquier publicación.
- Las suscripciones del salón se simulan exclusivamente en local. Mantén la caja y las comisiones separadas. Exige propiedad y revisión vigente al iniciar una orden, y el rol de trabajo al procesar eventos. Prueba duplicados, firmas y cruces de referencia. Conserva el cliente de Wompi desconectado y usa transporte ficticio en pruebas. Consulta [la guía de Wompi](docs/WOMPI.md).
- Mantener fuera de Git `.env.local`, `.local/`, secretos, artefactos de Next y reportes. El número de prueba solo se lee de la variable de entorno y se muestra al construir el enlace. No copiarlo a documentación, fixtures ni capturas públicas.
- En autogestión usa el fragmento del enlace y envía el token en el cuerpo. Conserva solo el hash. Al mover o anular, invalida las tomas anteriores de la cola. Las señales de agenda no deben incluir información de la visita ni llegar a sesiones sin cambios visibles.
- Las tareas de avisos pasan por `withWorker` y funciones con acceso limitado. Usa el identificador del salón de prueba al tomar lotes en tests. Mantén la simulación sin transporte externo y el SQL opcional de Supabase fuera de las migraciones locales. No ejecutes el trabajador continuo durante las pruebas.
- Revisar las fuentes de `docs/FOTOS.md` antes de cambiar imágenes. Las fotos y el nombre del piloto se usan para evaluar la propuesta en local. Confirmar derechos, datos comerciales y agenda oficial antes del lanzamiento.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
