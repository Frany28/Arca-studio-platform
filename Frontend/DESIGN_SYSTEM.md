# Sistema de diseño del frontend

Este documento define cómo construir y modificar interfaces en ARCA Studio sin perder consistencia ni duplicar componentes. Es obligatorio consultarlo antes de crear una página, un componente visual o una variante nueva.

## Fuente de verdad

El sistema actual está compuesto por:

- React para componentes y estado.
- Tailwind CSS para composición y estilos locales.
- `src/styles/global.css` para colores, espaciado, radios, sombras, breakpoints y modo oscuro.
- `src/styles/typography.css` para la escala tipográfica.
- `src/components/ui` para componentes reutilizables.
- `clsx` para clases condicionales.
- Iconsax y los iconos internos existentes para iconografía.

Los tokens y componentes existentes son la fuente de verdad. Una maqueta o valor aislado no debe crear un segundo sistema visual dentro de la aplicación.

## Regla obligatoria: preservar posiciones existentes

La posición, alineación, orden, tamaño y espaciado de los componentes existentes forman parte del diseño aprobado y **no deben modificarse** salvo que el usuario lo solicite de manera explícita.

- Corregir datos, estados de carga, errores o comportamiento no autoriza a mover ni reordenar elementos visuales.
- Una mejora interna de un componente debe conservar su geometría y su ubicación actuales en todos los breakpoints.
- Las capas flotantes, menús, tooltips y modales deben respetar su anclaje, centrado y nivel de superposición existentes.
- Si una necesidad técnica exige cambiar una posición y no existe una instrucción explícita, se debe consultar antes de implementar el cambio.
- Cuando el usuario proporcione una nueva ubicación o un diseño de referencia, solo se modificarán los elementos indicados; el resto de la composición permanecerá intacto.

## Regla contra duplicados

Antes de crear un componente:

1. Buscar por función y no solo por nombre dentro de `src/components/ui` y las páginas.
2. Comprobar si el resultado se puede lograr mediante las propiedades o variantes del componente existente.
3. Si falta una capacidad reutilizable, añadir una variante al componente compartido y documentarla en su archivo de configuración.
4. Crear un componente nuevo únicamente cuando tenga una responsabilidad distinta.

No copiar el JSX o las clases de botones, inputs, modales, alertas, avatares, menús, etiquetas, estados vacíos ni controles existentes dentro de una página.

Si un patrón aparece dos veces, debe evaluarse su extracción. Si aparece tres veces, debe convertirse en componente o utilidad compartida, salvo que exista una razón documentada para mantenerlo local.

## Jerarquía de componentes

```text
src/components/ui       componentes visuales reutilizables
src/components          componentes compartidos con lógica de producto
src/pages/*/components  composición propia de una sección o página
src/pages               páginas y coordinación de datos
```

- Un componente de `ui` no debe conocer endpoints, rutas de negocio ni la forma completa de una respuesta de API.
- Una página coordina datos y estados, pero debe delegar la presentación repetible.
- Los menús de pestañas que intercambian paneles deben renderizar su contenido dentro de `TabPanel`, usando el identificador de la pestaña como `transitionKey` para mantener la transición estándar.
- La lógica de carga, paginación y transformación compartida debe vivir en hooks o utilidades, no repetirse en cada pantalla.
- Usar nombres PascalCase para componentes y nombres que expresen su función, no su apariencia temporal.

## Regla obligatoria: orden estructural de carpetas

Todo archivo nuevo o trasladado dentro de `Frontend/src` debe ubicarse según su responsabilidad. No se deben crear carpetas genéricas, duplicar capas existentes ni colocar archivos en la raíz de `src` salvo los puntos de entrada de la aplicación.

```text
src/
├── api/          clientes HTTP y funciones de acceso a endpoints
├── assets/       imágenes, iconos, fuentes y otros recursos estáticos
├── auth/         políticas y utilidades propias de autenticación y autorización
├── components/
│   ├── layout/   piezas compartidas que estructuran la aplicación
│   └── ui/       componentes visuales reutilizables y agnósticos del negocio
├── config/       configuración estática y constantes globales
├── contexts/     contextos y proveedores globales de React
├── data/         catálogos o datos estáticos compartidos
├── hooks/        hooks reutilizables entre funcionalidades
├── layouts/      composiciones de página y shells de navegación
├── pages/        rutas, pantallas y módulos propios de cada funcionalidad
├── styles/       tokens, tipografía y estilos globales
└── utils/        funciones puras y utilidades compartidas
```

Las siguientes reglas determinan la ubicación y las dependencias:

1. `pages/<funcionalidad>/` agrupa los componentes, hooks, datos y helpers usados exclusivamente por esa funcionalidad. Sus subcarpetas deben expresar una responsabilidad concreta, como `components`, `hooks` o `utils`.
2. Un elemento se mueve a una carpeta compartida únicamente cuando tiene consumidores reales fuera de su funcionalidad. No se anticipa reutilización creando abstracciones globales sin uso.
3. Los componentes visuales genéricos pertenecen a `components/ui/<NombreComponente>/`. El componente principal, su configuración, pruebas específicas y archivo `index.js`, cuando corresponda, permanecen juntos.
4. Los componentes que estructuran varias páginas pertenecen a `components/layout`; las composiciones completas asociadas a rutas pertenecen a `layouts`.
5. Los hooks compartidos pertenecen a `hooks` y usan el prefijo `use`. Un hook exclusivo de una página permanece dentro de `pages/<funcionalidad>/hooks`.
6. Las llamadas HTTP se centralizan en `api`; ni componentes, hooks visuales ni utilidades deben construir endpoints duplicados o ejecutar peticiones directas si ya existe un cliente de API aplicable.
7. `utils` contiene lógica pura y sin renderizado. Una utilidad exclusiva de una funcionalidad permanece dentro del módulo de esa página hasta que exista reutilización real.
8. Los recursos estáticos se agrupan en `assets` por dominio o funcionalidad. No se almacenan imágenes, SVG, fuentes ni videos dentro de carpetas de componentes o páginas.
9. `styles` se reserva para reglas globales y tokens. Los estilos locales permanecen junto al componente mediante las convenciones vigentes de Tailwind.
10. La dirección de dependencias debe ir desde páginas y layouts hacia módulos compartidos. `components/ui`, `utils`, `api` y `config` no pueden importar desde `pages`.
11. Antes de crear una carpeta nueva se debe comprobar que ninguna carpeta existente representa ya esa responsabilidad. Los nombres deben describir dominio o función; se prohíben nombres ambiguos como `misc`, `common2`, `new`, `temp` o `otros`.
12. Los archivos preexistentes que todavía no sigan esta estructura pueden migrarse de forma gradual cuando sean modificados, siempre que el traslado no mezcle un cambio funcional con una reorganización amplia ni rompa sus consumidores.

## Tokens visuales

Usar siempre las variables expuestas en `global.css`. No introducir colores hexadecimales, radios, sombras o separaciones arbitrarias si ya existe un token equivalente.

### Color

- `--color-primary-*`: acciones y énfasis principal.
- `--color-neutral-*`: superficies, bordes y contenido neutral.
- `--color-text-*`: jerarquía de texto.
- `--color-danger-*`: errores y acciones destructivas.
- `--color-warning-*`: advertencias.
- `--color-success-*`: confirmaciones.
- `--color-info-*`: información y acciones informativas.
- `--color-accent-*`: acentos de marca.

Ejemplo:

```jsx
<section className="bg-[var(--color-neutral-100)] text-[var(--color-text-50)]">
  ...
</section>
```

No usar un color semántico solo porque visualmente se parece a otro. Un error usa `danger`, una confirmación usa `success` y una ayuda usa `info`.

### Espaciado, radio y sombra

- Espaciado: escala `--spacing-spacing-gap-*` o utilidades Tailwind equivalentes a la escala existente.
- Radios: `--radius-1` a `--radius-4`, `--radius-none` y `--radius-full`.
- Bordes: `--stroke-0` a `--stroke-3`.
- Elevación: `--shadow-e1` a `--shadow-e3`.

Los valores particulares solo se permiten cuando representan una medida estructural que no corresponde a un token, y deben mantenerse cerca del componente que la necesita.

### Tipografía

Usar las clases de `src/styles/typography.css`, como `text-heading-*` y las escalas de texto disponibles. No recrear manualmente combinaciones de tamaño, peso, interlineado y espaciado que ya estén definidas.

La fuente de interfaz es Inter mediante `--font-sans`. Todo texto debe conservar una jerarquía clara: título, contenido, dato secundario y ayuda.

## Componentes base

Antes de desarrollar un equivalente, revisar especialmente:

- Acciones: `Button`, `ButtonGroupItem`, `Toggle`, `Checkbox`, `ActionMenu` (menú de acciones con encabezado opcional, divisores y tono `danger`, abierto desde un botón de icono).
- Formularios: `Input`, `TextArea`, `DropdownMenu`, `Label`, `HintText`, `Tag`.
- Navegación: `NavigationBar`, `SideNavigation`, `HorizontalTabMenu`, `TabItem`.
- Retroalimentación: `Alert`, `Notification`, `AuthToast`, `Tooltip`, `EmptyState`.
- Capas: `Modal` y los modales compartidos ya existentes.
- Identidad y contenido: `Avatar`, `AvatarGroup`, `Badge`, `Gallery`.
- Progreso: `ProgressBarLabel`, `ProgressStepBase`, `ProgressStepGroup`, `CircleProgressBarLabel` (tema `Accent` por defecto; `Success`, `Warning` y `Danger` para valoraciones como la compatibilidad de solicitudes).
- Logo: `assets/logos/MainLogo.jsx`, con seis tamaños (20, 24, 32, 48, 64 y 200 px) y `appearance` `auto`, `light` o `dark`. Cada tamaño tiene su SVG claro y su variante oscura en `assets/logos/dark/`, que es el mismo archivo con `#2A2929` sustituido por `#FFFFFF` y ningún otro cambio. Ambas se referencian por URL: no importar los SVG con `?raw` ni generarlos en tiempo de ejecución, porque incrustaría los vectores en el JavaScript de todas las vistas. Si cambia un SVG claro, regenerar su variante oscura con la misma sustitución; `tests/mainLogoAssets.test.js` lo comprueba.

### Botones

Usar `Button` y sus propiedades existentes:

- `theme`: `Primary`, `Danger`, `Success` o `Info`.
- `type`: `Solid`, `Outline`, `Ghost` o `Link`, según lo admita el tema.
- `size`: `S`, `M` o `L`.
- `disabled` para bloquear la interacción real.
- `fitContent` cuando la etiqueta no deba ocupar el ancho predeterminado.
- `surface="transparent"` para botones `Outline` sobre superficies de color: mantiene visible
  el fondo del contenedor en normal, hover, foco y disabled, conservando los colores y el anillo
  del tema. Sin esta propiedad, los consumidores conservan su superficie anterior.
- La barra administrativa «Project Info» (Figma `3727:687569`) usa esta superficie y botones M
  de 41 px: Figma incluye el borde dentro del padding. Con padding de 16 px, la barra mide
  73 px en una fila y conserva su distribución responsive y posición sticky.
- `htmlType="submit"` dentro de formularios.

`Success` admite `Solid` y `Outline` para confirmaciones positivas, usando `success-200`,
`success-100` y `success-10`. El botón sólido usa texto oscuro uniforme para asegurar contraste;
el outline profundiza el verde en claro mezclándolo con el neutral oscuro existente y conserva
`success-200` en oscuro. Ambos incluyen hover, active, focus y disabled sin cambiar otros temas.

`AlertToast` y `Alert` admiten `content` opcional para separar el dato principal del título y la
descripción. Se limita a dos líneas. Solo cuando ese límite lo recorta (`useIsTextClamped`) ofrece
el texto completo mediante `Tooltip` (hover, foco y pulsación larga táctil) y una parada de foco; un
texto completo no abre ayuda, ni siquiera si el cursor ya está encima al aparecer el aviso. La
consecuencia permanece visible. Textos y códigos sin espacios se envuelven
sin desbordar el ancho disponible. La altura se adapta al contenido.
Sin descripción (por ejemplo, título y contenido), `AlertToast` no reserva un párrafo vacío.
El autoocultado se pausa mientras el aviso contiene el foco o el puntero, y concede otro
intervalo completo al salir. El botón de cierre mantiene su funcionamiento durante la consulta.

No simular un botón con un `div`. Las acciones solo con icono necesitan nombre accesible mediante `aria-label` y un `Tooltip` descriptivo visible tanto por hover como por foco. El tooltip debe usar portal, la capa flotante global y ajuste al viewport para sobreponerse sin quedar recortado; su incorporación no puede alterar la posición ni las dimensiones del botón.

`Button` permite coordinar el tooltip mediante `tooltipOpen` y `onTooltipOpenChange` (opciones
equivalentes a `open`/`onOpenChange` de `Tooltip`). `ActionMenu` admite las mismas opciones y
notifica sus cambios mediante `onOpenChange`; descarta la ayuda del disparador al abrir o cerrar
el menú. Sin estas propiedades los componentes conservan su interacción autónoma.

Todo botón o control con `role="button"` que esté habilitado debe mostrar obligatoriamente `cursor: pointer`. Esta conducta se define de forma global y no debe eliminarse ni sobrescribirse con `cursor: default` o `cursor: auto`. Los controles deshabilitados deben usar `cursor: not-allowed` y declarar el estado mediante `disabled` o `aria-disabled="true"`.

Los botones cuyo único contenido visual sea una `X` para cerrar o quitar contenido conservan un `aria-label` descriptivo, pero no muestran `Tooltip`.

### Badges de estado

Usar `Badge` y sus temas semánticos para que un mismo estado conserve su identidad en todas las vistas:

- `Info`: proyecto en progreso.
- `Brand 2`: proyecto en revisión.
- `Neutral`: solicitud pendiente.
- `Success`: proyecto finalizado.
- `Archived`: proyecto archivado. Usa fondo sutil, texto y punto de la familia `warning`; su borde coincide con el fondo para mantener la misma estética limpia de los demás estados.

Los estados de solicitudes de proyecto obtienen su tema desde `getProjectRequestStatus(status).badgeTheme` (`src/utils/projectRequestStatus.js`); no se asignan temas locales en cada vista.

El tema `Archived` identifica contenido conservado pero fuera del flujo activo. No debe reutilizarse para advertencias, errores ni acciones destructivas.

### Formularios

- Cada control debe tener una etiqueta visible o un nombre accesible.
- Mostrar ayuda con `HintText` y errores junto al campo correspondiente.
- El `TextArea` compartido reproduce las variantes de Figma `Default`, `Hover`, `Focused`, `Filled`, `Disabled` y `Error`. En interacción normal, `Focused` y `Hover` prevalecen sobre `Filled`; `Disabled` y `Error` conservan prioridad semántica. El foco usa el anillo de cuatro píxeles formado con `--color-primary-10` sin modificar las dimensiones del campo, y oculta temporalmente el hint tal como define la variante enfocada de Figma (en `Error` el hint sigue visible). Igual que `Input`, expone `aria-invalid` en `Error` y asocia el hint visible mediante `aria-describedby`.
- Conservar los datos escritos cuando una petición falle.
- Navegación a errores: al intentar enviar con errores (locales o del backend asociados a campos), el formulario llama a `useInvalidFieldFocus` (`src/hooks/useInvalidFieldFocus.js`), que desplaza solo los contenedores necesarios hasta el primer campo inválido en orden visual —con su etiqueta y su error visibles— y lo enfoca sin un segundo desplazamiento. Es suave salvo con `prefers-reduced-motion`, no fuerza el scroll de la página tras un modal y nunca se ejecuta al escribir. La marca común es `aria-invalid="true"`: `Input` y `TextArea` la derivan del estado `Error`; `DropdownMenu` y los grupos de opciones la reciben en su contenedor y se enfoca su control interactivo (el disparador o la primera opción), con el error asociado por `aria-describedby`. Los errores de lista (p. ej. «Añade al menos un servicio») se marcan en la sección que muestra el error y nombran con `data-invalid-field-control` los ids de los controles que lo resuelven, en orden de preferencia (en cotizaciones, la primera casilla del selector y, sin filas, su buscador). Un grupo de campo (como los adjuntos de la solicitud) expone `role="group"`, `aria-invalid` y sus mensajes por `aria-describedby`. Si el campo completo no cabe en el área visible, se muestra el control con los mensajes del campo; si tampoco caben, el control con su propio motivo y, en último caso, el inicio sin dejar fuera el control enfocado.
- Errores de adjuntos (`FileUploadSection`): el motivo de un archivo concreto (formato, tamaño, nombre, vacío o repetido) se muestra con `HintText` de error bajo su tarjeta (prop `validationMessage` de la tarjeta), que usa el borde de error de la variante fallida, y se asocia a su botón para quitarlo; la navegación enfoca ese botón. Los errores de la sección (cantidad, tamaño total o una selección rechazada que no llegó a la lista) se muestran bajo la zona de carga (`dropzoneSupportingContent`), junto a «Elige un archivo», que es el destino del foco; no se enfoca un «Eliminar» arbitrario. El motivo de una carga fallida (`errorMessage`, p. ej. un 409 con la ruta de su carpeta) nunca se recorta: ocupa las líneas necesarias (`wrap-anywhere` corta rutas y palabras largas sin desbordar), «• Fallido» pasa a la línea siguiente si no cabe y la tarjeta crece dentro del área desplazable; su id (`ids.error`) describe los botones de la tarjeta (`aria-describedby`). Los ids de tarjeta salen de `getFileUploadCardIds(idPrefix, file.id)`: dependen del `id` del archivo, no de su posición. El botón de quitar se nombra «Eliminar archivo {nombre}» y conserva el tooltip «Eliminar archivo». Al quitar un archivo con el foco en el campo, el foco pasa a la tarjeta siguiente, a la anterior o a «Elige un archivo». Los campos ocultos, deshabilitados o desmontados se ignoran; si el error está en otro paso, el formulario debe mostrar ese paso en la misma actualización que pide la navegación. Los errores generales sin campo conservan su presentación. No crear lógica propia de `scrollIntoView` + `focus` por formulario.
- Adjuntos de la solicitud de proyecto (subida automática): cada archivo válido se sube al seleccionarlo (`useProjectRequestFiles`), sin esperar a «Enviar», al borrador compartido (`useProjectRequestDraft`, que lo crea vacío y de forma idempotente). Estados de la tarjeta: pendiente (en cola, como máximo dos subidas a la vez, o bloqueado por un error), subiendo con progreso real (0–99 %), «Subido · Pendiente de enviar solicitud» al 100 % solo cuando el backend lo confirma (prop opcional `completedLabel`), y fallido con su motivo, «Intenta de nuevo» (reenvía solo ese archivo) y la papelera (prop opcional `removeWhenFailed`). Quitar un archivo en curso cancela la transferencia; quitar uno subido lo elimina en el servidor y la tarjeta desaparece al confirmarse. «Enviar» no vuelve a subir archivos y se bloquea mientras haya subidas en curso o fallidas. «Limpiar formulario» cancela las subidas en curso y conserva los archivos subidos en el borrador. Con más de dos archivos, la lista se limita al alto de dos tarjetas (190 px: 89 + 12 + 89) y se desplaza con el `ScrollBar` de `FileUploadSection` (`fileListViewportHeight`), para que el campo no crezca con cada archivo; con uno o dos conserva su alto natural. Formatos: JPEG, PNG, PDF, MP4 y MOV; hasta 50 MB por archivo y los vídeos hasta 4,5 MB (decisión temporal del desarrollador), con el texto de formatos que lo indica. Si el despliegue impone un límite por subida menor (`config/uploadTransferLimit.js`, 4,5 MB en el build de producción por Vercel), el texto de formatos lo indica junto al límite funcional de 50 MB y la validación rechaza el archivo antes de subirlo.
- Modal de validación de la solicitud en modo de pruebas (lo informa el backend, `verification.mode = "test"`): mismo diseño; el hint muestra «Modo de pruebas: introduce cualquier código de 6 dígitos», no se ofrece «Reenviar código» y «Enviar» se habilita con seis dígitos.
- La asignación de responsables muestra el `AlertToast` compartido con tema `Success` únicamente después de que la API confirme el alta. Si falla, mantiene el contenido del control, presenta el error junto al campo y muestra el mismo alert con tema `Danger`. Esta regla aplica a cualquier uso de `AssigneeMultiSelect`.
- Diferenciar claramente estados normal, hover, focus, disabled y error.
- No validar la misma regla de manera distinta en dos formularios; compartir esquema o utilidad cuando aplique.
- Deshabilitar o proteger el envío mientras exista una petición equivalente en curso.
- Los filtros de tablas que admiten más de un valor usan `DropdownMenu` con opciones `Checkbox` y selección múltiple. El menú muestra como máximo cuatro filas simultáneas y habilita desplazamiento vertical cuando existen más opciones.
- Todo `DropdownMenu` conserva una línea inferior visible en su trigger. Al abrirse, esa línea actúa como divisor y el panel comienza inmediatamente debajo, sin superponerla; trigger y panel comparten exactamente los mismos bordes laterales y ancho mediante el anclaje central del componente. La variante cerrada sin contenedor mantiene la línea inferior aunque oculte los demás bordes. No se permiten correcciones locales de posición o divisores que contradigan este patrón.
- Los selectores del formulario de solicitud (`SelectField` y `DocumentTypesField` en `pages/project-request/components/ProjectRequestFormFields.jsx`) cierran su menú al elegir (selección única), con `Escape`, con clic o toque exterior y cuando el foco pasa a otro control fuera del campo (Tab o Mayús+Tab); la selección múltiple permanece abierta para marcar varias opciones y deshabilitar el campo cierra su menú sin reabrirlo al habilitarse. Las sugerencias de ubicación se cierran con `Escape` conservando el texto. Este comportamiento se aplica en el formulario sin cambiar `DropdownMenu`, que comparten otras pantallas.
- El selector de país de `Input` con tipo `Phone number` utiliza todo el contenedor de bandera, prefijo y flecha como una zona interactiva. El signo `+` es fijo y no editable; únicamente los dígitos del prefijo funcionan como `combobox`: escribirlos filtra por código telefónico y una coincidencia exacta selecciona el país. Al pulsar `Enter`, selecciona la primera coincidencia visible, cierra el menú y evita enviar accidentalmente el formulario. Pulsar la bandera, el espacio del contenedor o la flecha abre las opciones; la flecha no utiliza tooltip en este contexto. El menú se une al borde inferior, alinea sus bordes y ancho exactamente con el selector, muestra como máximo tres países de `35px` (113 px de área desplazable, incluidos dos gaps de 4 px) y reutiliza el componente `ScrollBar`, ocultando el scrollbar nativo. Cada opción alinea bandera, prefijo y abreviatura compacta; el nombre completo se conserva como información accesible. Mantiene selección visible y cierre con `Escape`.

