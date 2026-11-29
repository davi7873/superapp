# Sistema de diseño

Fuente única: `apps/mobile/src/theme/tokens.ts`. Las pantallas usan `useTheme()` y los componentes de `apps/mobile/src/ui/`; no se escriben colores, tamaños ni textos sueltos.

## Principios
1. **Se entiende sin explicación.** Si una función necesita un tutorial, no sale en la primera versión.
2. **Poco en pantalla.** Al abrir solo se ven Chats y Calendario. El resto aparece al activar su módulo.
3. **Una o dos pulsaciones.** Encuesta, evento y pago se crean con un botón junto al campo de mensaje.
4. **Igual en todas partes.** Mismo diseño y atajos en móvil, web y escritorio.
5. **Accesible por defecto.** Contraste AA, lector de pantalla, tamaño de letra del sistema y zonas táctiles grandes.

## Color
| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| background | #FFFFFF | #0B0F17 | Fondo de pantalla |
| surface | #F3F4F6 | #161B26 | Campos, tarjetas, burbujas propias |
| text | #111827 | #E5E7EB | Texto principal |
| textMuted | #4B5563 | #9CA3AF | Texto secundario |
| primary | #1D4ED8 | #8AB4F8 | Acción principal, enlaces, pestaña activa |
| onPrimary | #FFFFFF | #0B1220 | Texto sobre primary |
| border | #6B7280 | #9CA3AF | Borde de campos |
| divider | #E5E7EB | #273043 | Separadores decorativos |
| danger | #B91C1C | #F87171 | Errores |
| success | #047857 | #34D399 | Confirmaciones |

El modo oscuro sigue al sistema. El test `contrast.test.ts` comprueba que todo texto cumple 4.5:1 y los bordes de campo 3:1 (WCAG AA). Si cambias un color, ese test tiene que seguir pasando.

## Tipografía
Fuente del sistema (San Francisco, Roboto, Segoe UI), que respeta el tamaño de letra elegido por el usuario.

| Variante | Tamaño / interlínea | Peso | Uso |
|---|---|---|---|
| title | 28 / 34 | 700 | Título de pantalla (lector: encabezado) |
| heading | 20 / 26 | 600 | Título de sección |
| body | 16 / 22 | 400 | Texto normal y campos |
| label | 14 / 20 | 600 | Etiquetas y botones |
| caption | 13 / 18 | 400 | Ayudas y errores |

## Espacio y forma
- Espacios en múltiplos de 4: 4, 8, 12, 16, 24, 32.
- Radios: 6, 10 y 16 (y 999 para formas de píldora).
- Cualquier elemento pulsable mide al menos 48 × 48.
- En web y escritorio el contenido de los formularios tiene un ancho máximo de 480.

## Componentes
| Componente | Reglas |
|---|---|
| `AppText` | Variante y color por token. Título y encabezado se anuncian como encabezado. |
| `Button` | `primary` (relleno) o `text`. Muestra un indicador mientras carga y se anuncia como ocupado o desactivado. |
| `TextField` | Etiqueta siempre visible (el texto de ejemplo no la sustituye). El error se muestra debajo y se anuncia al lector. |
| `Screen` | Zona segura, teclado y ancho máximo. |
| `EmptyState` | Título y una frase que diga qué aparecerá aquí. |
| `Loading` | Indicador con etiqueta accesible. |

## Textos
- Todos en `apps/mobile/src/i18n/locales/es.json`, agrupados por pantalla.
- Tono cercano y breve, de tú. Frases cortas. Nada de jerga técnica.
- Los errores dicen qué pasó y qué hacer: «El código ha caducado. Pide uno nuevo.»
