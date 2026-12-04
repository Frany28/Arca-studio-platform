import clsx from "clsx";
import { Calendar2 } from "iconsax-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import useMobileLayout from "../../../hooks/useMobileLayout.js";
import DateRangePicker from "./DateRangePicker.jsx";
import { formatShortDay } from "./dateRangeCalendar.js";

/**
 * Campo de filtro por intervalo de fechas (Figma 5771:488500 y 5790:341791): muestra el
 * intervalo aplicado (`20 Mar 2026 | 26 Mar 2026`) o el texto de ayuda, y abre bajo él el panel
 * de selección. Es un disparador de diálogo, no un menú: Escape o un clic fuera lo cierran sin
 * aplicar y el foco vuelve al disparador.
 *
 * @param {Object} props - Valor, textos y callbacks.
 * @param {{from: string|null, to: string|null}} props.value - Intervalo aplicado (claves `YYYY-MM-DD`).
 * @param {(range: {from: string, to: string}) => void} props.onChange - Aplica un intervalo.
 * @param {string} [props.placeholder="Filtrar por fecha"] - Texto sin intervalo aplicado.
 * @param {"range"|"single"} [props.selection="range"] - Intervalo o una sola fecha (un mes visible).
 * @param {boolean} [props.invalid=false] - Marca el campo con el borde de error y `aria-invalid`.
 * @param {"start"|"end"} [props.align="start"] - Alinea el panel con el borde inicial o final del campo.
 * @param {1|2} [props.monthsShown] - Cantidad de meses del panel al usar selección por rango en escritorio.
 * @param {string} props["aria-label"] - Nombre accesible del disparador.
 * @param {boolean} [props.disabled=false] - Bloquea el campo (por ejemplo, durante la carga).
 * @param {string} [props.className] - Clases del contenedor.
 * @returns {import("react").ReactElement} Campo con su panel.
 */
function DateRangeField({ align = "start", className, disabled = false, invalid = false, monthsShown, onChange, placeholder = "Filtrar por fecha", selection = "range", value, "aria-label": ariaLabel }) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const [panelPosition, setPanelPosition] = useState(null);
  const panelId = useId();
  const mobile = useMobileLayout();
  const label = !value?.from
    ? placeholder
    : selection === "single"
      ? formatShortDay(value.from)
      : `${formatShortDay(value.from)} | ${formatShortDay(value.to ?? value.from)}`;
  const visibleOpen = open && !disabled;

  /**
   * Cierra el panel y devuelve el foco al disparador, para no perder la posición del teclado.
   *
   * @returns {void}
   */
  function close() {
    setOpen(false);
    setPanelPosition(null);
    triggerRef.current?.focus({ preventScroll: true });
  }

  // Posiciona el panel en el viewport, independientemente de scroll y overflow del formulario.
  const positionPanel = useCallback(() => {
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (!trigger || !panel) return;
    const rect = trigger.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const margin = 8;
    const gap = 8;
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const width = Math.min(panelRect.width, Math.max(0, vw - 2 * margin));
    const height = Math.min(panelRect.height, Math.max(0, vh - 2 * margin));
    const below = vh - rect.bottom - gap - margin;
    const above = rect.top - gap - margin;
    const flip = below < height && above > below;
    const top = flip ? rect.top - gap - height : rect.bottom + gap;
    const left = align === "end" ? rect.right - width : rect.left;
    setPanelPosition({
      left: Math.max(margin, Math.min(left, vw - width - margin)),
      top: Math.max(margin, Math.min(top, vh - height - margin)),
    });
  }, [align]);

  useLayoutEffect(() => {
    if (!visibleOpen) return undefined;
    positionPanel();
    const observer = new ResizeObserver(positionPanel);
    if (panelRef.current) observer.observe(panelRef.current);
    window.addEventListener("resize", positionPanel);
    window.addEventListener("scroll", positionPanel, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", positionPanel);
      window.removeEventListener("scroll", positionPanel, true);
    };
  }, [visibleOpen, positionPanel]);

  // Escape y el clic exterior se escuchan solo con el panel abierto; se retiran al cerrarlo.
  useEffect(() => {
    if (!visibleOpen) return undefined;
    const handlePointerDown = (event) => {
      if (!wrapperRef.current?.contains(event.target) && !panelRef.current?.contains(event.target)) setOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [visibleOpen]);

  return (
    <div ref={wrapperRef} className={clsx("relative w-full", visibleOpen ? "z-[100]" : "z-0", className)}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={`${ariaLabel}: ${label}`}
        aria-haspopup="dialog"
        aria-expanded={visibleOpen}
        aria-invalid={invalid || undefined}
        aria-controls={visibleOpen ? panelId : undefined}
        className={clsx(
          "flex h-[39px] w-full items-center gap-[8px] rounded-[var(--radius-3)] border px-[16px] text-left transition-colors duration-150 motion-reduce:transition-none",
          invalid ? "border-[var(--color-danger-200)]" : "border-[var(--color-neutral-200)]",
          "hover:bg-[var(--color-neutral-200)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-10)]",
          "disabled:cursor-not-allowed disabled:opacity-60",
        )}
        onClick={() => {
          setPanelPosition(null);
          setOpen((current) => !current);
        }}
      >
        <span className={clsx("text-heading-8 min-w-0 flex-1 truncate", value?.from ? "text-[var(--color-text-200)]" : "text-[var(--color-text-100)]")}>
          {label}
        </span>
        <Calendar2 size="20" color="currentColor" className="shrink-0 text-[var(--color-text-200)]" aria-hidden="true" />
      </button>
      {visibleOpen ? createPortal(
        <div id={panelId} ref={panelRef}
          className="fixed z-[1000] max-w-[calc(100vw-16px)] overflow-y-auto overscroll-contain"
          style={{
            left: panelPosition?.left ?? 8,
            top: panelPosition?.top ?? 8,
            maxHeight: "calc(100dvh - 16px)",
            visibility: panelPosition ? "visible" : "hidden",
          }}>
          <DateRangePicker
            value={value}
            monthsShown={mobile || selection === "single" ? 1 : (monthsShown ?? 2)}
            selection={selection}
            className="max-w-full"
            onClose={close}
            onApply={(range) => {
              onChange(range);
              close();
            }}
          />
        </div>,
        document.body,
      ) : null}
    </div>
  );
}

export default DateRangeField;