### Modales y capas

Usar `Modal` y sus configuraciones antes de crear overlays nuevos. Toda capa debe:

- tener título o nombre accesible;
- ofrecer una forma clara de cierre;
- cerrar y limpiar sus efectos correctamente;
- conservar la acción destructiva visualmente separada;
- evitar que una animación sea imprescindible para comprender el estado.

Los modales con `mount="viewport"` deben renderizarse mediante portal en `document.body`. No deben quedar anidados dentro de layouts, paneles o contenedores transformados, porque eso altera el sistema de referencia de `position: fixed`, desplaza el centrado y puede recortar el overlay. Solo `mount="contained"` permanece dentro del contenedor que lo invoca.

Cuando se añadan animaciones, respetar `prefers-reduced-motion`, como ya hace el progreso de proyectos.

## Estados obligatorios de una pantalla

### Cargas de datos

- Cada carga de contenido debe usar el componente compartido `Loader` con un preset que reproduzca la geometría del componente final; no se permiten skeletons genéricos sin relación con el contenido.
- Los controles que ya disponen de estado desactivado, como barras de búsqueda, filtros y botones, permanecen visibles y usan `disabled` mientras esperan datos. El `Loader` se reserva para el contenido sin representación propia durante la carga.
- La animación estándar es un shimmer amplio, tenue y lento (aproximadamente 2.2 s), basado en tokens de tema y compatible con `prefers-reduced-motion`; no debe producir destellos blancos ni cambios bruscos de opacidad.
- Loader, contenido, estado vacío y error son estados mutuamente excluyentes. Las listas usan `count` para aproximar la cantidad visible de elementos.
- Ninguna sección conectada a base de datos puede desaparecer ni sustituirse por texto improvisado cuando no existan registros o falle la consulta; debe conservar su contexto y usar `EmptyState` con una acción pertinente.
- Todo componente que dependa de datos o recursos debe definir un skeleton con sus dimensiones finales para evitar saltos de layout. Imágenes, portadas, miniaturas y reproductores usan presets de medios ajustados a su relación de aspecto.
- Una sección sin API puede mostrar un skeleton permanente únicamente si se documenta que todavía no existe una fuente real. En ese caso no se muestran datos de demostración ni scrollbar de contenido cargado.
- El flujo completo de autenticación queda excluido del skeleton global y conserva sus mensajes y estados de botón propios.
- Los visores interactivos 3D y VR conservan sus loaders especializados; las miniaturas estáticas 3D sí utilizan el preset correspondiente.
- Uploads con porcentaje real conservan su barra de progreso en lugar de superponer otro loader.

### Imágenes de proyectos

#### Optimización obligatoria de medios del home

- Toda imagen o video nuevo o reemplazado en el home debe convertirse y optimizarse antes de utilizarse. La regla incluye la introducción, servicios, proyectos destacados, fondos, galerías y posters.
- Convertir imágenes raster a WebP y ajustar la compresión para reducir su peso conservando la calidad visual. Mantener proporciones y transparencia; dimensionar según el tamaño de presentación y la densidad de pantalla necesaria. Conservar los SVG como vectores optimizados.
- Recodificar los videos para web con resolución, tasa de bits y compresión ajustadas a su presentación. Utilizar WebM y un MP4 compatible de respaldo cuando corresponda; preparar el MP4 para reproducción progresiva (`faststart`). Generar posters optimizados en WebP.
- Cambiar la extensión del archivo no constituye conversión. Un recurso ya convertido debe comprobarse y optimizarse si sigue siendo pesado; evitar recomprimir sucesivamente archivos con pérdida y utilizar el original como fuente cuando esté disponible.
- Actualizar imports, URLs, precargas y fuentes de reproductores para servir únicamente las versiones optimizadas. Los originales de edición no deben formar parte de las descargas del home.
- Registrar el tamaño antes y después y comprobar decodificación, calidad visual y, para videos, reproducción en los navegadores compatibles. Conservar duración, proporciones, audio funcional, accesibilidad, diseño responsive y todas las animaciones existentes.

#### Presentación de imágenes de proyectos

- Toda portada o miniatura de proyecto debe usar el componente compartido `ProjectImage`.
- Mientras una imagen carga, si no tiene URL o si la descarga falla, debe conservar el mismo espacio y mostrar el placeholder neutral con el icono de imagen centrado.
- No sustituir una imagen ausente por una portada de demostración. El contenido real reemplaza el placeholder únicamente después de cargar correctamente.
- Esta regla aplica a dashboards, solicitudes y tarjetas públicas de proyectos; no aplica a logos, avatares ni visores multimedia, que tienen estados especializados.

Toda vista que dependa de datos debe diseñar explícitamente:

- carga inicial;
- contenido disponible;
- colección vacía;
- error recuperable;
- permiso insuficiente, cuando corresponda;
- carga de una página adicional;
- fin de la paginación.

No reemplazar la pantalla completa por un texto improvisado. Reutilizar los componentes de estado y mantener el contexto para que el usuario pueda reintentar.

La colección de Solicitudes es un caso visual especial: cuando esté vacía debe usar `EmptyState` en tamaño `M`, con icono destacado, el título “Tu espacio de proyectos está listo”, la descripción “Aquí podrás visualizar y dar seguimiento a tus proyectos.” y la acción “Nueva oportunidad”.

- Los `Tooltip` interactivos se montan mediante portal por defecto, usan la capa flotante global y se ajustan a los bordes del viewport para no quedar recortados por contenedores, scroll, drawers o modales.

## Responsive

El enfoque es mobile-first. Los breakpoints de referencia existentes son:

- móvil: base, con referencia de 375 px;
- tablet: desde 768 px;
- web: desde 1280 px.

Los breakpoints viven en `src/utils/layoutBreakpoints.js`. Para elegir props de presentación que no aceptan clases responsive (tamaño de `Button`, `IconContainer`, `Tag` o la clase tipográfica) se usa `useMobileLayout`; el layout se resuelve con clases `max-[767px]:`/`min-[768px]:`. Las clases de `typography.css` no están en una capa de Tailwind y ganan a cualquier utilidad responsive (`max-[767px]:text-[24px]` no tiene efecto sobre `text-heading-3`), por lo que el cambio de escala tipográfica debe hacerse eligiendo la clase.

Una implementación debe comprobar como mínimo 375, 768, 1024 y 1440 px. Evitar anchos fijos para contenedores principales; usar límites máximos, rejillas y envoltura. Ninguna acción esencial debe depender de hover.

En pantallas pequeñas:

- priorizar una sola columna;
- permitir que acciones secundarias se apilen;
- evitar desplazamiento horizontal de la página;
- mantener objetivos táctiles suficientemente grandes;
- truncar texto solo cuando exista una forma de consultar el contenido completo.

## Modo oscuro

El modo oscuro se activa con la clase `.dark`. Los componentes deben consumir tokens semánticos para heredar los valores correctos. Evitar pares manuales `light/dark` cuando el token ya cambia con el tema.

Antes de entregar, comprobar contraste, bordes, overlays, estados disabled y feedback semántico en ambos temas.

## Accesibilidad

- Utilizar elementos HTML según su función: `button`, `a`, `label`, encabezados y listas.
- Mantener navegación completa con teclado y foco visible.
- Asociar mensajes de error y ayuda con el control correspondiente.
- Añadir texto alternativo útil a imágenes informativas; usar `alt=""` en imágenes decorativas.
- Marcar iconos decorativos con `aria-hidden="true"`.
- No comunicar un estado únicamente mediante color.
- No retirar el outline sin proporcionar un indicador de foco equivalente.
- Anunciar cambios asíncronos relevantes con el patrón accesible apropiado.

## Datos, paginación y tiempo real

### Presentación de fechas recientes

Cuando una fecha represente cuánto tiempo ha transcurrido desde una acción —por ejemplo, último acceso, última modificación o una actividad equivalente— y la interfaz requiera este estilo progresivo, debe reutilizar `src/utils/relativeTime.js` mediante `formatHumanDate`. No se deben recrear umbrales, pluralizaciones ni formatos locales dentro de páginas o componentes.

La presentación estándar es:

- Menos de un minuto: “Hace menos de un minuto”.
- De 1 a 59 minutos: “Hace 1 minuto” o “Hace N minutos”.
- De 1 a 23 horas: “Hace 1 hora” o “Hace N horas”.
- De 1 a 30 días: “Hace 1 día” o “Hace N días”.
- De 31 a 59 días: “Hace un mes”.
- Desde 60 días: fecha exacta localizada en español, como “19 jun”.
- Si la fecha pertenece a otro año, se incluye el año para evitar ambigüedad, como “17 feb 2025”.
- Los valores ausentes o inválidos usan un texto contextual, como “Sin acceso” o “Sin fecha”.

El formato relativo compacto destinado a espacios restringidos constituye una variante diferente y solo debe utilizarse cuando el diseño aprobado exija expresamente abreviaturas.

### Proyectos archivados

- Un proyecto archivado es de solo lectura hasta que un administrador lo desarchive.
- Se mantienen disponibles la consulta, navegación, búsqueda, filtros, galerías, visores y descargas autorizadas.
- Se desactivan todas las mutaciones del proyecto: edición, publicación, asignación o retiro de encargados, carga o eliminación de archivos y creación o respuesta de observaciones en cualquier visor.
- La interfaz debe comunicar el estado archivado y el backend debe rechazar igualmente cualquier mutación con `PROJECT_ARCHIVED`; no se puede depender solo de controles deshabilitados.
- Desarchivar es la única mutación permitida sobre un proyecto archivado. Los accesos de proyectos recientes no incluyen proyectos archivados.

### Proyectos finalizados

- Un proyecto finalizado conserva la consulta, navegación, filtros, galerías, visores, descargas, publicación y archivado.
- Se bloquean las mutaciones operativas: edición, progreso, etapas, asignación o retiro de responsables, carga o eliminación de archivos y creación o respuesta de observaciones.
- Los responsables y contenidos existentes se conservan como historial. Si se necesita acceso posterior, debe resolverse con un flujo administrativo específico y no alterando el equipo finalizado.
- El frontend debe comunicar el cierre y el backend debe rechazar las mutaciones operativas con `PROJECT_FINALIZED`.

### Subir archivos en el detalle del proyecto

- `ProjectUploadFilesPanel` sigue Figma `3727:545416`: encabezado y ayuda a la izquierda,
  `FileUploadSection` de hasta 512 px a la derecha. Con menos espacio se apilan. La zona admite
  elegir o arrastrar JPEG, PNG, PDF y MP4 de hasta 50 MB.
- Para el cliente, la selección crea tarjetas pendientes. «Subir archivos» se habilita cuando hay
  al menos un archivo válido pendiente. La selección se hace con «Elige un archivo» o arrastrando. La papelera Ghost S
  (`2061:23990`) quita la selección local o cancela una transferencia. Tras confirmarse una carga
  del cliente, se retira solo su tarjeta de la cola y el archivo queda registrado en el proyecto.
  Los usos internos del panel mantienen el envío al seleccionar.
- La primera confirmación del lote de un cliente muestra una sola `Notification` mediante
  `AuthToast` (`3727:545435`), con nube, tiempo real transcurrido y autoocultado. El aviso indica
  que los archivos recibidos quedan pendientes de revisión administrativa. Un fallo usa
  `AlertToast` Danger y deja la tarjeta con su
  error, papelera y reintento. Los proyectos con cargas bloqueadas deshabilitan la selección y el envío.
  En oscuro, el panel y el aviso usan `neutral-600` para conservar el contraste del texto secundario.

### Solicitudes de proyecto

- El flujo usa los estados `draft`, `pending_verification`, `pending_review`, `changes_requested`, `rejected` y `converted`.
- El cliente solo edita borradores y solicitudes devueltas para corrección. Al reenviar una corrección, la solicitud vuelve a verificación administrativa.
- Asignar el primer arquitecto inicia la revisión técnica opcional. Si se retira el último arquitecto, la solicitud regresa a verificación administrativa; el administrador puede decidir con o sin asignaciones.
- Solamente administradores y arquitectos asignados consultan la cola técnica. El arquitecto registra una recomendación con motivo; el administrador conserva la decisión final.
- El drawer de solicitudes muestra la decisión de reunión persistida en `meetingRecommendation` de la revisión más reciente. `projectRequestMeetingRecommendation.js` centraliza etiquetas y temas: `SCHEDULE_MEETING` → “Agendar reunión” (`Info`, visto bueno), `DO_NOT_SCHEDULE_MEETING` → “No agendar reunión” (`Danger`, X). La decisión no se deriva de `recommendation` (workflow) ni de `note` (justificación); históricos sin reunión usan un fallback neutral.
- La baja compatibilidad del drawer sigue `getCompatibilityPresentation` y el nodo Figma `3727:677617`: círculo `Danger`. “Información completada” es una barra real (`completeness` de la API): `Success` solo al 100 % y `Warning` si falta alguna pregunta aplicable, sin umbrales intermedios. “Viabilidad financiera” usa `ProjectRequestFinancialMetric`, compartido entre detalle y drawer: barra animada con porcentaje entero de la API, sin subtítulo de prototipo. El backend calcula 100 menos las deducciones financieras vigentes, una vez por causa. El color sigue el estado: sin conflictos usa `success-200`, revisión o información insuficiente `warning-200`, y riesgo elevado `danger-200`. Sin score se muestra “Información no disponible”, sin inventar un 0 %. El drawer conserva los motivos en una lista accesible (`aria-label` “Motivos de la evaluación financiera”). Ninguna de las dos se deriva del nivel de compatibilidad (`utils/projectRequestMetrics.js`). Conservar las animaciones, los tokens claro/oscuro y la geometría del drawer.
- El formulario técnico exige elegir explícitamente la reunión mediante un campo separado de las tres acciones de workflow. No preselecciona una reunión, conserva su borrador ante errores y bloquea controles durante el guardado. La decisión administrativa no muestra ni envía este campo.
- Recomendación técnica del arquitecto (Figma «Dashboard ARQ» 3727:618270; modales 3727:618383 aprobación, 3727:618488 rechazo y 3727:618593 / 3727:618261 más información). `ProjectRequestWorkflowModal` en modo `review` (680 px) muestra el detalle con tres botones: «Recomendar rechazo» (Danger Outline), «Recomendar solicitar más información» (Info Outline) y «Recomendar aprobación» (Primary Solid). Por debajo de 640 px se apilan a todo el ancho.
  - Cada botón abre `ProjectRequestRecommendationContent`: contenedor de 400 px, `IconContainer` M sólido (`SuccessSolid`, `DangerSolid`, `InfoSolid`), título h6, descripción b3, campo de 130 px con el ejemplo de Figma, ayuda y X. El pie tiene «Cerrar» y «Siguiente».
  - La ayuda se dibuja fuera del `TextArea` y es permanente. Si se ocultara con el foco, el diálogo centrado cambiaría de alto bajo el puntero y un clic en X o «Cerrar» se perdería.
  - «Siguiente» valida la justificación (10–2000 caracteres, igual que el backend) y abre el paso de reunión con `MeetingRecommendationField` (opciones a todo el ancho), «Volver» y «Enviar». Figma no dibuja este paso; usa el mismo contenedor.
  - «Cerrar», X y Escape vuelven al detalle sin guardar y descartan el borrador.
  - Un error del guardado se muestra en el paso de reunión, conserva la justificación y la elección, y bloquea envíos repetidos.
  - La recomendación se guarda con `PUT /project-requests/:id/review` (`recommendation`, `note`, `meetingRecommendation`) y no cambia el estado de la solicitud. Las decisiones, la creación del proyecto y el modal «Solicitud aprobada» (3727:677374, con el contacto del cliente) son exclusivos del administrador.
  - El modal «Motivo del rechazo» (3727:683879) pertenece a Gestión de archivos, no a las solicitudes.
