// Margen respecto a los bordes de la ventana para el menú en portal.
const PORTAL_VIEWPORT_MARGIN = 8;

/**
 * Posición del menú en portal, en coordenadas de viewport (`position: fixed`): unido al borde
 * inferior del disparador y con su mismo ancho; si no cabe debajo y sí encima, se une al borde
 * superior, como el selector de prefijo del Input. Un menú fijo no amplía la página, así que sin
 * esta regla una fila cercana al borde inferior lo dejaría fuera de la ventana.
 *
 * @param {DOMRect} rect - Rectángulo del contenedor del disparador.
 * @param {number} menuHeight - Altura del menú ya renderizado (0 si aún no se midió).
 * @param {number} viewportHeight - Alto visible de la ventana.
 * @param {boolean} [constrainHeight=false] - Limita el panel al espacio visible si no cabe completo.
 * @returns {{left: number, top: number, width: number, placement: "bottom"|"top", maxHeight?: number}} Posición del menú.
 */
export function getPortalMenuPosition(rect, menuHeight, viewportHeight, constrainHeight = false) {
  const fitsBelow = rect.bottom + menuHeight <= viewportHeight - PORTAL_VIEWPORT_MARGIN;
  const fitsAbove = rect.top - menuHeight >= PORTAL_VIEWPORT_MARGIN;
  if (constrainHeight) {
    const below = Math.max(0, viewportHeight - PORTAL_VIEWPORT_MARGIN - rect.bottom);
    const above = Math.max(0, rect.top - PORTAL_VIEWPORT_MARGIN);
    const useAbove = !fitsBelow && (fitsAbove || above > below);
    const maxHeight = useAbove ? above : below;
    return {
      left: rect.left, width: rect.width, maxHeight,
      top: useAbove ? rect.top - Math.min(menuHeight, maxHeight) : rect.bottom,
      placement: useAbove ? "top" : "bottom",
    };
  }
  const placement = fitsBelow || !fitsAbove ? "bottom" : "top";
  return { left: rect.left, top: placement === "bottom" ? rect.bottom : rect.top - menuHeight, width: rect.width, placement };
}
