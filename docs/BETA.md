# SalonYa · Preparación de la beta

La entrega autorizada termina en el ensayo local y GitHub Actions. La beta no está abierta. No se han creado proyectos remotos ni se ha habilitado la entrega de mensajes, telemetría externa o pagos.

## Entornos y responsables

| Entorno              | Datos y acceso                                                                                  | Condición de salida                                                                       |
| -------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Equipo y CI          | PostgreSQL y Auth de prueba. Datos ficticios. CI sin secretos del negocio.                      | Pruebas, compilación y restauración temporal correctas                                    |
| Staging pendiente    | Proyecto Supabase exclusivo y despliegue Vercel de pruebas. Variables propias. Sin atajo local. | Verificar Auth, RLS, catálogo, reservas simultáneas, webhooks de prueba y recuperación    |
| Producción pendiente | Otros proyectos y credenciales. Sin seed, simuladores ni cuentas de demo.                       | Aprobación de la administración, política final y un responsable de atención e incidentes |

1. Configurar por entorno el dominio HTTPS, redirecciones de Auth, verificación de correo, URL de aplicación y conexión PostgreSQL restringida. Revisar migraciones y roles con permisos del proveedor. La consulta pública del catálogo y los adaptadores hoy limitados a local necesitan implementación y pruebas alojadas antes de publicar.
2. Ensayar en staging una visita con dos profesionales, reprogramación, rechazo por cupo, retiro de avisos, cierre de caja y anonimización. Verificar que el segundo salón no vea datos. Repetir con red lenta y dispositivos reales.
3. Definir con administración frecuencia, cifrado, retención, tiempo de recuperación y pérdida máxima aceptable. Respaldar base, Auth, objetos y configuración. Restaurar a un entorno desechable con envíos bloqueados. Comparar ventas, citas, permisos y secuencias. Reaplicar solicitudes de eliminación antes de permitir acceso. Registrar duración y evidencia sin datos personales.
4. Activar Sentry únicamente tras aprobar el destino y limitar los campos del evento. Excluir nombres, contacto, identificadores, cookies, URL, cuerpos, mensajes de excepción, notas, adjuntos y grabaciones. Verificar con un error sintético. Probar una caída del servicio y el aviso al responsable. La comprobación local de salud no cubre Auth o proveedores.
5. Tras aprobación del piloto, publicar primero para un grupo reducido. Medir visitas atendidas, ausencias, recurrencia y ventas agregadas por periodo. Comparar semanas equivalentes y documentar el volumen de muestra. Ante divergencias de caja o aislamiento, detener nuevas reservas, retirar el despliegue y conciliar las operaciones antes de reabrir.

## Privacidad y conservación por validar

| Finalidad       | Tratamiento local                                                                              | Decisión pendiente                                                                  |
| --------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Reserva         | Nombre y celular, revocación de enlaces al anonimizar                                          | Identificar responsable, canal, vigencia del permiso y plazo de conservación        |
| Recordatorios   | Permiso opcional independiente y retiro desde la ficha                                         | Revisar Meta y Resend, ubicación y eliminación de sus copias                        |
| Notas sensibles | Solo propiedad, autorización separada y eliminación al retirarla                               | Confirmar necesidad, texto de autorización y registro de evidencia                  |
| Marketing       | Sin campañas ni envío                                                                          | Mantener deshabilitado hasta contar con una autorización específica                 |
| Reportes        | Fechas, identificadores internos de visitas, equipo e importes históricos                      | Definir conservación contable, riesgos de reidentificación y gestión de solicitudes |
| Copias          | Horario en la pestaña hasta ocho horas o fin del día. Archivo del ensayo eliminado al terminar | Revisar dispositivos compartidos, respaldos, logs y purga verificable               |

El aviso de la demo es provisional. La eliminación de identificadores directos no garantiza anonimato absoluto en historiales que conservan fechas y relaciones internas. Validar políticas y plazos con el responsable antes de introducir datos reales.