- Rechazo del administrador: Figma ADMIN no dibuja este modal, así que `ProjectRequestRejectionContent` replica el rechazo del arquitecto (3727:618488): 400 px, `IconContainer` `DangerSolid`, «¿Deseas rechazar la solicitud?», motivo obligatorio (10–2000 caracteres) con ayuda permanente, X y pie «Cancelar» / «Rechazar» (Danger Solid). Es una decisión: sus textos nunca hablan de recomendación y el motivo se comunica al cliente. Se guarda con `PATCH /admin/project-requests/:id/decision`.
- Aprobación del administrador: «Aprobar» pide confirmación con el diálogo estándar de `Modal` en alineación `Centered` (Figma `2061:24296`), en verde como `StatusConfirmationModal`: `ModalDialog` de 400 px con `TickCircle` `success-200`, «¿Deseas aprobar la solicitud?», «Se creará el proyecto «…» y luego podrás coordinar la reunión inicial con el cliente.», X y «Cancelar» / «Aprobar» (tema `Success`, «Aprobando...» durante el envío). El foco inicial va a «Cancelar» y un error del servidor aparece bajo la descripción sin cerrar. Confirmada la aprobación, el modal sigue abierto (`keepOpenAfter` de `useProjectRequestWorkflowSelection`, `completedAction="approve"`) y muestra «Solicitud Aprobada» (Figma `3727:677374`) con `ProjectRequestClientContactContent` (`purpose="approve"`): correo y teléfono con «Enviar correo», «Abrir WhatsApp» y copia para coordinar la reunión inicial; «Cancelar» y «Finalizar» solo cierran, porque la decisión ya se guardó.
- Aprobar, rechazar o solicitar correcciones corresponde exclusivamente al administrador y se permite desde pendiente de verificación o en revisión. No se exige arquitecto asignado ni revisión registrada para decidir; las revisiones existentes siguen disponibles como información complementaria.
- Correcciones y rechazo son decisiones diferentes: `changes_requested` vuelve a habilitar la edición del cliente; `rejected` es final y permite iniciar una solicitud nueva reutilizando los datos.
- El rechazo conserva responsables, datos y archivos como historial y siempre muestra al cliente un motivo (`rejectionReason`). Las notas internas (`internalReviewNotes`) y las justificaciones del arquitecto nunca se exponen al cliente.
- La aprobación crea el proyecto y convierte la solicitud de forma atómica. La solicitud conserva `converted_project_id` para impedir conversiones duplicadas y permitir navegar al proyecto resultante.
- Toda transición se valida en backend, se registra en auditoría y genera una notificación al cliente cuando existe una decisión administrativa.
- «Solicitud recibida» del cliente (Figma `3727:543692`, `ProjectRequestReceivedView`): contenido centrado de 850 px, separación de 48 px y evaluación de 428 px dentro de una columna de 445 px. Los divisores usan el SVG local del diseño como máscara con el token neutral del tema. Las cinco etapas («Solicitud enviada», «Evaluación preliminar», «Revisión», «Primer contacto», «Propuesta inicial») se distribuyen con ancho mínimo de 150 px y separación de 24 px; se envuelven sin ocultarse en pantallas pequeñas. El modelo `utils/projectRequestStages.js`, compartido con la consulta administrativa, conserva el estado real y no completa contacto ni propuesta por aprobar la solicitud. La compatibilidad usa el porcentaje entero y tema de `getCompatibilityPresentation`; sin evaluación muestra el estado pendiente. Conserva revelados y acciones de consulta y regreso. Es la pantalla de **seguimiento**: solo se usa en `pending_verification` y `pending_review` (`isProjectRequestUnderEvaluation`) y no muestra aprobaciones, rechazos ni motivos. No muestra las observaciones del algoritmo de compatibilidad: son internas de la revisión y la API del cliente solo devuelve nivel y puntuación (`clientCompatibility`).
- «Estado de la solicitud» del cliente (Figma `3727:543790`, `ProjectRequestStatusView`): pantalla de **decisión** para `converted`, `rejected` y `changes_requested`. Comparte con «Solicitud recibida» el divisor y la sección «Estado actual» (`ProjectRequestProgressParts.jsx`) y conserva la estructura del nodo: encabezado h3 «Estado de la solicitud» / b1, sección de dos columnas (título h7 `text-200` a la izquierda y columna de 445 px, mínimo 300 px, con texto h8 `text-300`), etapas y pie. `getProjectRequestDecisionPresentation` adapta la sección al estado: aprobada → «Primer contacto» y el siguiente paso para coordinar la reunión inicial (Figma afirma que se envió un correo; la solicitud no registra esa comunicación, así que el texto no lo da por hecho); rechazada → «Motivo del rechazo» con `rejectionReason` completo (sin truncar, conserva saltos de línea); correcciones → «Información solicitada» con `correctionReason`. El motivo se elige **por estado** (`getProjectRequestClientReason`), nunca por disponibilidad: el backend conserva `correction_reason` al rechazar, y un rechazo no debe mostrar correcciones antiguas. Si falta, se muestra un texto neutral en `text-100`. Etapas: «Revisión» Aprobada/Rechazada/Correcciones solicitadas; tras un rechazo, «Primer contacto» y «Propuesta inicial» quedan «No aplica»; tras aprobar siguen «Pendiente» hasta que existan eventos reales. Pie: «Ver solicitud» (Outline) y «Volver al Dashboard» (Solid, como Figma); si el estado tiene acción propia («Ver proyecto», «Crear nueva solicitud» o «Corregir solicitud»), esa acción es la principal (Solid), «Volver al Dashboard» pasa a Outline y en móvil la principal ocupa su propia fila.
- Consulta persistente del cliente (`/solicitudes/:projectRequestId`, `ProjectRequestStatusPage`): identifica la solicitud por id y la lee con `GET /project-requests/:id` (`useProjectRequestDetail`), sin depender de `location.state`, de modo que sobrevive a recargas, al regreso desde el dashboard y a un nuevo inicio de sesión. Elige «Solicitud recibida» o «Estado de la solicitud» por el estado real; «Ver solicitud» abre la consulta de solo lectura con la misma lectura. Carga con `Loader preset="projectRequestStatus"` (geometría de ambas pantallas); el 404 del backend (inexistente o de otro cliente, que no se distinguen) muestra «No encontramos esta solicitud» sin reintento; conexión y errores del servidor ofrecen «Reintentar». Un borrador redirige al formulario. Tras enviar el formulario se navega a esta ruta con `replace`. Formulario y consulta comparten `ProjectRequestPageShell` (riel, navbar y drawer); la consulta navega sin confirmación porque no hay datos que perder.
- Rechazada como historial: la solicitud rechazada es de solo lectura. «Crear nueva solicitud» abre el formulario precargado (`initialRequest`); como `rejected` no es un estado recuperable, `useProjectRequestDraft` crea un borrador nuevo y la rechazada no se modifica. «Corregir solicitud» reabre la misma solicitud `changes_requested`.
- «Mis proyectos» (`HomeProjectRows`, `pages/home/utils/projectRequestRowActions.js`): la acción estándar de toda solicitud, en cualquier estado, es «Ver solicitud», que navega a `/solicitudes/:id` (allí están el motivo, la decisión y la acción propia del estado, como «Corregir solicitud» o «Crear nueva solicitud»). Solo una solicitud `converted` con el proyecto ya disponible (`convertedProjectAvailable`, no un borrador interno) añade «Ver proyecto» como acción principal (Solid) y «Ver solicitud» pasa a Outline. El texto de apoyo de la fila es el motivo del estado vigente o un texto neutral; se recorta a una línea porque su acción abre el texto completo. La miniatura (`ProjectImage` con `getProjectRequestImageSource`) es la imagen más reciente adjunta a la solicitud; aprobada, la del proyecto creado, que empieza siendo la de la solicitud (sus adjuntos pasan al proyecto) y cambia cuando se suben imágenes nuevas al proyecto. Sin imágenes se mantiene el placeholder neutral.
- Drawer administrativo «Detalles de Solicitud» (Figma `3727:677617`): conserva «Recomendación» y «Justificación» de la revisión técnica y, solo en `rejected`, añade «Motivo del rechazo» como `RequestDetailField` independiente con `rejectionReason` (con su separación de 24 px; «Motivo no disponible» si falta). Si el administrador decidió sin revisión técnica, recomendación y justificación conservan sus estados vacíos. El mismo drawer se abre desde el dashboard y desde «Ver resumen & recomendación» de la consulta administrativa.

- «Editar solicitud» (ruta diferida `/solicitudes-proyecto/:projectRequestId/editar`, solo `admin`; se abre con el lápiz de Gestión de proyectos): es el mismo formulario de creación, no una copia. Las secciones viven en `ProjectRequestFormSections` y el estado en `useProjectRequestForm`, que comparten `ProjectRequestPage` (creación del cliente) y `AdminProjectRequestEditForm`; solo cambian el encabezado («Editar solicitud»), las acciones («Cancelar» y «Guardar cambios», sin «Limpiar formulario» ni código de validación) y la navegación, que es la administrativa (`InternalDashboardLayout`, breadcrumb con el contexto de regreso y «Solicitud»), nunca `ProjectRequestPageShell`. La página lee `GET /admin/project-requests/:id/form` con `Loader preset="projectRequestForm"` (geometría del formulario) y solo entonces monta el formulario con los datos reales; inexistencia, permisos y conexión usan los estados de la consulta y una solicitud no editable se explica con `EmptyState` y «Ver solicitud». En edición, `retainHiddenAnswers` retiene las respuestas condicionales que se ocultan al cambiar el tipo o la respuesta del inmueble y las restaura si su sección vuelve a aplicar (nunca se envían ocultas); la creación conserva su comportamiento. «Guardar cambios» se habilita solo con cambios reales (huella del cuerpo que se enviaría), valida con las mismas reglas, evita envíos duplicados y vuelve a la consulta con `replace` y el aviso «Solicitud actualizada»; los errores (validación, permisos, conflicto de versión o de estado, con «Recargar») se muestran con `AlertToast` sin perder lo ingresado. Salir con cambios pide confirmación (`useUnsavedChangesGuard` y `ProjectRequestCancelModal`). Los adjuntos guardados se muestran como «Adjunto de la solicitud» sin acciones: la edición no añade ni elimina archivos. Creación y edición comparten el encabezado `ProjectRequestFormHeader` (título, subtítulo y dato lateral opcional).
- Revisiones técnicas desactualizadas (marca `reviews[].outdated`/`hasOutdatedReviews` del backend, nunca `updatedAt`): la consulta muestra un `Alert` Warning «Revisiones desactualizadas» en «Revisiones técnicas» y una `Badge` Neutral «Anterior a los últimos cambios» en cada revisión afectada, que sigue visible; el drawer de resumen muestra el mismo aviso. «Aprobar» abre entonces `ProjectRequestOutdatedApprovalContent` (400 px, como el rechazo) en lugar de la confirmación simple: «Aprobar de todos modos» solo se habilita con la casilla de confirmación y exige una justificación de al menos 10 caracteres, que queda auditada. Si el backend responde 409 `PROJECT_REQUEST_REVIEWS_OUTDATED` a una copia sin la marca, el modal pasa a esa confirmación y la consulta se relee. Utilidades en `utils/projectRequestOutdatedReviews.js`.
- Consulta administrativa (Figma `3727:687188`, ruta diferida `/solicitudes-proyecto/:projectRequestId`, solo `admin`): reutiliza `ProjectOverviewHeader` con `variant="request"` (indicador circular = compatibilidad entera 0–100 con su tema, de 96 px y de 64 px en móvil; sin evaluación se oculta; título h3 48/58 y en móvil h4 24/30 con categoría b1 18/21; cinco etapas con tono `current` para la etapa en curso: en tablet, 768–1023 px, se muestran cuatro —la ventana más temprana que contiene la etapa en curso, Figma 3727:687575— y en móvil dos a partir de la etapa en curso; la variante por defecto del detalle de proyecto no cambia), la fila de indicadores (viabilidad financiera e información completada como barras de porcentaje entero de la API) y `ProjectRequestSummaryContent` con `variant="admin"`, compartido con la consulta del cliente: la tarjeta sigue Figma 3727:687225 (sin el campo de estado y con valores `text-100`). El estado vigente, los responsables y las revisiones técnicas se muestran en la sección complementaria «Gestión de la solicitud» (`AdminProjectRequestTeam`), debajo del bloque diseñado, separada por un divisor y con su misma retícula de dos columnas. Adjuntos (`ProjectRequestAttachmentPreview`, área de 150 × 90 con radio 4 y elevación E2): los vídeos muestran un fotograma real con el degradado y el icono de reproducción de Figma, obtenido con el mecanismo de la galería (`useVideoThumbnailState`, lectura parcial del endpoint autenticado) solo cuando la tarjeta se acerca al viewport (`useNearViewport`); las imágenes (JPEG y PNG) muestran la propia imagen recortada al área, cargada en diferido desde el endpoint autenticado que la sirve en línea, y los documentos usan la presentación por tipo (también como respaldo mientras carga o si falla). Lo comparten la consulta administrativa y la del cliente. «Ver resumen & recomendación» abre el drawer `AdminRequestDetailsDrawer` con `showActions={false}`; los datos del cliente se leen solo al abrirlo. En el drawer del dashboard, «Ver solicitud» navega a esta vista con el dashboard como contexto de regreso (un enlace directo vuelve al dashboard) y el menú de acciones conserva las tres decisiones de Figma (Aprobar, Solicitar más información, Rechazar), que abren el modal de decisión con la acción preseleccionada; se deshabilitan cuando el estado no admite decisión. Carga con `Loader preset="adminProjectRequest"` y estados de inexistencia, permisos, conexión y reintento con `EmptyState`.
- Sincronización de solicitudes (sin tiempo real; no se usa SSE ni sondeo periódico): tras una operación confirmada, la vista se actualiza con la respuesta de la API, invalida las lecturas relacionadas (`invalidateAdminDashboardOverview` vacía la caché del overview y descarta lecturas iniciadas antes del cambio) y relee en segundo plano, conservando lo mostrado. Asignar responsables relee overview, métricas y cola (la respuesta no incluye el estado); decidir retira la solicitud de «Nuevas solicitudes», relee overview, métricas, cola y proyectos. Un conflicto de estado (`PROJECT_REQUEST_INVALID_STATE`, `PROJECT_REQUEST_CLOSED`, `PROJECT_REQUEST_NOT_FOUND`: otra persona ya decidió) relee sin cerrar el modal ni perder el borrador. `useResumeRevalidation` revalida el dashboard y la consulta administrativa al volver a la pestaña (como máximo cada 30 s) o al recuperar la conexión; cada visita a la consulta lee el estado vigente. Solo se aplica la respuesta de la lectura más reciente. Avisos con `AlertToast`: `Success` únicamente tras la confirmación de una operación propia («Responsable asignado», «Revisión guardada», «Correcciones solicitadas», «Solicitud rechazada», «Solicitud aprobada» con «Proyecto creado correctamente.»); `Info` «Solicitud actualizada» para cambios de otras personas confirmados por una nueva lectura; `Danger` con «Reintentar» si la revalidación falla, conservando la información mostrada. Si la solicitud dejó de existir o de estar autorizada, la consulta muestra su estado de error. Reglas en `utils/projectRequestSync.js`.
- Barra de acciones de la consulta (Figma 3727:687569 en 1024 px; escritorio 3727:687292; tablet 3727:687677; móvil 3727:687788; «Crear cotización» en 5749:491810): «Ver resumen & recomendación» (Primary Outline) a la izquierda; a la derecha, Rechazar (Danger Outline), Solicitar más información (Info Outline) y Aprobar (Primary Solid). Por debajo de 1024 px el resumen ocupa su fila, centrado con un máximo de 311 px, y las acciones comparten el ancho; en móvil Aprobar pasa a su fila. La barra es hija directa del contenedor de scroll de `InternalDashboardLayout` y ocupa todo su ancho, como la superficie de Figma (1364 px en escritorio, 948 en 1024, 638 en tablet vertical y 375 en móvil), con la superficie a 24 px del borde (16 en móvil); `sticky bottom-0` la mantiene al pie mientras se desplaza el contenido y, al final, ocupa su propio espacio sin tapar el último contenido. La disponibilidad sale del estado (`utils/projectRequestAdminActions.js`, compartido con el menú del drawer): `pending_review` y `pending_verification` habilitan las tres, incluso sin arquitectos asignados; `changes_requested`, `rejected` y `converted` no ofrecen decisiones. Una solicitud convertida con proyecto vigente ofrece «Ver proyecto» (Primary Outline) y «Crear cotización» (Primary Solid, en la posición de Aprobar). El backend valida el estado vigente y aplica la decisión directamente, sin exigir revisión técnica; la interfaz no reconstruye reglas de autorización.
- Decisiones desde la consulta: reutilizan `ProjectRequestWorkflowModal`: «Rechazar» abre `ProjectRequestRejectionContent` (motivo obligatorio), «Solicitar más información» y «Aprobar» abren `ProjectRequestClientContactContent` (solo contacto, «Finalizar»); sin acción explícita (aviso de inicio de sesión) el modal muestra el detalle con las tres acciones y «Cancelar», sin campos ni «Confirmar decisión». Contrato de teclado de `useDialogKeyboard`; y `submitAdminRequestDecision`; el estado del modal lo aporta `useProjectRequestWorkflowSelection`, compartido con la cola de los dashboards, sin leer la cola. Tras la confirmación, la vista aplica el estado devuelto, invalida el overview (cola, métricas y proyectos se leen al volver al dashboard) y relee el detalle en segundo plano con `fresh` (sin reutilizar una lectura iniciada antes de la decisión) para incorporar el proyecto creado, cuyo slug no viene en la respuesta. Un conflicto de estado conserva el modal y su borrador, relee y avisa con «Solicitud actualizada».
- «Solicitar más información» (Figma `3727:677375`, componente modal dentro del dashboard) reutiliza `ProjectRequestWorkflowModal` con `ProjectRequestClientContactContent` (`purpose="changes_requested"`) cuando el administrador elige `changes_requested`. Respeta el contenedor centrado de 531 px, el icono, las filas de «Correo» y «Teléfono», los botones «Enviar correo», «Abrir WhatsApp», copia individual y el pie «Cancelar»/«Finalizar». `useAdminRequestClient` consulta el usuario solicitante por `requestedBy` únicamente al abrir: los contactos pueden faltar o fallar sin bloquear el flujo, y nunca se muestran datos de prototipo. Correo abre un borrador `mailto:` y WhatsApp abre `wa.me` solo con prefijo internacional; copiar usa el portapapeles del navegador. Ninguna acción de contacto envía mensajes ni cambia el estado. Como en Figma, no tiene campos: el backend requiere `reason` de 10 a 2000 caracteres, así que «Finalizar» envía el motivo estándar `PROJECT_REQUEST_CHANGES_REQUESTED_REASON` (el equipo contactará al cliente por correo o WhatsApp) y confirma `request_changes` desde la API y notifica al cliente únicamente al guardar; «Cancelar» no muta. Conservar estado de carga, error y reintento de contacto, accesibilidad, responsive y temas.

- «Crear cotización» abre el editor existente en `/servicios-cotizaciones/cotizaciones/nueva?proyecto={id}`: el editor lee el proyecto creado (`GET /projects/:id`) y empieza con su cliente y el propio proyecto, sin conceptos. No existe relación persistente entre cotización y solicitud ni se guarda nada al abrir el editor; solo se ofrece en solicitudes convertidas, porque la cotización exige cliente y proyecto y el proyecto nace con la aprobación (ofrecerla antes crearía un proyecto Draft paralelo al que generaría la aprobación).

### Estados de usuarios administrativos

