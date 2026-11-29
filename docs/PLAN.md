# Plan de desarrollo

## Módulos por versión
| Módulo | Personal | Empresa | Prioridad |
|---|---|---|---|
| Chat 1:1, grupos, archivos, voz | Sí | Sí | MVP |
| Calendario con eventos | Sí | Sí, compartido por equipo | MVP |
| Encuestas en el chat | Sí | Sí | MVP |
| Eventos en el chat que se añaden al calendario | Sí | Sí | MVP |
| Recordatorios y listas compartidas | Sí | Sí | Fase 2 |
| Clientes (fichas, historial, etiquetas) | No | Sí | MVP |
| Citas y agenda con reservas | No | Sí | MVP |
| Proyectos y tareas | No | Sí, con asignación | Fase 2 |
| Empleados, roles y permisos | No | Sí | Fase 2 |
| Canales internos y externos de empresa | No | Sí | Fase 2 |
| Activar o desactivar módulos | Sí | Sí | Fase 2 |
| Extensiones de terceros | Sí | Sí | Fase 3 |
| Pagos entre cuentas bancarias | Sí | Sí | Última fase |

## Semana a semana
| Semana | Entregable | Revisión del dueño |
|---|---|---|
| 1 | Decisiones de stack, repositorio, CI/CD, diseño de base de datos, login por teléfono, esqueleto de las apps, sistema de diseño | Arquitectura y stack |
| 2 | Chat 1:1 y grupos en tiempo real, archivos, notificaciones push | Pruebas en dos teléfonos |
| 3 | Calendario personal, eventos en el chat que se añaden al calendario, encuestas | Flujo de eventos y encuestas |
| 4 | Organizaciones, roles, clientes y citas. Primera versión para probar con 5 a 10 personas | Permisos entre empresas |
| 5 | Proyectos y tareas, invitación de empleados, canales de empresa | Roles y visibilidad |
| 6 | App de escritorio, módulos activables, ajustes de personalización | Instalación en Windows y Mac |
| 7 | Base de extensiones internas, cifrado revisado, pruebas de carga, corrección de errores | Seguridad y rendimiento |
| 8 | Envío a App Store y Google Play, web en producción, documentación | Lista de publicación |
| 9 a 12 | Pagos con banca abierta: contrato con proveedor, integración, pruebas, lanzamiento gradual | Legal y flujo de pago |

Enviar una versión de pruebas (TestFlight y pruebas internas de Google Play) en la semana 4, porque la aprobación de las tiendas puede tardar.

## Pagos tipo Bizum (fase final)
1. El usuario vincula su cuenta bancaria, autorizando en su banco.
2. En un chat pulsa Enviar dinero, elige importe y concepto.
3. La app crea la orden de pago en el proveedor.
4. El usuario confirma en la app de su banco (autenticación reforzada).
5. El banco envía una transferencia SEPA instantánea y el chat muestra el justificante.

Proveedores a comparar en la semana 9: Tink, TrueLayer, GoCardless, Fintecture, Salt Edge. Criterios: cobertura de bancos españoles, coste por pago, soporte de transferencias instantáneas, requisitos de alta.
Preguntas abiertas con el proveedor y un abogado: coste por operación, si el receptor debe vincular su banco, límites por pago, KYC y protección de datos.

## Riesgos
| Riesgo | Respuesta |
|---|---|
| Aprobación de las tiendas tarda | Versión de pruebas en la semana 4 |
| Cifrado o permisos mal hechos | Librerías probadas y revisión humana |
| Extensiones demasiado grandes | Solo módulos internos en los 2 meses |
| Pagos dependen de un tercero | Contactar proveedores en la semana 4 |
| Nadie cambia de WhatsApp | Entrar por empresas pequeñas con agenda y clientes integrados |