- La tabla de gestión de usuarios muestra un máximo de 10 usuarios reales por página. La API y el frontend aplican el mismo límite y la navegación continúa mediante cursor; cuando existen menos de 10 resultados no se crean filas vacías ni datos de demostración.
- El modal “Nuevo usuario” mantiene sus acciones en un footer separado por un borde superior. “Cancelar” usa `Button` primario `Outline` y “Crear usuario” usa `Button` primario `Solid`; ambos ocupan el mismo ancho con `16px` de separación en escritorio y se apilan a ancho completo en móvil. En staging, la creación persiste sin depender del correo. Después muestra el modal centrado “Usuario creado correctamente” con icono de seguridad y acciones “Cancelar” y “Aceptar”. El enlace de activación por correo pertenece a una etapa futura y, hasta implementarla, la interfaz no debe afirmar que fue enviado.
- El icono de vista de cada fila abre el drawer compartido de detalles del usuario. El panel consulta el registro seleccionado por identificador y muestra rol, fecha de creación, identidad, empresa, correo, teléfono, proyectos asociados y notas internas reales; nunca completa campos ausentes con datos de demostración. Debe conservar estados de carga, error recuperable y ausencia de datos, cerrarse con `Escape` o al seleccionar el overlay y adaptarse al ancho móvil. El encabezado y el footer de acción permanecen visibles; únicamente el contenido central se desplaza, de modo que la acción “Editar” siempre quede accesible. En su jerarquía tipográfica, el título usa `--color-text-50`, las etiquetas usan `--color-text-300`, los valores usan `--color-text-200` y el texto auxiliar del área de notas usa `--color-text-100`, de acuerdo con Figma.
- Las notas del drawer son privadas por administrador: solo su autor puede consultarlas, modificarlas o eliminarlas y esta restricción debe aplicarse también en backend. El `TextArea` permanece visible como compositor y utiliza la acción compartida con flecha; `Enter` guarda y `Shift+Enter` crea una nueva línea. La vista inicial muestra como máximo las dos notas más recientes en una lista compacta. Cada fila agrupa las acciones de editar y eliminar; eliminar requiere confirmación. Cuando existen más, “Mostrar más (N)” abre una lista paginada con altura limitada y scrollbar. Las operaciones correctas actualizan la interfaz sin mostrar alerts; los alerts compartidos se reservan para errores.
- En el cuerpo de la tabla de gestión de usuarios, el rol se presenta con `Badge` en tema `Brand 1`, variación `Simple` y tamaño `S`; la celda conserva `24px` de padding horizontal y `16px` vertical según el componente de Figma.
- La celda de nombre de cada usuario debe mostrar su foto de perfil real mediante la URL autenticada del recurso cuando `hasProfilePhoto` sea verdadero. Las iniciales o el icono correspondiente al rol se utilizan únicamente como fallback si no existe una foto o si su carga falla; nunca deben sustituir preventivamente una imagen disponible.
- Un usuario `active` puede suspenderse temporalmente (`blocked`) o deshabilitarse de forma indefinida (`inactive`).
- Un usuario suspendido muestra las acciones “Reactivar” y “Deshabilitar”; un usuario deshabilitado muestra únicamente “Habilitar”.
- Las acciones individuales “Habilitar” y “Deshabilitar” utilizan el mismo icono de bloqueo para conservar su relación visual; “Reactivar” mantiene el icono de usuario habilitado por corresponder a una suspensión temporal.
- Reactivar o habilitar devuelve la cuenta a `active`. Suspender o deshabilitar impide el acceso y excluye al usuario de nuevas asignaciones, sin eliminar su historial ni sus asignaciones existentes.
- Toda transición requiere un modal de confirmación. Los alerts de éxito o error solo se muestran después de confirmar y recibir el resultado de la API.
- El frontend adapta las acciones al estado actual y el backend valida la transición; nunca se depende únicamente del texto o la disponibilidad visual del menú.
- Al seleccionar uno o más usuarios, el footer muestra las acciones masivas centradas entre el contador y la paginación. Sin selección, ese grupo de acciones no se renderiza.
- “Suspender” actúa únicamente sobre usuarios activos; “Deshabilitar” actúa sobre usuarios activos o suspendidos; “Activar” actúa únicamente sobre usuarios suspendidos o deshabilitados. Una cuenta que ya se encuentra en el estado solicitado no genera una petición redundante.
- La cuenta del administrador autenticado se excluye de cualquier cambio masivo. Cada botón permanece deshabilitado cuando la selección no contiene al menos un usuario elegible para esa transición.
- Las acciones masivas reutilizan el modal de advertencia antes de ejecutarse, bloquean envíos equivalentes mientras están en curso y muestran el alert compartido de éxito, error o resultado parcial. Los usuarios actualizados se deseleccionan; los que fallen permanecen seleccionados para permitir un reintento.

### Navegación superior persistente

- Ninguna animación existente se elimina ni desactiva sin una petición explícita del usuario para ese efecto. Los cambios de layout, spacing o scroll deben conservar las demás animaciones. El navbar responde tanto a desplazamientos nativos como a gestos consumidos por el selector; sigue funcionando cuando crece el contenido. Solo el foco de teclado mantiene el navbar visible durante la navegación, no el foco residual de un clic. Se conserva el soporte existente de movimiento reducido.

- En Servicios y Proyectos destacados, el padding superior de sección usa `--spacing-gap-9` (64 px) para reservar el navbar. Servicios adapta sus separaciones a la altura disponible mediante `ServicesSection.css`: compacta el padding vertical del encabezado, elimina el padding vertical duplicado del selector y ajusta sus gaps y el tamaño proporcional de la imagen. Conserva tipografía, padding horizontal y efectos de aparición. La sección tiene una altura mínima de un viewport, pero permite crecer y hacer scroll en ventanas demasiado pequeñas sin recortar contenido. El encabezado de Proyectos conserva `--spacing-gap-8`; en móvil ambos encabezados conservan 16 px horizontales. Los gaps internos de 24 px entre textos permanecen independientes del padding de sección.

- Servicios y el encabezado de Proyectos destacados forman un flujo de scroll continuo sin saltos por sección. Todos los encabezados de sección, excepto el video, deben conservar el mismo revelado de Arquitectura, Construcción e Interiorismo: una máscara abre de arriba hacia abajo sobre texto fijo, con la transición compartida de `sectionReveal.js` (spring de 0.9 s, rebote 0.12 y espera de 0.1 s al aparecer). Servicios, cada proyecto destacado y Procesos revelan su título automáticamente al entrar; una vez revelado, permanece abierto mientras cualquier parte de su sección o panel intersecte el viewport y solo se reinicia cuando ese ámbito sale completamente. Este reveal no constituye una fase de navegación ni bloquea wheel, teclado o touch. Estas secciones reutilizan `SectionTitleReveal`; no usan desplazamientos por línea, stagger ni scrub. Movimiento reducido muestra el contenido inmediatamente. Se conservan el gradiente animado del título y la geometría. Únicamente el segundo contenedor de Servicios aparece desde el montaje sin revelado: su recorrido interno por rueda y touch permanece activo, manteniendo la posición mientras cambian categoría, imagen e indicador. El recorrido captura rueda únicamente dentro del layout de lista e imagen, incluidos los gestos continuos, y mantiene el indicador lateral y el cambio de imagen. Fuera de ese contenedor el scroll queda libre. Al llegar a la última opción y finalizar su transición, el siguiente gesto descendente libera el scroll, incluso si se llegó mediante clic o teclado; no obliga a visitar opciones omitidas. Subir desde la primera categoría permite volver hacia el video. Clic y teclado siguen disponibles, y la selección se conserva al desplazarse entre secciones.
- Las galerías de imágenes de Proyectos destacados conservan sus seis imágenes, composición bento, geometría y máscara de aparición compartida. Las imágenes son contenido no interactivo y no abren modal por clic. Al llegar al final de cada panel, la card grande de la columna central se expande mediante progreso scrubbed controlado por wheel, trackpad, touch o teclado; las demás cards salen progresivamente y la protagonista termina sin margen en `100vw × 100dvh`. El proyecto permanece activo durante todo el scrub y solo habilita la transición compartida al siguiente panel después de alcanzar fullscreen. Al regresar, el proyecto anterior entra en fullscreen y el gesto ascendente contrae la imagen hasta coincidir exactamente con su card antes de devolver el scroll nativo. La geometría se mide desde el DOM y se recalcula en resize/orientation change; movimiento reducido omite el scrub sin bloquear la navegación. La interacción de videos de Procesos conserva su click, modal, reproducción y transición independientes. El navbar actualiza la sección activa por la posición real del contenido y mantiene la navegación directa.
- La introducción y el video conservan sus pasos y bloqueos originales. Al subir y cruzar el inicio de Servicios se activa la transición completa al video, sin esperar a recorrerlo mediante scroll normal. Durante esa transición se bloquean nuevos gestos y después se restablece el efecto interno del video; movimiento reducido realiza el cambio inmediatamente. Redimensionar la ventana no activa este regreso. Ctrl+rueda conserva el zoom y el foco de teclado mantiene visible el navbar. La ruta `/servicios` sigue redirigiendo a `/#services`.

- Los estados del menú público siguen Figma `4925:10028` (fondo oscuro) y `4925:9786` (fondo claro): normal sin subrayado; hover con texto gris (`text-200` del contexto oscuro o `primary-400` para fondo claro) y subrayado de 2 px en el color base; seleccionado con texto y subrayado en el color base. La selección prevalece sobre hover. El color base es blanco sobre oscuro y `primary-300` sobre claro. Estos colores dependen del fondo detectado, dentro del contexto oscuro que conserva el header; el foco de teclado mantiene su indicador visible.

- El header público adapta el logo y los enlaces a la luminancia del fondo bajo su posición, según las variantes de Figma `4922:8080`. `useHeaderBackground` centraliza el muestreo de colores e imágenes locales con recorte `object-cover` centrado, con histéresis para evitar parpadeos. Hover, selección y foco conservan el contraste. El botón de contacto mantiene su variante original. Los degradados negros declaran sus tres opacidades en `data-navbar-scrim`; las superficies complejas con máscaras SVG pueden declarar `data-navbar-background="dark"` o `"light"`. Los medios no legibles por CORS conservan la variante anterior. El muestreo no realiza peticiones ni persiste píxeles, omite pestañas ocultas y libera sus recursos al desmontarse.




- Los títulos de Arquitectura, Construcción e Interiorismo comparten el anclaje del nodo Figma `4848:6515`: bloque de 385 px centrado verticalmente en cada sección, máscara a 65 px de su borde superior y texto a 89,5 px dentro de la máscara. El revelado amplía la máscara de 57 a 255 px sin desplazar el título. No limitar la posición vertical con un `clamp` en píxeles: debe seguir el centro de la sección al cambiar la altura de ventana.

- El navbar público muestra únicamente «Contáctanos» como acción derecha, según el nodo Figma `4781:135050`. Reutiliza `Button` Primary/Solid/S con ancho al contenido, padding de 8 px, radio de 8 px y tipografía `text-heading-8`; su altura se ajusta al contenido sin borde. Sustituye los accesos a registro e inicio de sesión. El destino de contacto permanece pendiente y se comunica mediante `aria-disabled` hasta conectarlo.



- El navbar comienza a reaparecer con el primer gesto ascendente de rueda, trackpad, pantalla táctil o teclado, incluso si una animación consume el gesto sin cambiar `scrollTop`. Una transición descendente en curso no debe ocultarlo de nuevo mientras la última intención del usuario siga siendo subir. Esta detección pertenece al hook compartido `useScrollDirectionVisibility`.


- Todas las pantallas del entorno autenticado deben renderizar `EnvironmentNavigationBar`; las páginas no pueden importar directamente `ui/NavigationBar/NavigationBar.jsx` ni recrear el navbar con JSX o estilos locales.
- `EnvironmentNavigationBar` es la única fuente de verdad para la variante, fecha, ancho máximo, espaciado responsive, botón de notificaciones y visibilidad del menú móvil. Una página solo puede proporcionar los callbacks funcionales y el estado activo de sus acciones; no puede sobrescribir `variant`, `utilityText`, `showUtilityMenu` ni `className`.
- La campana debe abrir el panel compartido `EnvironmentNotificationsDrawer` y permanecer funcional en cualquier pantalla donde aparezca el navbar. No se permiten implementaciones particulares del panel por página.
- Cualquier cambio visual o funcional del navbar que deba afectar al entorno se implementa una sola vez en `EnvironmentNavigationBar` y debe conservar el mismo resultado para cliente, arquitecto y administrador.
- Todo navbar, tanto público como autenticado, debe ocultarse suavemente al desplazarse hacia abajo y reaparecer al desplazarse hacia arriba. El comportamiento se implementa mediante `useScrollDirectionVisibility`, debe detectar el contenedor desplazable más cercano y no puede duplicarse ni desactivarse localmente; únicamente se omite el movimiento cuando el usuario solicita movimiento reducido.

### Navegación lateral persistente

- Los destinos disponibles en `SideNavigation` se definen de forma centralizada por rol y deben conservarse en todas las pantallas del entorno autenticado del usuario.
- Una página no puede ocultar, omitir ni reconstruir parcialmente botones autorizados como Panel, Solicitudes, Ver más proyectos o Configuraciones.
- Los accesos exclusivos de un rol solo se muestran a usuarios autorizados. Por ejemplo, Solicitudes pertenece al entorno del cliente y debe aparecer en todas sus vistas, pero no enlazarse desde roles sin acceso a esa ruta.
- Los accesos dinámicos a proyectos pueden variar según los proyectos disponibles, sin alterar los destinos persistentes del rol.
- La navegación responsive se compone con `ResponsiveSideNavigation` y `useMobileNavigationDrawer` (Figma `3727:678728` cerrado y `3727:544029` abierto). Desde 768 px se muestra el riel persistente expandible; en móvil, el riel se oculta y el botón “Abrir menú” de `EnvironmentNavigationBar` abre un drawer modal de 312 px (`min(312px, 100vw - 32px)`) sobre `SideOverlayDrawer`, con la variante `drawer` de `SideNavigation`: logo centrado, sin botón de expansión y botón principal de 52 px con `--radius-3`.
- El drawer se cierra con el overlay, `Escape`, el botón de cierre accesible por teclado, al navegar o al alcanzar 768 px. Mantiene el foco dentro del panel, lo devuelve al botón de menú y bloquea el scroll del body mientras está abierto. Su apertura es independiente de la expansión del riel: abrir o cerrar el drawer nunca cambia el estado de tablet o escritorio. Ninguna página debe recrear este patrón con estados o drawers locales; todas las páginas autenticadas pasan `onMenuClick={mobileNavigation.open}` y `mobileMenuExpanded={mobileNavigation.isOpen}` al navbar.
- En móvil, `EnvironmentNavigationBar` aplica la barra de Figma `3727:678728`: 68 px de alto, 16 px laterales, botones de 44 px, fecha en Headings/h8 con día y mes capitalizados (`utils/environmentDate.js`) y línea inferior interna.
- Las vistas internas (dashboards de administrador y arquitecto, Gestión de usuarios, Gestión de proyectos y Gestión de archivos) se componen exclusivamente con `layouts/InternalDashboardLayout.jsx` y `useDashboardNavigation`; indican su destino con `activeItemId` y omiten el saludo con `showGreeting={false}`. Ninguna página recrea riel, drawer, navbar ni contenedor de scroll.
- La expansión del riel persistente de **todas** las vistas autenticadas (cliente, arquitecto y administrador, incluidos Configuración, Detalle de proyecto, Galería, Solicitud de proyecto y los ejemplos) pertenece exclusivamente a `hooks/useResponsiveSidebarExpansion.js`: expandido desde 1280 px (`WEB_MIN_WIDTH_PX`), contraído en tablet; cruzar 1280 px restablece el valor del rango y dentro del mismo rango se conserva la elección manual. Ninguna página ni hook de página declara su propio estado inicial ni listener de `matchMedia` para el riel; `tests/sidebarExpansionPolicy.test.js` lo verifica.
- Los anchos del riel persistente son únicos para todo el entorno autenticado y viven en los tokens `--app-side-navigation-collapsed-width` y `--app-side-navigation-expanded-width` de `global.css`: 76 px contraído en todos los rangos donde aparece el riel; expandido 234 px en tablet vertical (768–1023 px) y 312 px desde 1024 px (tablet horizontal, Figma `3727:678726`, y escritorio). `SideNavigation` los consume con su padding de 16 px; ninguna página pasa clases de ancho o padding al riel ni calcula el ancho del contenido en JavaScript: el contenido usa `flex-1`. El drawer móvil conserva su ancho propio de 312 px. Figma no define el riel expandido entre 768 y 1023 px; los 234 px de ese rango son una decisión de producto para dejar ancho suficiente al contenido. Cambiar de ancho al cruzar 1024 px no altera la expansión: la política de `useResponsiveSidebarExpansion` solo restablece el estado al cruzar 1280 px.
- El contenedor de scroll del shell no usa `overflow-x-hidden`: el contenido se adapta al ancho y las tablas anchas desplazan dentro de su propio contenedor. Un desborde horizontal es un error visible, no algo que se recorta en silencio.
- Tablas administrativas anchas (Proyectos, Gestión de proyectos, Usuarios, Tabulador de servicios y Unidades) usan el patrón de la tabla de Proyectos: viewport con `overflow-x-auto` y, bajo él, dentro del contenedor de la tabla, el `ScrollBar` horizontal interactivo del ancho del viewport. La barra nativa se oculta solo porque `ScrollBar` la sustituye (evita dos barras). La medición vive en `useHorizontalScrollBar` (ResizeObserver del viewport, ref por callback que observa la tabla nueva tras carga, vacío o error) y `HorizontalScrollViewport` la compone con `ScrollBar`; Proyectos la reutiliza desde `useAdminProjectsTableScroll`. Sin overflow no hay barra. Contador, acciones masivas y paginación quedan fuera del desplazamiento.
- Las secciones del shell no usan `min-h-0` para encajar en el alto del viewport: crecen con su contenido y el shell desplaza. Encoger una sección recorta tablas con `overflow-hidden`.

Deuda técnica pendiente: `AvatarLabel` puede truncar nombres y correos sin ofrecer una
forma suficiente de consultar el texto completo. No se corrige junto con los anchos del
sidebar: es compartido por su footer, tarjetas de documentos y galerías. Su revisión debe
cubrir todos esos consumidores, accesibilidad con teclado y lectores de pantalla y una
forma de visualizar el contenido completo en móvil, tablet y escritorio.

La validación del sidebar del 12 de octubre de 2026 identificó dos problemas responsive
preexistentes en los formularios de Configuración y Nuevo proyecto, reproducidos también
con los anchos anteriores del riel. A 768 px, Configuración desbordaba 228 px contraído y
386 px expandido; Nuevo proyecto, 34 px expandido. Su causa son las composiciones de
ancho fijo de los formularios, no los tokens del sidebar. La comparación a 1024 px midió
130 px de desborde en Configuración con el riel anterior y 208 px con el aprobado: el
espacio disponible modifica la magnitud de un problema previo. Su corrección corresponde
a una intervención independiente de la validación del contrato del riel.

### Seguimiento de Nuevo Proyecto (Figma 3727:619723)

- Reutiliza `ConfigurationTracking` dentro de `ProjectConfigurationEditor`. No crea otra ruta ni servicios de API: `PUT /admin/projects/:id/configuration/tracking` persiste fechas, fases e hitos existentes.
- `Input` presenta el promedio calculado por `previewProgress`; `InfoHint` explica el mismo peso de las fases planificadas y el efecto de agregarlas o quitarlas. El campo «Avance (%)» aparece en fases en proceso y admite enteros de 0 a 100. Si se deja vacío, se estima al 50 %.
- `DateRangeField` es el calendario compartido de Cotizaciones: `single` para la fecha de entrega e hitos, `range` para el tiempo estimado de cada fase. `align="end"` y `monthsShown={2}` para rangos en escritorio (un mes en móvil), con selección simple de un mes para entrega e hitos, mantienen el calendario compartido de Figma `3727:620116`; sin fechas muestra «Indefinido».
- `ConfigurationSelect` representa el estado de cada fase (pendiente, en proceso, finalizado) y `Button` sus acciones Agregar/Quitar. Los controles comunes viven en `ConfigurationScheduleControls.jsx`, `ConfigurationTracking.jsx` presenta Seguimiento y `ConfigurationSchedule.jsx` conserva Garantías; los estados de todas las filas comparten el contrato de la API.
- «Guardar y continuar» valida nombres y fechas obligatorias de las fases, duplicados exactos, hitos informados y coherencia de la entrega antes de abandonar Seguimiento; el backend valida nuevamente. Se admiten hasta 500 fases por proyecto (límite técnico del contrato para controlar el tamaño del guardado) y 50 hitos. El 100 % solo se muestra cuando todas las fases están finalizadas.
- Los hitos asociados a una fase persistida conservan `stageId`: la interfaz impide eliminar una fase con hitos asociados, evitando una acción que el backend rechazaría. Se conservan los IDs existentes y el orden del listado al guardar.
- Las filas nuevas usan `project-configuration-row-enter` (180 ms, entrada suave). Respeta `prefers-reduced-motion`. El grid pasa de 3 a 2 y 1 columnas mediante container queries, sin afectar las demás etapas.
- Las fechas viajan como `YYYY-MM-DD` y «Indefinido» equivale a `null`.

### Gestión de archivos de Nuevo Proyecto (Figma 3727:619727)

- La etapa reutiliza `AdminFilesTree`, `AdminFilesToolbar`, `AdminFilesTable`, `AdminFileFolderDialog` y `AdminFileUploadDialog` con una única fuente, la colección de archivos y carpetas de la configuración del proyecto abierto. El encabezado «Archivos» vuelve a la raíz. Se conservan la expansión, la búsqueda jerárquica, los estados de carga, error y vacío y los controles accesibles.
- Junto al árbol, la tabla presenta selección, nombre, versión, tipo, peso, fecha, autor y acciones. El tipo filtra y el peso y la fecha ordenan dentro de la carpeta activa. El estado vacío reutiliza `EmptyState` con «Añadir» y «Actualizar». «Nuevo» fija el destino al abrir el diálogo. El mismo diálogo permite reemplazar una versión cuando la política de revisión lo permite.
- El árbol y la tabla se apilan bajo 720 px de contenedor. Cada región conserva su propio desplazamiento y el encabezado de fila mantiene el nombre a mano al desplazar la tabla. Las carpetas de fase se distinguen por su número cuando hay nombres hermanos iguales.

### Formularios de Configuración y Nuevo proyecto

- La composición responsive depende del espacio disponible tras el riel y el padding,
  mediante container queries locales; no se redefinen los tokens del sidebar por página.
- Configuración (Figma `3727:688125`; escritorio 1440, tablet `3727:688302` y móvil
  `3727:688309`…`3727:688270`) es la misma página para administrador, arquitecto y cliente.
  Con al menos 596 px de contenedor (160 de menú + 48 + 388 de panel) muestra el menú
  vertical (`SettingsVerticalTabMenu`, `TabItem` Divider M) junto al panel; por debajo,
  el mismo componente con `orientation="horizontal"` es el «Horizontal tab menu» móvil
  (`TabItem` Underline S de 32 px con icono, 16 px entre pestañas, borde inferior
  `neutral-200`, desplazamiento horizontal propio y flechas izquierda/derecha), encima del
  panel y a 48 px por encima y por debajo. El umbral lo comparten la container query
  `settings-layout` de `SettingsPage.css` y `useSettingsMenuOrientation` (ResizeObserver),
  porque depende también del riel expandido o contraído.
  Junto al menú, el formulario mide 664 px (dos campos de 320 px y gap de 24 px) y, si el
  panel es más estrecho, deja 24 px por lado como la tablet de Figma (panel de 644 px,
  formulario de 596 px, campos de 286 px que encogen en su fila flex). Contactar Soporte
  ocupa todo el panel, sin ese margen (`settings-support-form`, Figma `3727:688269`). Con
  un panel de menos de 644 px las filas se apilan y los campos ocupan el ancho disponible;
  avatar y selector de tema bajan bajo su texto, y los interruptores de Preferencias se
  quedan en la fila con la descripción (b3) ajustada en varias líneas, como Figma móvil.
- Nuevo Proyecto usa Figma `3727:619722` (general oscuro, par claro `3727:618980`), `3727:619723` (seguimiento),
  `3727:619727` (archivos), `3727:619728` (garantías) y `3727:620637` (general móvil).
  Sustituye el menú vertical del prototipo por `ProgressStepBase` en cuatro etapas visibles,
  con cabecera «Modo Edición» y acciones en el pie. Los campos generales ocupan hasta tres
  columnas de 320 px y los textos técnicos dos columnas de ancho flexible. El formulario reduce
  a dos columnas con 560 px de espacio real y apila en espacios menores, con 16 px de margen móvil.
- Información general compone `Input` M, `Label`, `DropdownMenu` y `TextArea`. El selector de cliente
  reutiliza la búsqueda de cotizaciones en modo explícito. Cliente y responsables usan `Input`
  Tags M sin avatar ni icono inicial y con un mínimo de 44 px. `wrapTags` permite varias líneas con nombres largos,
  `showDisabledTags` conserva visible el cliente fijado y `showRequiredIndicator` separa el
  asterisco visual de la restricción nativa. `DropdownMenu singleSelect` usa opciones de radio,
  flechas, Inicio/Fin y un panel en portal que se adapta al espacio disponible. Los controles
  comparten el buscador de direcciones existente.
  Las áreas se expresan en m². Las coordenadas se muestran como latitud y longitud decimales
  editables. Cambiar la dirección borra el par anterior y sus metadatos del proveedor.
- El alta requiere cliente y nombre normalizado de 3 a 150 caracteres. Para guardar un borrador
  se admiten campos generales vacíos y cero responsables. Si se informan las áreas, deben ser
  positivas con hasta ocho dígitos enteros y dos decimales. Las coordenadas se informan juntas,
  dentro de ±90/±180 y con hasta siete decimales. Finalizar exige tipo, áreas, ubicación, zonificación,
  responsable y fases completas según `missingRequirements`; coordenadas y garantías son opcionales.
- Guardar y continuar crea el borrador y sus datos generales en un solo POST y navega a una ruta
  con el ID y la etapa. Las demás escrituras operan sobre ese ID. Desde Gestión de proyectos se
  puede reabrir cualquier borrador con su lápiz. Cambiar de etapa conserva ediciones locales.
  Salir del editor dentro de la aplicación abre el aviso de Figma `3727:619731` (400 px, overlay
  difuminado, icono y acciones Danger). «Guardar y salir» guarda las secciones modificadas con
  las rutas de borrador y solo continúa la navegación tras confirmarlas. Si falla un guardado,
  muestra el error en el aviso, conserva los datos y permite reintentar o volver a editar.
  El alta requiere sus datos mínimos. Con el formulario limpio, «Salir» continúa sin escribir.
  Recargar o cerrar la pestaña usa el aviso nativo del navegador si hay cambios pendientes.
  La vista previa local usa `ProjectOverviewHeader`
  y `ProjectInfoPanel`; las secciones que requieren documentos guardados se consultan en el detalle.
  Finalizar guarda las garantías editadas y usa la finalización administrativa para pasar a «En espera».
- Los estilos quedan junto a cada página y las clases compartidas de Configuración
  se mantienen en `settingsLayoutClassNames.js`. No se recorta
  el contenido con `overflow-x: hidden` ni se usan overrides `!important` para corregirlo.
- `tests/browser/formResponsiveLayout.test.js` verifica ambos temas, los ocho anchos
  aprobados, estados del riel, controles dentro del panel, dropdowns abiertos, borradores,
  navegación, teclado, validación y conservación de geometría de escritorio.

### Gestión de proyectos: interfaz inicial

- Referencia: Figma `3727:686421`, escritorio `3727:686867`, tablet `3727:686872`
  y móvil `3727:686874`. La ruta administrativa `/gestion-proyectos` reutiliza el shell,
  `AdminPageTitle`, cuatro `AdminKpiMetric` y la variante `management` de `AdminActiveProjects`.
  `/proyectos` conserva la galería existente; el destino Proyectos del administrador
  apunta al módulo de gestión. El botón Nuevo abre el formulario existente.
- El título y Nuevo comparten fila cuando caben; en móvil el botón aparece bajo el título.
  La variante projects de AdminKpiMetric usa ancho intrínseco en tablet para conservar
  cuatro indicadores en una fila a 1024 px con el riel contraído, y columnas de 235 px
  desde 940 px disponibles; se apila en móvil. Usuarios y Archivos conservan su mínimo
  de 235 px. Se conserva el contenedor de 1200 px y el padding del entorno.
- La tabla conserva siete columnas, filas de 68 px, encabezado de 49 px y diez proyectos
  por página. `config/adminProjectTable.js` centraliza sus anchos mínimos (48, 155, 184,
  300, 117, 117 y 172 px; total 1093 px) para tabla y skeleton. El scroll horizontal
  pertenece al viewport de la tabla; el documento y el shell no recortan desbordamientos.
  La variante por defecto del dashboard conserva sus cinco proyectos por página.
- Orden: solicitudes y proyectos (draft, en espera, en progreso, finalizados y archivados) forman
  una sola lista por fecha de creación, de la más reciente a la más antigua
  (`createdAt`), sin agrupar por tipo ni estado
  (`pages/admin-projects/utils/adminProjectRowOrder.js`). Búsqueda, filtros y paginación conservan
  ese orden.
- Búsqueda, filtros, selección, paginación y estados visuales reutilizan los contratos
  existentes. El toolbar conserva su adaptación por container queries, incluido
  Quitar filtros en una fila accesible cuando no cabe. No se comprimen las columnas
  ni se reemplaza la tabla por tarjetas. Las animaciones y el sidebar permanecen compartidos.
- Totales, progreso y finalizados se derivan de toda la colección real recogida por
  `useDashboardProjects`, antes de filtrar o paginar. Solicitudes utiliza
  `dashboard-metrics.requests.total` (solicitudes pendientes según el contrato existente).
  Los errores muestran ayudas y valores no disponibles, nunca estadísticas demo.
  `useAdminDashboardData` permite omitir overview y catálogo de responsables mediante
  opciones compatibles, activadas por defecto para sus consumidores actuales.
- Nuevo y Ver reutilizan navegación existente. En las filas de solicitud, el lápiz
  («Editar solicitud») abre el formulario de la solicitud en modo edición; en los proyectos sigue deshabilitado
  porque no existe edición de datos de proyecto (`canEditProject` de `AdminActiveProjects`).
  Las acciones masivas siguen deshabilitadas en esta página. `showDisabledTags` conserva los nombres del selector
  bloqueado (proyectos finalizados o archivados) sin habilitar eliminación; su valor por
  defecto es false en Input y AssigneeMultiSelect.
- Fase 2 (Figma `3727:686867` menú y `3727:686869` modal). Responsables usa el mismo
  `AssigneeMultiSelect`, confirmación de baja, avisos y Deshacer del dashboard. Las
  mutaciones viven en `useAdminProjectMutations`, compartido con el dashboard: la fila
  solo cambia tras la respuesta del servidor y no se crean contratos HTTP nuevos.
- "Más opciones" usa `ActionMenu` (no `DropdownMenu`, que es un selector inline y quedaría
  recortado por el overflow de la tabla) con ancho de 183 px: Cambiar visibilidad y
  Archivar; un proyecto archivado ofrece Desarchivar. `AdminActiveProjects` lo activa
  solo si recibe `getProjectActions` y `onProjectAction`; el dashboard conserva su botón.
- "Configuración del proyecto" reutiliza `Modal` (fade-scale con salida animada),
  `IconContainer`, `Label`, `HintText`, `Toggle` M y `Button`, con scroll interno y footer
  fijo en alturas reducidas. El borrador se reinicia en cada apertura; los cambios
  pendientes se señalan con HintText Success y Confirmar se habilita solo con cambios.
  Reglas del contrato `bulk-action`: la visibilidad pública exige un proyecto finalizado y
  no archivado; archivar fuerza `is_public=false`; desarchivar restaura el estado previo
  con visibilidad desactivada. Archivar desde el menú confirma con el diálogo estándar de
  `Modal` y comparte la operación del modal; nunca elimina datos.
- Integración pendiente: "Destacar en la página principal" (no existe campo en el backend)
  y "Permitir acceso al cliente" (el cliente accede siempre por `client_id`) se muestran
  bloqueados con su valor efectivo y un HintText; requieren contrato y migración autorizados.
- `useDialogKeyboard` centraliza foco inicial, Tab cíclico, Escape y devolución del foco
  de los diálogos; `ActionMenu` devuelve el foco al disparador al elegir una acción.
- La etiqueta En espera presenta el estado pending. Drafts (`Badge` `Brand 1`, filtro propio)
  presenta el estado real `draft` de PostgreSQL: proyectos preliminares creados al guardar una
  cotización con un proyecto nuevo, visibles solo para administración. Cuentan en el total de
  proyectos registrados, no en progreso ni en los activos del dashboard, que también los muestra
  como Drafts. Son de solo lectura operativa (responsables, archivos y observaciones
  deshabilitados, `isProjectOperationallyReadOnly`); se pueden archivar y desarchivar. Los aliases de
  finalización y solicitud se conservan. Archivado mantiene el tema Archived del sistema.

Validación, capturas y diferencias respecto a Figma:
[`docs/ADMIN_PROJECTS_PHASE1_VALIDATION.md`](../docs/ADMIN_PROJECTS_PHASE1_VALIDATION.md).

### Servicios y cotizaciones

- Referencia: Figma `5790:339391` (contenedor), `5771:487550` (Unidades, escritorio),
  `5790:359521`/`5790:360030` (modal «Nueva unidad de medida») y `5767:342204` (variante del
  formulario de servicios con «Crear unidad» desplegado). Ruta administrativa `/servicios-cotizaciones/*`; `AdminServicesQuotesPage` resuelve
  las subrutas `cotizaciones`, `tabulador` y `unidades`. La raíz y las subrutas desconocidas
  redirigen (con `replace`) a `cotizaciones`, primera pestaña y punto de entrada del módulo. La pestaña activa se deriva de la URL
  (`utils/servicesQuotesTabs.js`), así que Atrás/Adelante y los enlaces directos funcionan.
- Las pestañas usan `HorizontalTabMenu` `Underlined` con icono y texto dentro de `TabPanel`.
  El icono `document-normal` no existe en iconsax-react 0.0.8: se usa el SVG de Figma sin
  modificar como máscara (`assets/icons/document-normal.svg`), patrón ya usado en
  `AdminRequestEvaluation`.
- Los indicadores de servicios se derivan de la colección real (`GET /admin/services`
  recorrido por cursor), porque el contrato no ofrece totales; «Cotizaciones totales» usa
  `GET /admin/quotes/summary` (`useQuoteSummary`), que se recarga tras crear o editar. Nunca se muestran cifras de Figma. La
  página lee esa colección una vez (`useServiceCatalogSummary`): alimenta los indicadores y el
  filtro por unidad del tabulador, que la recarga tras activar o desactivar un servicio.
- Tabulador de servicios (Figma `5790:332031`, tooltip `5790:332129`, menú `5790:332135`):
  filas reales del backend, nunca los ejemplos de Figma; sin servicios se muestra el estado
  vacío. Columnas: selección (48 px), N° (120 px; `code` generado por el backend, el frontend no
  genera `SERV-xxx`), Servicio (resto, 244 px con el mínimo), Modalidad (140 px), Unidad
  (190 px, `unitLabel` en `Badge` `Brand 2`), Tarifa (116 px, derecha), Estado (116 px; `Badge`
  `Success`/`Disabled` según `isActive`) y Acciones (128 px). La geometría vive en
  `config/serviceCatalogTable.js` y la comparten la tabla y su skeleton (`Loader`
  `serviceCatalogTable`), que tiene las mismas ocho columnas para no saltar al cargar.
  - Ancho mínimo 1102 px: el frame de Figma mide 1104 px con el borde por dentro; en CSS el borde
    de 1 px del contenedor resta 2 px al área de desplazamiento, así que con 1104 px quedaba un
    desplazamiento horizontal residual de 2 px en escritorio. Si la tabla cabe no desplaza; si no
    cabe (móvil, tablet o 1440 px con la barra lateral expandida, ~1032 px útiles) desplaza dentro
    de su contenedor.
  - Anchos: Figma `5790:332040` fija N° 100, Servicio 290, Tarifa y Estado 82 y Acciones 172,
    pero con datos reales recortaba `SERV-1000`, tarifas como `$1,250.50` y comprimía los iconos
    de cabecera. Se conservan Modalidad y Unidad; N° cabe hasta `SERV-1000`, Tarifa hasta cuatro
    cifras enteras (mayores se truncan con el valor completo en `title`) y Acciones mantiene
    128 px mientras «Ver» siga omitido. Servicio absorbe el resto y su nombre se trunca con `title`.
  - Modalidad (cabecera Figma `5924:439741`, sin icono): `Badge` `Brand 2` según el `kind` de la
    API, nunca deducido del nombre, la unidad ni la tarifa: `individual` → «Detalle por detalle»
    (texto de Figma) y `turnkey` → «Llave en mano». Sin `kind` muestra «Sin modalidad» y un valor
    fuera del contrato «No reconocida» (tema `Disabled`, con el valor recibido en `title`). La
    lógica vive en `getServiceModalityBadge` (`utils/serviceCatalogPresentation.js`).
  - Filtro por modalidad: pendiente de diseño. Ninguna variante del tabulador (component set
    `5764:218615`) lo incluye en la barra ni en la cabecera, aunque `GET /admin/services` ya admite
    `kind=individual|turnkey`.
  - Modalidad en el formulario (Figma `5764:226084`, campo `5924:439642`): «Modalidad de
    Contratación» entre Nombre y Descripción (`ServiceModalityField`: `Label` + `DropdownMenu`
    + `HintText`), con los textos de la columna (`SERVICE_MODALITY_OPTIONS`; Figma escribe
    «Detalle por Detalle» en el desplegable y «Detalle por detalle» en la tabla: se usa uno solo).
    En el alta empieza sin elegir y es obligatoria; se envía `kind`. En la edición se precarga la
    guardada y solo viaja si el administrador la cambia. Un servicio ya cotizado (`kindLocked` del
    detalle) muestra la modalidad deshabilitada con el motivo («La modalidad no se puede modificar
    porque este servicio ya está incluido en una cotización»); un 409 `SERVICE_MODALITY_IN_USE`
    muestra el mismo motivo junto al campo sin perder el borrador (Backend/ARCHITECTURE.md).
  - La modalidad no restringe la unidad: individual y llave en mano ofrecen todas las unidades
    registradas y activas (también «+ Crear unidad», con cualquier base activa) y cambiar de
    modalidad en cualquier sentido conserva la unidad elegida. El backend es la autoridad.
  - `referenceRate` se formatea como texto, sin `Number`: miles agrupados y céntimos solo si no
    son cero (`$12`, `$1,250.50`). El valor almacenado no cambia.
  - Descripción: icono informativo (`InfoCircleIcon` de `Label/LabelIcons.jsx`, `neutral-400`)
    junto al nombre solo si la descripción no está vacía; muestra el `Tooltip` del sistema en
    portal (máximo 224 px, flecha, encima del icono y dentro del viewport). Se abre con hover,
    foco de teclado o un toque (táctil), y se cierra con Escape, al salir o con un toque fuera.
    Es `InfoHint` (`components/ui/Tooltip/InfoHint.jsx`), reutilizable para cualquier ayuda
    breve junto a una etiqueta (`ServiceDescriptionHint` lo envuelve).
  - Barra: búsqueda en la API (nombre o código), filtro por unidad con las unidades que usan
    los servicios (base «m² · todas» con `measurementUnitId` o denominación con
    `unitDenominationId`, excluyentes), filtro por estado (`status`) y «Quitar filtros», que
    restaura la consulta inicial. En escritorio, «Añadir servicio» comparte la fila; con menos
    ancho pasa debajo y en móvil ocupa todo el ancho.
  - Selección de la página visible con contador «X de Y seleccionados»; se reinicia al cambiar
    de página, búsqueda o filtros y se conserva al cambiar el estado de una fila.
  - Footer (`5790:351653`): contador a la izquierda, «Desactivar» (`CloseCircle`) y «Activar»
    (`TickCircle`) como `Button` Primary/Ghost/M, y Anterior/Siguiente a la derecha. Sin selección
    no se renderiza el grupo de acciones ni se reserva espacio para él. Con selección siempre se
    muestran ambas acciones: una selección completamente activa habilita solo Desactivar y una
    completamente inactiva solo Activar. Una mezcla mantiene ambas deshabilitadas, sin texto de
    ayuda bajo los botones; se cuentan todos
    los registros, nunca solo el primero. Los grupos pasan a
    filas sucesivas si no caben; se conservan los tokens y los temas del sistema.
  - Las operaciones masivas usan el endpoint individual de estado, con `expectedVersion` y un
    máximo de tres peticiones concurrentes. Antes de cualquier PATCH se releen todos los destinos
    por GET, sin caché: cualquier cambio de estado o versión, lectura fallida o referencia inactiva
    para reactivar cancela toda la selección sin escrituras y pide seleccionarla de nuevo.
    Un fallo posterior detiene los envíos pendientes; los ya iniciados se esperan y se informan
    con sus resultados reales, sin reintentos ni promesas de atomicidad. Al terminar se recargan
    las filas, se limpia la selección y se distinguen éxitos, fallos y cancelados sin envío.
  - `useServiceTableOverlays` coordina las ayudas únicamente dentro del tabulador: seleccionar
    cierra el tooltip activo, abrir un menú impide superponer otras ayudas y pedir una acción
    descarta la ayuda anterior. Hover, foco y toque vuelven a funcionar después del cierre;
    cambiar de página invalida también las capas pertenecientes a las filas desmontadas.
  - Desactivar y activar desde «Más opciones» conserva su funcionamiento individual y comparte la
    comprobación previa de estado, versión y referencias. Tanto esta acción como la masiva usan
    `ServiceStatusModal`, que adapta la confirmación compartida `StatusConfirmationModal`
    (`admin-services-quotes/components`, también usada por Unidades), reutilizando el patrón de `Modal` de Figma `3727:686871` (retiro de
    responsables): máximo 400 px, centrado, radio de 12 px, icono superior de 20 px dentro de
    `IconContainer` M Outline, padding/gap de 16 px, título h6, descripción b3 y footer separado
    por borde con dos botones iguales de 41 px. Activar usa `TickCircle` con `success-200` y
    botones Success Outline/Solid; desactivar usa `Warning2` y botones
    Danger Outline/Solid, como la referencia. No cambia el diseño de Usuarios, Proyectos ni
    formularios. El título es «¿Activar/Desactivar servicio(s)?» y la descripción explica que
    «Este servicio» o «Los N servicios seleccionados» volverán/dejarán de estar disponibles para
    nuevas cotizaciones. No se elimina el servicio. Usa `aria-labelledby` y `aria-describedby`,
    foco inicial en Cancelar, Tab cíclico y devolución al disparador de fila o footer.
    Escape, Cancelar y overlay cierran sin lecturas ni escrituras. Confirmar bloquea las acciones,
    incluido cerrar, y muestra «Confirmando...»/`aria-busy` hasta terminar. Un 409 recarga la página.
    El ciclo es Cerrado → Abierto → Confirmando → Cerrado sobre la misma instancia: la animación
    de salida conserva el último cambio mostrado (título, icono, tema y «Confirmando...» con las
    acciones bloqueadas) y nunca repinta la variante por defecto.
  - Los avisos de estado usan `AlertToast` Success solo después de la confirmación de la API:
    «Servicio activado/desactivado correctamente», nombre real y «Ya está / Ya no está disponible
    para nuevas cotizaciones». Con varios, «N servicios activados/desactivados correctamente» (N
    confirmado por la API) y «Ya están / Ya no están disponibles para nuevas cotizaciones».
    Los errores y resultados parciales conservan Danger: título «Se activaron X de N servicios» y
    solo el motivo de cada fallo y los cambios no enviados, sin contadores redundantes ni ceros.
  - Formulario (Figma `5764:226084`): un único modal (`ServiceFormDialog` + `ServiceFormModal`,
    ancho máximo 448 px) para «Añadir servicio» («Nuevo servicio», Crear) y «Editar» («Servicio»,
    Guardar, con los datos leídos de `GET /admin/services/:id`). Campos implementados: nombre
    (Input, 150), modalidad (ver «Modalidad en el formulario»), «Descripción breve *» y
    «Alcance & entregables *» lado a lado en dos columnas iguales (200 px cada una en escritorio,
    apiladas por debajo de 480 px; `TextArea` de 130 px, 2000; la descripción alimenta el tooltip
    y `scopeAndDeliverables` permanece solo en frontend de forma temporal mientras el contrato del
    backend no incorpore el campo), unidad de medida y tarifa USD (125 px, texto decimal
    NUMERIC(14,2) sin conversión a Number). No hay campo de código: el sistema genera `SERV-001`.
  - Carga de la edición: mientras se lee el servicio, el mismo modal muestra `Loader`
    `serviceForm` con el título real y el pie real (Cancelar y cerrar funcionan; Guardar
    deshabilitado). Replica la geometría del formulario: etiquetas de 17 px y controles de 42, 41,
    dos `TextArea` de 134 en dos columnas desde 480 px (apilados en móvil) y, en dos columnas,
    44 px (+ «Crear unidad», 36 px) y tarifa de 125 × 42 px, con 16 px entre campos; el diálogo
    mide lo mismo antes y después de la carga. Sin textos ni controles interactivos. Un 404
    recarga la lista y solo ofrece cerrar; otros errores permiten reintentar. El alta no muestra
    este skeleton porque no lee ningún servicio.
  - Unidad de medida: un único combobox editable (`ServiceUnitField`), sin selector de símbolo
    ni buscador aparte. Crear y Editar comparten `ServiceFormDialog`, `ServiceFormModal` y
    `ServiceUnitField`. El catálogo se lee una vez al abrir con
    `GET /admin/measurement-unit-denominations?status=active` (`useActiveDenominations`) y la
    búsqueda filtra en memoria, sin una consulta por pulsación. Conserva la composición de Figma:
    variante `Tags` de Input con el símbolo de la base en el prefijo (`prefixReadOnly`, sin
    listado propio) y la categoría (la denominación, p. ej. «de construcción») como Tag con
    cierre, ambos derivados de la unidad elegida.
    - Un clic en el campo (texto, símbolo o Tag) despliega las unidades registradas de todas las
      bases; escribir en el mismo campo filtra por símbolo, categoría o nombre de la base, sin
      distinguir mayúsculas ni acentos y con los superíndices como cifras («m2» encuentra «m²»;
      `filterServiceUnitOptions`). Elegir una opción fija base y denominación y cierra el listado;
      volver a hacer clic o escribir busca otra, que la sustituye (una sola unidad por servicio;
      otra forma de cobro se registra como otro servicio).
    - Estados: sin unidad, el texto ocupa el segmento derecho con «Buscar unidad». Con unidad, el
      símbolo y el Tag se ven siempre, con o sin foco; el campo nativo sigue enfocable sin ancho
      propio detrás del Tag, de modo que el contenedor de Tags no se desplaza y nunca oculta la
      selección (un clic en cualquier punto del campo lo enfoca). Buscando (hay texto), el texto
      sustituye temporalmente al Tag y el símbolo se conserva: la unidad del borrador
      (`measurementUnitId` + `unitDenomination`, única fuente de verdad) no cambia hasta elegir otra
      opción. Escape, vaciar el texto o salir del campo descartan la búsqueda y restauran el Tag.
      El símbolo se deriva de los ids (`resolveSelectedUnitSymbol`): de la base del catálogo de
      bases o, si aún no la contiene, de la denominación elegida.
    - Quitar el Tag (cierre o Retroceso con el campo vacío) retira también el símbolo y despliega
      el listado. Abrir la edición, enfocar con Tab o volver al campo tras crear una unidad no lo
      despliega: solo se abre por clic, escritura o flechas.
    - Teclado (`useServiceUnitCombobox`, el foco queda en el campo con `aria-activedescendant`):
      flechas (circulares), Home/End, Enter elige sin enviar el formulario, Escape cierra solo el
      listado y Tab lo cierra y continúa. El listado (`ServiceUnitOptionsList`) reutiliza la
      carcasa, filas de 35 px, posición en portal y scroll del selector de prefijo del Input,
      unido al campo completo como el DropdownMenu abierto («Filtrar por estado»): mismos bordes
      laterales y ancho, el campo sin radio en el lado unido (`attachedOptionsPlacement` del
      Input, invertido si se abre encima), un único borde `neutral-200` sin marco de foco ni
      sombra y el lado unido del campo como divisor. Agrupa las opciones por unidad base (`groupServiceUnitOptions`,
      en el orden del catálogo y solo con resultados) bajo un encabezado `text-body-4`
      `text-100` «Nombre (símbolo)»; cada grupo es `role="group"` nombrado por su encabezado, que
      no es opción ni entra en el teclado, y la lista plana de índices sigue el orden visual.
    - El segmento del símbolo se ve siempre, separado del texto como en Figma; en el alta, vacío.
    - Búsqueda sin coincidencias: el listado se cierra y el campo indica crear la unidad con
      «Crear unidad». `getServiceUnitCatalog` ofrece las denominaciones activas de bases activas
      y, en cada grupo, la base sola como primera opción (categoría «sin denominación», sin Tag;
      p. ej. «proyecto» para Permisología), con cualquier modalidad.
      El alta contextual conserva todas las bases activas, para crear la primera
      denominación de un símbolo, y su resultado queda elegido con su símbolo y su Tag. Sin
      catálogo se indica crear una unidad; siempre sigue disponible «+ Crear unidad» si hay bases
      activas.
    - Se exige una unidad registrada; en la edición se conservan la unidad guardada aunque esté
      inactiva y un servicio guardado solo con la base, mientras no se cambie. La unidad inactiva
      permanece como Tag guardado, pero no vuelve a ofrecerse como una nueva selección. Una base
      inactiva o sin denominaciones activas se presenta mediante `prefixSelectedOption` del Input,
      sin añadirla al listado ni a la navegación por opciones. Sin denominación guardada no se
      fabrica un Tag. `preservesServiceUnit` permite editar otros campos conservando esos ids,
      incluso históricos, también al cambiar solo la modalidad; cambiar los ids exige una
      denominación activa válida de una base activa.
      El PATCH envía solo cambios efectivos con `expectedVersion`; restaurar los valores originales
      no genera cambios de unidad ni versiones innecesarias. El backend conserva la autoridad.
    - Las sugerencias usan la tira horizontal del Input (scroll con la barra oculta): con muchas
      unidades, las que no caben se alcanzan con Tab, la rueda o el gesto, o filtrando.
  - Una sola unidad por servicio, como Figma: el formulario no tiene unidades alternativas, tarifas
    por unidad ni estados de tarifa pendiente. Un servicio que se cobra de dos formas son dos
    servicios con nombres diferenciados («Recorrido Virtual / VR — Por minuto» y «— Por
    proyecto»). El cuerpo envía `measurementUnitId` y, si se eligió, `unitDenominationId`.
  - Texto comercial (`presentationLabel`, p. ej. «Global por Proyecto»): no tiene campo en el
    formulario. El backend lo conserva mientras la unidad no cambie y la tabla, la cotización y el
    PDF lo muestran como `unitLabel`; cambiar la unidad lo retira.
  - Tabla del tabulador: un Badge con `unitLabel` en la columna Unidad (truncado si no cabe).
  - «+ Crear unidad» (Figma `5767:342334`) despliega dentro del mismo modal, debajo de Unidad y
    Tarifa, la fila «Nombre de la unidad *» (`ServiceUnitCreateField`: Input «Prefix select» con la
    abreviatura y el texto, y «Guardar» con borde a la derecha); el botón cede su lugar a la fila.
    No abre otro diálogo: la fila ocupa su propio espacio, el formulario desplaza dentro del modal
    con poca altura y el pie Cancelar/Crear sigue visible. Lógica en `useInlineDenominationCreator`,
    que reutiliza las reglas de Unidades (`normalizeDenominationText`, `validateDenominationText`,
    `getMeasurementUnitErrorFeedback`) y `POST /admin/measurement-unit-denominations`.
    - Base: la del servicio si está en el catálogo activo; si no, la primera de ese catálogo (m²).
      Cualquier base activa, sea cual sea la modalidad.
    - Guardar (o Enter en el campo) crea solo la denominación, nunca el servicio: se añade a las
      opciones, queda elegida con su base, se confirma con la alerta de éxito compartida y el foco
      vuelve al campo de unidad. El borrador del servicio no cambia. Un doble clic envía una vez.
      Si el alta termina durante la lectura inicial, `useActiveDenominations` combina ambas respuestas
      por id sin cancelar la lectura ni perder el resto del catálogo o duplicar la unidad creada.
    - Duplicados: antes de enviar se compara con las denominaciones activas de la base con la clave
      del índice único (`denominationEquivalenceKey`: NFKC y minúsculas) y se ofrece «Usar «…»». El
      409 `MEASUREMENT_UNIT_DENOMINATION_ALREADY_EXISTS` (p. ej. una equivalente inactiva) muestra
      el mensaje del backend; otros 409, los 400 y los errores de red se explican sin confundirlos
      con un duplicado y conservan lo escrito.
    - Cancelar: Figma no lo dibuja; Escape en la fila (solo cierra la fila, no el modal) y un enlace
      discreto «Cancelar» bajo ella. El foco vuelve a «+ Crear unidad». Nada se escribe.
    - Crear la unidad muestra el mismo aviso que el alta en Unidades («Unidad creada correctamente»,
      código y nombre de la API y «Ya está disponible para asignarla a servicios»),
      sin añadir una descripción bajo el campo. El modal permanece abierto y crear el servicio
      después muestra su propia alerta «Servicio creado».
    - El módulo de Unidades conserva su propio `MeasurementUnitFormModal`.
  - Edición: solo se envían los campos cambiados con `expectedVersion`; cambiar la base envía
    también la denominación. Sin cambios no hay petición. Un 409 de versión no sobrescribe: se
    explica en el formulario, que conserva lo escrito, y se recarga el listado. Los 400 se
    muestran junto a su campo.
  - El botón «Ver» (ojo) se omite: el tabulador lo muestra en Acciones, pero no existe un diseño
    del detalle de un servicio. Los «Ver» con visor de PDF del component set (`5812:280752`,
    `5925:478671`, `5925:476589`) son de Cotizaciones (`COT-001`), no del tabulador.
- Unidades: búsqueda en la API (debounce de 300 ms, cada lectura aborta la anterior), diez
  filas por página, Anterior/Siguiente por cursor sin totales ni números de página. La tabla
  no tiene selección de filas (sin checkbox ni contador): columnas N° (154 px), Unidad (resto),
  Estado (116 px, como en Servicios) y Acciones (128 px); las operaciones son individuales por
  fila (editar y el menú «Más opciones»). Unidad muestra solo la etiqueta de la API en `Badge`
  `Brand 2` con `truncate`. Estado replica la columna de Servicios: cabecera `TableHeaderLabel`
  con icono de filtro decorativo y `Badge` `Simple` `S` según `isActive` («Activo» `Success`,
  «Inactivo» `Disabled`; `getActiveStatusBadge` de `admin-services-quotes/utils`, compartido con
  `getServiceStatusBadge`). La geometría (mínimo 628 px, Unidad con al menos 230 px) vive en
  `config/measurementUnitTable.js` y la comparten la tabla y su skeleton (`Loader`
  `measurementUnitTable`), con las mismas cuatro columnas para no saltar al cargar.
  Editar y Desactivar se bloquean cuando `activeServiceCount > 0`. El menú muestra únicamente
  «Desactivar» deshabilitado, sin el encabezado «En uso por…»; Editar conserva su motivo accesible.
  El backend lo rechaza igualmente con 409. Desactivar requiere confirmación y nunca elimina.
- Confirmación de estado: `MeasurementUnitStatusModal` adapta `StatusConfirmationModal`, la misma
  de Servicios (variantes Success/Danger, «Confirmando...», bloqueo y salida sin repintar otra
  variante). Títulos «¿Activar/Desactivar unidad de medida?»; desactivar explica que «dejará de
  estar disponible para nuevas asignaciones. Podrás activarla nuevamente» y activar que «volverá a
  estar disponible». Bajo la descripción, discreto (`text-50`) y envolviendo códigos largos, va
  «código público · nombre». La estructura y el padding de su `Modal` no cambian.
- Avisos (`utils/measurementUnitFeedback.js`): título «Unidad creada/actualizada/activada/
  desactivada correctamente», contenido con el código y el nombre devueltos por la API y la
  consecuencia («Ya está disponible para asignarla a servicios», «Vuelve a estar disponible…» o
  «Ya no está disponible para nuevas asignaciones»; la edición no lleva descripción). Los errores
  (`describeMeasurementUnitError`) usan Danger con el título de la operación fallida y el motivo
  del código real: `IN_USE` → «Está siendo utilizada por servicios activos», unicidad →
  «Esta unidad ya existe», concurrencia/conflictos → «La información cambió…», red → «No se pudo
  completar la operación». En el formulario el error sigue junto al campo, sin aviso duplicado.
- El listado de abreviaturas comparte con el selector de país la carcasa, filas, ScrollBar y
  estados (`Input/options/`): tres filas de 35 px, Body/b4, `neutral-200` al seleccionar o con
  hover y anillo `primary-10` con teclado. Se abre como extensión del segmento `m²` (mismo
  anclaje y divisor que el prefijo telefónico) y solo se ensancha lo necesario para mostrar
  la abreviatura (`m²`, `cm²`, `hrs`…). El nombre completo no se muestra: queda en el nombre
  accesible de cada opción. Se monta en portal para no quedar recortado por el modal.
- Proporción compacta: el listado no muestra scrollbar. Incluso uno fino comprimía las filas
  de un panel de ≈60 px. Se desplaza con rueda, touchpad, gestos y teclado (la opción activa
  siempre queda visible) y mantiene tres filas visibles cuando hay espacio. El ancho es el del
  segmento + 1 px o, si una abreviatura es más larga, el de su contenido (8 px de padding por
  lado y 4 px del panel), sin espacio reservado para una barra.
- El listado es flotante: abrirlo no cambia la altura del modal ni desplaza los botones. Puede
  cubrir temporalmente parte del formulario o del footer, siempre por encima de ellos, sin
  recortarse y con todas sus opciones accesibles (scroll, ScrollBar y teclado). No se reserva
  espacio bajo el campo. Al cerrarlo, Cancelar y Crear vuelven a responder con normalidad.
- El formulario reutiliza la variante `Prefix select` de `Input` (ver su README): abreviatura de
  la unidad base y texto en un campo, previsualización «Se mostrará como…», bloqueo del envío
  en curso y errores del servidor junto al campo sin perder lo escrito. En edición la abreviatura
  solo se habilita si la API devuelve `baseUnitEditable: true` (sin servicios ni historial) y solo
  se envía si cambia; si no, queda bloqueada con el motivo bajo el campo, y un 409
  `MEASUREMENT_UNIT_BASE_IN_USE` la vuelve a bloquear conservando el texto.
  No se muestra la explicación «Puedes cambiar la abreviatura…» cuando la base es editable;
  se conservan la previsualización, los errores y el motivo cuando está bloqueada.
- Cotizaciones (Figma `5771:488497`, visor `5812:280752`, editor `5771:451934`/`5771:468058`,
  móvil `5790:343717`/`5790:341791`), en `admin-services-quotes/quotes` y `quote-editor`:
  - Listado con datos reales: búsqueda en la API (debounce y aborto de la lectura anterior),
    `DateRangeField` (rango local convertido a instantes `createdFrom` inclusivo y
    `createdBefore` exclusivo), «Quitar filtros», orden por N° o Total con `TableHeaderLabel`
    (`onSort`), diez filas por página y `CursorPaginationNav` (compartida con tabulador y
    Unidades). La geometría vive en `src/config/quotesTable.js`; como el tabulador, el mínimo es
    1102 px y con el sidebar expandido la tabla se desplaza dentro de `HorizontalScrollViewport`.
    Estados: skeleton `Loader` `quotesTable`, vacío, sin resultados, error con reintento.
  - Acciones por fila: Ver (visor PDF), Editar y «…» con «Descargar PDF». La descarga de la fila es
    una sola petición a `GET /admin/quotes/:id/pdf` sin `version` (el backend sirve la vigente) y toma
    el nombre de `Content-Disposition`; sin esa cabecera guarda `COT-001.pdf`. No lee antes el detalle.
    El PDF lo genera y almacena automáticamente el backend al guardar; el visor reutiliza `src/components/document-viewer` (`PdfViewerSurface`,
    `DocumentViewerControls`, `DocumentFileCard`), movidos desde Proyectos.
    La barra del visor añade «Descargar PDF» junto al zoom, solo para administración y cuando el
    PDF está listo. El pie conserva únicamente «Cerrar | Editar». La descarga usa el icono
    `DocumentDownload` en la barra del propio PDF, junto al zoom, y se bloquea durante la entrega
    al navegador sin retirar el botón. La acción guarda los bytes almacenados de la ruta autenticada como
    `COT-001-v1.pdf`, sin otra transferencia; `useQuotePdfDownload` bloquea clics repetidos, informa
    errores y reutiliza `saveBlobAsFile`. El visor lee primero el detalle vigente, aborta respuestas
    obsoletas y libera el archivo al cerrar o cambiar de cotización. Si el documento está pendiente,
    con error o perdido, el visor solicita una vez su recuperación automáticamente al abrirlo
    (`useQuotePdfDocument`); si sigue sin estar disponible ofrece Reintentar, que solicita otra
    recuperación sin crear versión comercial. Un error de integridad no se reintenta solo. Un guardado sin
    PDF disponible muestra un aviso Warning y conserva la cotización confirmada.
    Los PDF nuevos muestran como máximo diez servicios por página: el servicio once comienza en
    la siguiente con la cabecera y el encabezado de tabla repetidos. Si una fila larga agota el
    espacio antes, continúa antes de alcanzar diez; total y observaciones siguen al último servicio.
  - «Nombre del proyecto» conserva exactamente el campo de Figma (icono, tipografía, bordes,
    dimensiones y responsive): solo cambia su comportamiento. Sugiere los proyectos del cliente
    elegido (`useQuoteProjectField`; cambiar de cliente retira el proyecto, el texto y la búsqueda
    en curso). La selección es explícita (`tagOptionSelection="explicit"` del `Input`, patrón
    combobox con `aria-activedescendant`): clic, o flechas y Enter sobre la opción activa; Enter sin
    opción activa no elige por coincidencia parcial ni envía el formulario; Escape cierra las
    sugerencias. La opción activa usa el estado `selected` existente del `Tag`. En el alta, un nombre
    que no corresponde a ningún proyecto se guarda tal cual: el `HintText` del campo indica
    discretamente «Se creará como proyecto Draft al guardar la cotización» y el backend lo crea al
    confirmar el guardado; sin botones, modales ni pasos adicionales. Si el nombre coincide
    exactamente con un proyecto del cliente (sin distinguir mayúsculas), el campo pide seleccionarlo
    y no se envía. En la edición solo se eligen proyectos existentes, incluidos Drafts. El alta envía
    un `submissionId` por formulario, conservado en los reintentos (idempotencia).
  - Alta precargada (`?proyecto={id}`, `getQuoteCreatePathForProject`): `useQuoteProjectPrefill` lee
    el proyecto y el formulario empieza con su cliente y el proyecto existente (`draftFromProject`),
    sin marcarse como modificado. Durante la lectura muestra `Loader preset="quoteEditor"`; un fallo
    ofrece «Reintentar» o «Crear sin proyecto», y un proyecto inexistente, «Crear sin proyecto» o volver.
    Un parámetro inválido se ignora. Lo usa «Crear cotización» de la consulta de solicitudes.
  - Editor (`/servicios-cotizaciones/cotizaciones/nueva` y `/:quoteId/editar`) con `Breadcrumb`:
    cliente y proyecto con `Input` `Tags` y búsqueda en la API (el proyecto depende del cliente y,
    en el alta, admite un nombre nuevo), selector de servicios activos, tabla de incluidos con cantidad y
    tarifa editables y resumen de importes calculado con el motor del backend, importado sin
    duplicar fórmulas (`quoteAmounts.js`, prueba de paridad). El resumen (`QuoteAmountsSummary`,
    igual en crear y editar) tiene tres filas alineadas a los extremos, en este orden: «IVA
    referencial (16 %)» con `InfoHint` («referencia informativa: no se suma al total ni es una
    liquidación fiscal») y «Total estimado con IVA (informativo)», ambos secundarios (heading-8 /
    heading-7, `text-200`); y al final «Total de la cotización» (la suma de los servicios sin
    IVA) con la tipografía principal (heading-7 / heading-4, `text-50`). El IVA y el total
    estimado son informativos y no cambian el total. La tasa es la fija del backend (16 %,
    `QUOTE_REFERENCE_VAT_RATE`, importada sin duplicarla); al editar, la de la versión guardada.
    Una versión guardada antes del IVA referencial muestra «No incluido en esta versión» y «—».
    El skeleton `quoteEditor` reserva las tres filas del resumen.
    «Observaciones (opcional)» ocupa todo el ancho del formulario y su caja mide 130 px con sus
    bordes (Figma 5771:452385): `TextArea` con `className="max-w-none"`, `rows={4}` y
    `minHeight={102}` (102 de texto + 24 de relleno + 1 + 1 del borde transparente del campo +
    1 + 1 del borde de la caja). El selector no pagina: su tabla muestra cinco filas
    (cabecera fija de 49 px + 5 × 50 px) y el resto se recorre con el `ScrollBar` vertical
    interactivo, situado sobre las filas en el margen derecho, además de rueda, touchpad y gestos;
    las barras nativas se ocultan. El mismo viewport conserva el `ScrollBar` horizontal cuando la
    tabla no cabe a lo ancho. Ambos los compone `TableScrollViewport` (`components/ui/ScrollBar`,
    con `useVerticalScrollBar` y `useHorizontalScrollBar`), compartido con «Servicios incluidos»;
    la tabla fija su `thead` (sticky) y aísla su `tbody` (`isolate`) para que las casillas de las
    filas no tapen la cabecera. Con cinco
    resultados o menos no hay ScrollBar vertical. Buscar vuelve al inicio de la lista y «Seleccionar
    todos» marca todos los resultados de la búsqueda (el skeleton `quoteServicePicker` reserva cinco
    filas). Los servicios ya incluidos aparecen marcados y
    deshabilitados en el selector; su contador separa ambos conjuntos («1 de 2 seleccionados · 1 ya
    incluido», `formatServicePickerCount`). «Servicios incluidos» muestra dos filas (Figma
    5771:367432: cabecera de 49 px + 2 × 71 px = 191 px) con el mismo `TableScrollViewport`. Su
    primera columna (48 px) tiene la casilla de cada fila y «Seleccionar todos» en la cabecera;
    la fila marcada usa `neutral-300`, como el tabulador. Con selección aparece debajo de la tabla
    el contador «X de Y seleccionados» a la izquierda y «Eliminar» centrado (`Button`
    Primary/Ghost/M con `CloseCircle`, el patrón de las acciones masivas del tabulador; en
    pantallas estrechas ambos se apilan centrados). «Eliminar» pide confirmación con el diálogo de
    advertencia compartido (`StatusConfirmationModal`, variante Danger, Figma 3727:686871) y, al
    confirmar, quita del borrador los seleccionados; sin selección no se renderiza. La unidad de
    cada fila es un `Badge` Brand 2/Simple/S (Figma claro 5771:367444); en oscuro (Figma
    I5833:360601;5832:359967) usa fondo y borde `primary-300` y texto `neutral-100-uniform` con
    clases `dark:`, sin cambiar la geometría. Cada fila de servicios incluidos tiene el
    `DropdownMenu` de su servicio (Figma 5771:367425) con `portal`, para que el desplazamiento
    horizontal de la tabla no recorte el menú: ofrece el servicio actual y los activos no incluidos,
    y cambiarlo trae su unidad y tarifa conservando la cantidad (`replaceLineService`). El menú
    muestra como máximo tres opciones (`maxVisibleItems={3}`, filas de 35 px) y el resto se recorre
    con el `ScrollBar` vertical del sistema; los nombres largos se recortan con elipsis dentro del
    ancho del panel y el texto completo queda en `title` (`truncateItemLabels`). Guardar
    crea o versiona; un 409 de versión conserva el borrador.
  - Una unidad por servicio: el selector y la tabla de incluidos muestran el Badge `unitLabel` del
    servicio, sin selector de unidad. Cada forma de cobro (p. ej. Recorrido VR por minuto y por
    proyecto) es un servicio y puede ir como concepto propio en la misma cotización. La tarifa base
    se propone como tarifa aplicada y es editable sin cambiar el tabulador. Una línea ya cotizada
    conserva su unidad y su etiqueta aunque después cambie el tabulador.
  - Cambios sin guardar: toda salida pasa por `useUnsavedChangesGuard` (`src/hooks`). Cancelar,
    sidebar, breadcrumb, Atrás/Adelante y `navigate()` se detienen con `useBlocker` y se confirman
    en `QuoteDiscardDialog`; recargar o cerrar la pestaña muestra la confirmación nativa del
    navegador (`beforeunload`). Tras un guardado confirmado la navegación queda libre. Requiere el
    data router de `main.jsx` (`createBrowserRouter`).
- `DateRangePicker`/`DateRangeField` y `Breadcrumb` son componentes nuevos de `components/ui`;
  `Loader` añade los presets `quotesTable`, `quoteEditor` y `quoteServicePicker`; `Modal`
  admite `showSecondaryAction`; `DropdownMenu` admite `portal` (menú en `document.body`,
  anclado al disparador, que se abre hacia arriba si no cabe debajo), `maxVisibleItems` con
  `itemHeight` (limita las opciones visibles y añade el `ScrollBar` vertical interactivo con
  `useVerticalScrollBar`, ocultando la barra nativa) y `truncateItemLabels` (etiquetas con elipsis
  y `title`). Ambas son opcionales: sin ellas el menú se comporta como antes.
- Listados flotantes anclados (selector de prefijo del Input, combobox de unidad y `DropdownMenu`
  en portal): se vuelven a medir con `observeAnchorLayout` ante resize, scroll de contenedores,
  cambios de tamaño del ancla y el fin de transiciones y animaciones (p. ej. la entrada con
  `transform` del `Modal`), para no quedar anclados a una geometría intermedia.

### Gestión de archivos (administrador)

- Referencia: Figma `3727:682730` (escritorio `3727:683873`, tablet `3727:683881`, móvil
  `3727:683883`; Pendientes `3727:683877`; Rechazados `3727:683752`). Ruta
  `/archivos`, solo administradores; `pages/admin-files/AdminFilesPage.jsx` dentro de
  `InternalDashboardLayout` (`activeItemId="files"`).
- Datos reales de `GET /admin/files/*` (`api.fileManager`, contrato B7); nunca cifras ni filas de
  Figma. Con `PROJECT_FILE_REVIEW_ENABLED` apagada esas rutas responden 404
  `API_ROUTE_NOT_FOUND`: las métricas se leen del resumen del dashboard y el resto se presenta
  como no disponible (`EmptyState`), sin datos de demostración (`useAdminFilesMetrics`).
- Pestañas `HorizontalTabMenu` `Underlined` solo con texto (Aprobados, Pendientes por aprobación,
  Rechazados) dentro de `TabPanel`. El árbol «Proyectos» solo aparece en Aprobados; Pendientes y
  Rechazados listan todos los proyectos y añaden la columna Proyecto.
- Rechazados usa 160 px para Nombre y siete columnas iguales en los 1104 px de referencia, con
  Versión centrada y autor como `Tag`. El buscador de escritorio mide 320 × 40 px. El embudo de
  Tipo abre un `DropdownMenu` de selección múltiple que queda disponible incluso sin resultados.
  El filtro se retira al salir de la pestaña. El pie alinea «Anterior» y «Siguiente pág.» a la
  derecha; el recuento se anuncia a lectores de pantalla. La única acción visible por fila es
  «Ver», fija a la derecha si la tabla se desplaza. Desde el historial se puede leer el motivo
  completo y descargar la versión según sus permisos.
- Árbol (Figma `3727:683873`): superficies de 36 px cada 48 px, margen horizontal de 8 px,
  sangría de 17 px por nivel, icono `Folder2` y chevron. El proyecto de la carpeta seleccionada
  conserva el fondo de contexto; solo la ubicación seleccionada lleva `aria-current`.
  El desplazamiento utiliza `ScrollBar` y `useVerticalScrollBar`, con 16 px reservados a la derecha.
  Seleccionar un proyecto o carpeta acota la tabla (`includeSubfolders=true`); pulsar de nuevo el
  proyecto seleccionado quita el ámbito. «Buscar...» consulta proyectos por nombre o cliente y
  carpetas por nombre visible en la API. Los resultados comparten la lista anidada y el estado
  vacío. Las coincidencias de carpetas se abren en su ruta. Limpiar la búsqueda recupera el árbol
  de navegación, con su expansión y selección.
- Ritmo vertical (Figma `3727:683873` y móvil `3727:683883`): 16 px entre título y KPI y 48 px
  entre KPI, pestañas y área de trabajo en todos los anchos. El bloque de KPI mide 97 px (227 px en
  móvil) porque Figma dibuja los divisores por dentro: `border-y` + `py-[23px]`. La barra de la
  tabla compensa con `-my-[2px]` los botones de 44 px junto al buscador de 40 px, así que la tabla
  empieza 64 px bajo la barra; sus filas sucesivas se separan 16 px.
- Dos columnas (árbol 280–340 px + tabla) cuando el contenedor mide al menos 800 px (container
  query); por debajo el árbol se apila encima con cuatro filas visibles (184 px, como Figma móvil)
  y desplazamiento propio. La tabla desplaza en horizontal dentro de `HorizontalScrollViewport`;
  la página nunca desborda.
- Tabla: geometría en `config/adminFilesTable.js`, compartida con el skeleton (`Loader`
  `adminFilesTable`, variante `withProject`; el árbol usa `adminFilesTree`). Orden real por
  Nombre, Peso y Fecha (`aria-sort`); en Rechazados, Tipo activa el filtro múltiple del encabezado.
  Paginación por cursor de 10 filas (el cursor pertenece a la pestaña y el orden). Sin columna de
  selección: no hay acciones masivas. Encabezados y celdas en Inter Medium 14 (`th` con
  `font-medium` explícito frente a la negrita del navegador); filas de 68 px sin divisores, también
  en el skeleton. La descarga de la fila usa `ExportCurve` (icono `export` de Figma). El orden usa
  `ArrowSwapVertical` de `TableHeaderLabel`, compartido con las demás tablas del administrador;
  Rechazados usa `arrow-3` (`ArrangeVertical`) en Peso y Fecha, como en Figma, y conserva el
  orden por Nombre desde el encabezado sin icono.
- Carpetas: «+» crea una carpeta en la ubicación abierta en el árbol: la raíz del proyecto (D7) o
  cualquier carpeta, también «Cotizaciones» (D14). Está deshabilitado sin proyecto, en la portada y
  al llegar a 12 niveles. «Nueva carpeta» y «Nuevo archivo» **no tienen selector de ubicación**:
  ambos usan la ubicación abierta (la selección del árbol, que también acota la tabla; desplegar
  una carpeta con su flecha no la abre), fijada al abrir el diálogo, de modo que un cambio posterior
  del árbol no la altera. Una subcarpeta abierta es el destino, nunca su madre. Ambos diálogos la
  muestran bajo el título, solo informativa, como ruta `Proyecto/Carpeta/Subcarpeta` (en la raíz,
  `Proyecto/`) con el icono de carpeta del árbol (`AdminFileDestinationPath`,
  `getFolderDestinationPath`): completa en varias líneas si es larga (`wrap-anywhere`), sin «…»;
  los lectores de pantalla la oyen como «Destino: …». El aviso de subida y el conflicto usan la misma ruta.
  El archivo queda en esa ubicación y la navegación no cambia tras crear. Las carpetas
  predeterminadas y personalizadas usan la misma fila: icono, nombre y flecha si hay subcarpetas.
  El nombre y la flecha son botones de navegación accesibles con teclado. El árbol no ofrece
  acciones para renombrar, retirar ni mover carpetas. El formulario de creación reutiliza
  el patrón Modal + Input (Figma no lo diseña).
- Conservación: los archivos guardados y sus versiones se conservan. Pendientes ofrece «Revisar».
  Aprobados muestra el ojo, la descarga y «Más opciones» con el historial, «Reemplazar archivo»
  (U3) y, en «Documentos › Garantías» y sus subcarpetas, «Garantías». Su columna Acciones mide 176 px.
- PDF de cotizaciones en el visor (`AdminQuotePdfViewerDialog`): el drawer reutiliza
  `AdminFileVersionHistory` con «Ver», «Restaurar versión» (solo versiones históricas; la vigente
  la muestra deshabilitada con su motivo) y «Descargar». Restaurar abre `AdminFileReasonDialog`
  (tipo `quoteRestore`, motivo obligatorio de hasta 500 caracteres) con la explicación de la versión
  que se creará y los datos restaurados. Es una restauración comercial sin revisión posterior: al
  confirmar, el visor sigue abierto, muestra la versión nueva vigente con su PDF, el historial añade
  «Restaurada desde Vn: motivo» y la tabla se recarga; el aviso indica si el PDF quedó disponible.
- Visor con revisión (U2; modal `3727:682968`, drawer «Historial de versiones» `3934:182047`,
  composición escritorio `3727:682849`, tablet `3952:187549`, móvil `3953:297003`; revisión
  `3727:683878`, motivo `3727:683879`, avisos `3795:580699` y `3797:278032`): `AdminFileViewerDialog`
  monta en un solo `Modal` el modal de 790 px (`DocumentFileCard` variante `modal` + documento de
  527 px + pie «Cerrar»/«Reemplazar» de 41 px) y el drawer de 312 px anclado a la derecha a toda
  altura (esquinas izquierdas de 12 px, `shadow-e2`). En escritorio el modal se centra en la ventana
  mientras cabe junto al drawer; de 768 a 1279 px ocupa la columna izquierda con 24 px de margen y
  toda la altura; por debajo de 768 px el modal va arriba (343 px, documento de 213 px) y el
  historial pasa a hoja inferior con desplazamiento vertical. Pulsar el fondo, Escape o «Cerrar»
  cierran; solo la revisión pendiente lleva X (como `3727:683385`). La cabecera añade «V3 · Aprobada»
  cuando la versión mostrada no es la vigente aprobada; con la vigente queda como Figma.
  - Drawer: título h5, «+» (anotación de Figma «para reemplazar versión»: abre el mismo
    `AdminFileUploadDialog` en modo reemplazo que «Reemplazar», deshabilitado con su motivo) y pasos
    «Versión actual» (icono `Status` sobre `primary-300`) y «Vn» (chevron `ArrowRight2` con borde),
    con conector de 2 px (`neutral-200`; tramo `primary-300` bajo la vigente), fecha relativa
    (`formatHumanDate`) y autor. Los colores son los estados Completed/Incomplete de
    `ProgressStepBase`; las filas se componen aparte porque ese componente fija el icono `Image`,
    8 px de separación alineados arriba y 304 px de ancho. Figma solo dibuja versiones aprobadas:
    las pendientes y rechazadas añaden su estado a la etiqueta y, si hay datos, una línea con el
    motivo del rechazo, «Restaurada desde Vn» o el motivo del cambio (`describeVersionNote`).
  - Menú de cada versión: `ActionMenu` de 160 px solo con texto y divisores («Ver», «Restaurar
    versión», «Descargar»); el motivo de una opción deshabilitada va en `hint` (`title` y nombre
    accesible) para no alargar la etiqueta.
  - Imágenes, vídeos y panorámicas (Figma `3941:671103`, `3941:675497`, `3940:666189`; drawer
    `3940:666330`) no usan el modal de 790 px. El drawer de 312 px queda pegado al borde derecho y
    el escenario de galería se dimensiona con la proporción natural de cada imagen o vídeo
    (`naturalWidth/Height` al cargar, `videoWidth/Height` en `loadedmetadata`; sin peticiones
    extra): `width = min(100cqw, --media-max-h × proporción)` y `aspect-ratio`, centrado en el
    espacio libre con 24 px de margen (contenedor de consulta `MEDIA_FRAME`, en
    `adminFileViewerLayout.js`). Así el render ocupa su propio rectángulo, como en Figma (1080 × 976
    para esa imagen), sin franjas ni recortes, y una imagen vertical estrecha el escenario. El alto
    máximo es todo el alto libre en escritorio y 62 dvh (58 dvh desde 520 px) por debajo de 921 px,
    donde se apilan como en Proyectos con el historial debajo. Hasta conocer las dimensiones (y
    para la panorámica, cuyo visor 360 usa todo el espacio) se usa el escenario completo anterior.
    Las dimensiones se guardan con la URL de su versión: una carga tardía de otra versión no
    cambia el escenario. Los escenarios son los de Proyectos, extraídos a `components/ui/Gallery`:
    `ImageViewerStage` (logo, «Cerrar», degradados y carrusel; `fit="cover"` con `ImageHighlighter`
    en Proyectos y `fit="contain"` aquí, sin recortes para imágenes verticales) y
    `VideoViewerStage` (reproducción, `PlaybackBar`, pantalla completa; aquí sin «Comentar
    video»). `ImageViewerModal` y `VideoViewerModal` los componen con sus comentarios sin cambiar
    su aspecto. La panorámica reutiliza `Panorama360Viewer` integrado con el logo y «Cerrar». Cada
    escenario se reinicia con la URL de su versión (`key`): cambiar de versión no mezcla estados y
    redibujar el drawer no reinicia la reproducción. Sin cabecera ni pie, el drawer de medios
    recoge al final «Mostrando V3 · Aprobada» (si no es la vigente), el error de una operación,
    «Rechazar»/«Aprobar» de una versión pendiente y «Garantías»; «Cerrar» es la X del escenario
    y «Reemplazar», el «+». PDF, DOCX, XLSX y formatos sin vista previa conservan el modal.
  - Visores reutilizados por tipo (`getViewerKind`): PDF con `PdfViewerSurface` (páginas, zoom y
    descarga de los bytes mostrados), DOCX y XLSX con `OfficeViewerSurface`, panorámicas
    (`fileCategory === "panorama"`) con `Panorama360Viewer` integrado; imágenes y vídeos con su
    elemento nativo en el mismo marco, porque `ImageViewerModal` y `VideoViewerModal` son modales
    completos ligados a las observaciones del proyecto. Todos son de solo consulta: sin
    observaciones (`ProjectReadOnlyProvider`).
  - Una versión pendiente muestra «Rechazar» (Danger Outline) y «Aprobar»; las demás, «Cerrar» y,
    si procede, «Garantías». Rechazar y restaurar piden motivo obligatorio con
    `AdminFileReasonDialog` (TextArea + «Volver»/«Enviar» o «Restaurar»). La ayuda y el error se
    muestran fuera del TextArea: su ayuda desaparece con el foco y, al reaparecer, desplazaba el pie
    entre `mousedown` y `mouseup` y el clic en «Enviar» se perdía.
  - Tras una aprobación o un rechazo confirmados por la API, se cierra el visor, se recargan la
    tabla y las métricas y se abre el `ModalDialog` de resultado (Figma `3795:579327` y
    `3795:579509`). «Cancelar», «Aceptar», X y Escape cierran el aviso y devuelven el foco a la
    pestaña activa. La operación se confirma una sola vez en el visor.
    El historial vuelve a leerse al abrir el visor. La aprobación hace vigente la versión según
    los permisos del proyecto; compartirla con el cliente sigue siendo una acción aparte (DA3).
  - Historial: de la más reciente a la más antigua, 10 por página con «Mostrar más versiones»;
    cada versión ofrece «Ver», «Restaurar versión» (cualquier aprobada, también la vigente (B4, PR2), y sin otra
    pendiente; deshabilitada con su motivo) y «Descargar». Restaurar crea una versión nueva
    pendiente, conserva el historial y la muestra para revisarla; la recarga pide de una vez las
    versiones ya visibles para no volver a la primera página.
  - Los errores generales al aprobar o rechazar usan el mismo `AlertToast` en tema Danger.
    Se conserva el visor y, al rechazar, también el motivo escrito. Los errores de validación
    del motivo se indican junto al campo. Si un 409 deja la vista desactualizada, se releen
    tabla e historial sin cerrar el diálogo en uso.
- Garantías (U2, B8): `AdminFileWarrantyDialog` lista las garantías vigentes del proyecto con una
  casilla por garantía; marcar vincula y desmarcar desvincula al momento, y el estado mostrado es
  `linkedWarrantyIds` de la respuesta. Figma no diseña este diálogo: reutiliza Modal y Checkbox.
- Carga (U3; Figma `3727:683875` «Nuevo archivo», `3727:683876` «Reemplazar archivo», móvil
  `3727:684027`): `AdminFileUploadDialog` reutiliza `FileUploadSection` (elegir o arrastrar,
  tarjetas con progreso, «Intenta de nuevo» y «Eliminar») dentro del patrón Modal de 400 px, con
  «Cerrar»/«Cancelar» y «Confirmar». «Reemplazar archivo» sigue Figma `3727:683111`: título h6,
  zona de carga y debajo el campo de una línea «Motivo del cambio *» (`Input` S, placeholder
  «Ej. “Falta firma del cliente, Datos actualizados, etc.”», obligatorio y ≤255, lo exige la API
  y se guarda como `changeNote` de la versión), con 4 px entre bloques; el archivo reemplazado
  solo se anuncia en la descripción accesible del diálogo y el error del motivo va fuera del
  `Input`. Lo abren «Reemplazar» del visor, el «+» del drawer «Historial de versiones» y «Más
  opciones» de la tabla. El texto de formatos enumera la política vigente (PDF, DOCX, XLSX, JPEG,
  PNG y MP4) en lugar del genérico de Figma «JPEG, PNG, PDF», para no impedir versionar
  documentos DOCX, XLSX o MP4 existentes.
  - «+ Nuevo» está a la derecha de la barra en Aprobados y sube a la carpeta seleccionada en el
    árbol; deshabilitado con su motivo sin carpeta, en la raíz del proyecto, en proyectos archivados
    o finalizados y con la portada ya ocupada. «Reemplazar» está en el pie del visor y en «Más
    opciones» de la fila (no en Pendientes); deshabilitado en archivos heredados, con una versión
    pendiente o en proyectos archivados o finalizados. El visor y el «+» esperan el historial
    para verificar si el archivo admite otra versión.
  - Las reglas (`utils/adminFileUpload.js`) son las del backend: PDF, DOCX, XLSX, JPEG/JPG, PNG y
    MP4 (extensión y tipo), 50 MB, nombre ≤150; portada, solo JPEG/PNG. Un archivo inválido se
    muestra con su motivo y no se transfiere. Las cargas van de una en una
    (`useAdminFileUploadQueue`).
  - El nombre es único por carpeta (la raíz incluida): el mismo nombre se sube sin problema a otra
    carpeta. Un nombre repetido en el destino deja la tarjeta con su error, que nombra la ubicación
    («Proyecto › Ruta» o la raíz). No reemplaza nada: el usuario cancela o usa «Reemplazar archivo»
    sobre el existente. No hay modal propio: se reutiliza el error de la tarjeta.
  - Errores definitivos (nombre repetido, carpeta llena, permisos, proyecto de solo lectura) sin
    reintento; transitorios (red, 5xx, 429) con «Intenta de nuevo». Cancelar una carga en curso o
    perder la respuesta deja el resultado incierto: se consulta lo guardado y, si se registró, se
    conserva y se trata como completada; si no, el backend ya compensó el objeto.
  - Con una carga en curso el diálogo no se cierra (se cancela desde su tarjeta). La sección no se
    deshabilita durante la carga, porque `disabled` también inhabilitaría el botón que la cancela.
  - Tras confirmar se recargan tabla, métricas, árbol (contadores) y, en el visor, el historial,
    que muestra la versión nueva. Los avisos dicen que el archivo o la versión queda pendiente de
    revisión.

### Dashboard administrativo móvil

El dashboard administrativo sigue Figma `3727:678728` por debajo de 768 px; tablet y escritorio conservan su presentación. `pages/admin-dashboard/utils/adminDashboardMobilePresentation.js` centraliza los tamaños móviles de botones (44 px de icono, 41 px de texto) y tags (Body/b3, 25 px).

- Título en Headings/h4 y acciones “Exportar reporte”/“Ver historial” a todo el ancho con igual tamaño.
- Métricas en dos columnas (16 px horizontal, 24 px vertical), etiqueta Body/b2, valor h4 e icono de 40 px. “Archivos registrados” se oculta en móvil, como en Figma.
- Eventos críticos: la etiqueta y la acción pasan a la segunda línea, con la acción a la derecha. Actividad reciente y Nuevas Solicitudes reproducen la estructura que se envuelve en Figma.
- Fechas de entrega con `utils/projectDeliveryDate.js` (“24 Mar 2026”), formateadas en UTC porque `end_date` es `@db.Date`.
- Proyectos activos: filtros en una fila (180 px y resto). “Quitar filtros”, que Figma deja fuera del ancho, pasa a la fila siguiente para seguir siendo accesible. Los nombres largos de la tabla se truncan dentro de su columna.
- Búsqueda y filtros de las tablas administrativas (proyectos activos y usuarios) se componen con `components/admin-table/AdminTableToolbar.jsx`, que responde al ancho de su contenedor (container queries): filtros en una fila en móvil, a dos columnas desde 520 px y toolbar completo en una fila (320 px de búsqueda; filtros de 180, 180 y 129 px) desde 845 px. Las tablas solo aportan los controles.
- El título h1 de las vistas administrativas usa `components/AdminPageTitle.jsx` (h4 en móvil, h3 desde tablet). La escala se elige por clase porque `typography.css` gana a las utilidades responsive.
- Las métricas del dashboard usan dos columnas en móvil y, desde tablet, columnas fluidas de al menos 176 px (`repeat(auto-fill, minmax(176px, 1fr))`): 3 + 2 en tablet y cinco en una fila en escritorio, sin superponerse cuando el riel cambia el ancho disponible. Las secciones pareadas (Eventos críticos/Próximas entregas y Actividad reciente/Nuevas Solicitudes) solo usan dos columnas cuando cada una dispone de 440 px (`utils/adminDashboardLayout.js`).
- Las métricas KPI de usuarios y archivos (`AdminKpiMetric`) miden al menos 235 px y crecen con valores largos, como la fecha y hora de la última carga, en lugar de desbordar.
- El pie de la tabla de usuarios mantiene el orden contador → acciones masivas → paginación, también al envolver (Figma `4270:675497`). Responde al ancho disponible después del sidebar mediante container queries locales: hasta 767 px, las acciones son botones M de icono (44 px, icono de 20 px) con nombre accesible y tooltip; contador y acciones comparten fila cuando caben y la paginación envuelve alineada a la izquierda. Desde 768 px disponibles se muestran las etiquetas y desde 900 px disponibles las acciones se centran entre contador y paginación. Sin selección no se renderizan acciones masivas. Esta adaptación es propia de usuarios y conserva la tabla de proyectos.

- En las filas de proyectos del dashboard, el avatar junto al nombre del proyecto debe representar al arquitecto asignado mediante su foto real o sus iniciales como fallback y mostrar su nombre en un `Tooltip` al hacer hover o recibir foco. Esta regla es local a esas filas: no se debe activar el tooltip globalmente en `AvatarGroup`, comentarios, navegación ni carruseles.


- Todo componente conectado a datos dinámicos (por ejemplo, comentarios, avatares, notificaciones o actividad) debe conservar y renderizar los campos relacionados en todas sus transformaciones, variantes y puntos de uso. Una actualización debe propagarse tanto para clientes como para arquitectos, administradores y cualquier rol existente, en desarrollo, pruebas y producción; no se permiten datos de demostración ni valores visuales fijos cuando exista una fuente real conectada.
- Las conversaciones del proyecto se denominan **Observaciones**. Sus tipos visibles son “Observación general”, “Observación sobre imagen”, “Observación sobre video” y “Observación en panorámica 360”. Los valores internos de API son `general`, `image`, `video`, `panorama` y `document`.
- El compositor “Observación general” del panel global crea una observación del entorno y no exige un proyecto específico. La conversación solo es visible para el autor y para clientes o arquitectos que compartan al menos un proyecto con el autor raíz. Las respuestas heredan la audiencia de la conversación raíz. Las observaciones de proyecto conservan el proyecto original y sus permisos; ambos orígenes se combinan únicamente para su presentación en el panel.
- Toda observación temporal de video debe conservar el instante en una selección `video-time`, mostrar “Observación sobre video” y su tiempo en el cuadro de referencia, y permitir navegación bidireccional entre la marca de la barra y la observación del panel. Las observaciones de video sin referencia temporal se mantienen como observaciones generales asociadas al recurso.
- Las tarjetas y visores de video deben usar como portada un fotograma extraído del propio archivo y reutilizarlo durante la sesión. Solo un campo explícito `poster` puede reemplazar esa captura; queda prohibido reutilizar como portada una imagen general del proyecto. Si la extracción no está permitida o falla, se conserva el fallback visual del componente.
- Las tarjetas de modelos 3D deben mostrar una vista estática generada desde el propio archivo, con cámara e iluminación predeterminadas y sin controles interactivos. Una portada proporcionada tiene prioridad y, si el modelo no puede cargarse o capturarse, se conserva el fallback “Modelo 3D”.
- Las tarjetas muestran avatar, nombre del autor, fecha y contenido. En el panel de observaciones generales no se renderiza el nombre del proyecto. El tipo no se repite como texto secundario bajo el autor: se utiliza como título de la previsualización asociada. Los números de referencia solo aparecen dentro del marcador visual. El rol y el proyecto pueden conservarse en el modelo para permisos, navegación o lógica, pero no deben renderizarse en la tarjeta para evitar truncamiento y ruido visual.
- Cliente y arquitecto solo pueden visualizar observaciones cuando comparten el mismo proyecto: el cliente pertenece al proyecto y el arquitecto está asignado a él. Que un proyecto sea público no concede acceso a sus observaciones. El administrador no visualiza, crea ni responde observaciones desde el panel global en ninguna vista del entorno.
- `EnvironmentNotificationsDrawer` aplica la política por rol de forma centralizada: para administradores siempre renderiza únicamente “Actividad Reciente”, ignora cualquier propiedad de comentarios recibida y no inicia cargas de observaciones. Ninguna página debe depender de pasar manualmente `activityOnly` para cumplir esta restricción.
- Todo panel agregado de observaciones disponible para clientes o arquitectos debe obtener IDs numéricos desde los proyectos autorizados y mantenerse actualizado mediante SSE o refresco periódico. El proyecto de origen se conserva en los datos, pero no se muestra en el panel de observaciones generales. Se prohíben IDs, slugs y observaciones de demostración cuando exista una fuente real.
- Reutilizar las utilidades de paginación del frontend para combinar páginas y eliminar duplicados.
- Reiniciar cursores al cambiar usuario, proyecto o filtros.
- Impedir peticiones duplicadas durante una carga.
- Combinar eventos SSE por identificador estable; no insertar el mismo elemento dos veces.
- “Cargar más” debe indicar carga, bloquear envíos repetidos y desaparecer cuando no exista `nextCursor`.
- No ocultar errores de páginas posteriores si el contenido previo todavía puede mostrarse.

## Organización de estilos

- Usar Tailwind para composición local.
- Usar `clsx` para estados y variantes condicionales.
- Mantener configuraciones extensas de variantes junto al componente, siguiendo `Button/buttonConfig.js` e `Input/inputConfig.js`.
- Añadir a `global.css` únicamente tokens o reglas verdaderamente globales.
- Evitar `style` inline salvo valores dinámicos que no se expresen razonablemente con clases.
- No usar `!important` para resolver conflictos ordinarios.

## Proceso para añadir una variante

1. Confirmar que el cambio pertenece a un componente existente.
2. Nombrar la variante según intención: `Danger`, `compact`, `loading`; no según un color concreto.
3. Mantener los valores por defecto compatibles con las pantallas actuales.
4. Cubrir estados interactivos, responsive, modo oscuro y accesibilidad.
5. Añadir una prueba cuando la variante cambie comportamiento, no solo apariencia.
6. Actualizar este documento si se introduce una nueva regla general.

## Checklist de revisión visual

- [ ] Los archivos nuevos respetan el orden estructural de `src` y la dirección de dependencias.
- [ ] Se buscaron componentes equivalentes antes de crear uno nuevo.
- [ ] Se reutilizan tokens de color, tipografía, espacio, radio y sombra.
- [ ] No hay colores o estilos duplicados sin justificación.
- [ ] Existen estados de carga, vacío, error y éxito cuando aplican.
- [ ] La interfaz funciona a 375, 768, 1024 y 1440 px.
- [ ] La interfaz funciona en tema claro y oscuro.
- [ ] Teclado, foco, etiquetas y nombres accesibles funcionan.
- [ ] Las acciones durante peticiones evitan dobles envíos.
- [ ] La paginación no duplica elementos y reinicia su cursor correctamente.
- [ ] Los cambios reutilizables están en `src/components/ui`, no copiados en páginas.
- [ ] `pnpm build` finaliza correctamente.

### Movimiento de Proyectos destacados

- La expansión de cada galería bento utiliza una timeline pausada de GSAP Flip, inspirada en el demo oficial `Scrubbed Bento Gallery`. Las cards secundarias salen físicamente del viewport y la card central ocupa progresivamente `100vw × 100dvh`, sin overlay de oscurecimiento ni fade como movimiento principal. La timeline se conduce exclusivamente con el progreso compartido de wheel, trackpad, touch o teclado; no crea un `ScrollTrigger` ni un pin adicional. La apertura y el cierre recorren el mismo estado FLIP en sentidos opuestos, y la geometría se reconstruye con `gsap.context().revert()` al cambiar el viewport.
- Mientras el progreso esté entre cero y uno, el controlador fija `scrollTop` en el borde final del panel: el gesto solo modifica la timeline y no desplaza verticalmente la sección. La transición al proyecto siguiente, anterior o Procesos se habilita únicamente después de fullscreen completo; al retroceder, primero se recompone el bento hasta progreso cero.

## Criterio de entrega

Una pantalla no está terminada solo porque coincide visualmente con una maqueta. También debe ser reutilizable, responsive, accesible, compatible con ambos temas y representar correctamente todos sus estados de datos.
