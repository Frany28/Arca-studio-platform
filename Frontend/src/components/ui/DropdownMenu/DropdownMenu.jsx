import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { observeAnchorLayout } from "../Input/options/observeAnchorLayout.js";
import Avatar from "../Avatar/Avatar.jsx";
import Checkbox from "../Checkbox/Checkbox.jsx";
import ScrollBar from "../ScrollBar/ScrollBar.jsx";
import Flag from "../../Flag.jsx";
import { TickCircle } from "iconsax-react";
import { useVerticalScrollBar } from "../../../hooks/useVerticalScrollBar.js";
import {
  DROPDOWN_MENU_DEFAULT_ITEMS,
  DROPDOWN_MENU_DEFAULT_PROPS,
  DROPDOWN_MENU_STATES,
  DROPDOWN_MENU_TYPES,
} from "./dropdownMenuConfig.js";
import { getPortalMenuPosition } from "./dropdownMenuPosition.js";
import { updateDropdownCheckboxItems } from "./dropdownMenuSelection.js";

const DROPDOWN_MENU_NODE_IDS = {
  trigger: {
    Text: {
      Default: "2056:24207",
      Hover: "2056:24216",
      Selected: "2056:24224",
    },
    Icon: {
      Default: "2056:24232",
      Hover: "2061:24743",
      Selected: "2061:24757",
    },
    Checkbox: {
      Default: "2056:24270",
      Hover: "2061:24781",
      Selected: "2061:24792",
    },
    "User profile": {
      Default: "2056:24298",
      Hover: "2056:24298",
      Selected: "2056:24298",
    },
    Flag: {
      Default: "2056:24329",
      Hover: "2056:24329",
      Selected: "2056:24329",
    },
  },
  divider: "2056:24215",
  wrapper: "2056:24358",
  content: "2056:24360",
};

function ArrowDownIcon({ className }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M5 7.5L10 12.5L15 7.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function GridIcon({ className }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2.91667"
        y="2.91667"
        width="14.1667"
        height="14.1667"
        rx="3"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path d="M10 3.33301V16.6663" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M3.33325 9.99967H16.6666"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}

function getDocumentDarkMode() {
  if (typeof document === "undefined") {
    return false;
  }

  return document.documentElement.classList.contains("dark");
}

function DropdownCheckbox({
  checked = "No",
  visualState = "Default",
  className,
}) {
  const resolvedChecked = visualState === "Selected" ? "Yes" : checked;

  const resolvedState = visualState === "Hover" ? "Hover" : "Default";

  return (
    <Checkbox
      size="S"
      checked={resolvedChecked}
      state={resolvedState}
      interactive={false}
      className={className}
    />
  );
}

function getDefaultMenuItems(type) {
  if (type === "Flag") {
    return [
      { id: "us", label: "Estados Unidos", type: "Flag", countryCode: "US" },
      { id: "ve", label: "Venezuela", type: "Flag", countryCode: "VE" },
      { id: "es", label: "España", type: "Flag", countryCode: "ES" },
      { id: "ar", label: "Argentina", type: "Flag", countryCode: "AR" },
    ];
  }

  if (type === "User profile") {
    return [
      {
        id: "alan",
        label: "Alan Wake",
        supportingText: "@alanwake",
        type: "User profile",
        avatarSrc:
          "https://www.figma.com/api/mcp/asset/51a3a0d7-a97f-48eb-a263-877571497be3",
      },
      {
        id: "saga",
        label: "Saga Anderson",
        supportingText: "@saga",
        type: "User profile",
        avatarSrc:
          "https://www.figma.com/api/mcp/asset/51a3a0d7-a97f-48eb-a263-877571497be3",
      },
      {
        id: "casey",
        label: "Alex Casey",
        supportingText: "@casey",
        type: "User profile",
        avatarSrc:
          "https://www.figma.com/api/mcp/asset/51a3a0d7-a97f-48eb-a263-877571497be3",
      },
    ];
  }

  if (type === "Icon") {
    return [
      { id: "dashboard", label: "Dashboard", type: "Icon" },
      { id: "analytics", label: "Analíticas", type: "Icon" },
      { id: "reports", label: "Reportes", type: "Icon" },
      { id: "settings", label: "Configuración", type: "Icon" },
    ];
  }

  if (type === "Text") {
    return [
      {
        id: "username",
        label: "Etiqueta",
        supportingText: "",
        type: "Text",
      },
      {
        id: "billing",
        label: "Facturación",
        supportingText: "",
        type: "Text",
      },
      {
        id: "support",
        label: "Soporte",
        supportingText: "",
        type: "Text",
      },
    ];
  }

  return DROPDOWN_MENU_DEFAULT_ITEMS;
}

function getResolvedType(type) {
  return DROPDOWN_MENU_TYPES.includes(type) ? type : "Text";
}

function getResolvedState(state, isHovered, isPressed) {
  if (DROPDOWN_MENU_STATES.includes(state)) {
    return state;
  }

  if (isPressed) {
    return "Selected";
  }

  if (isHovered) {
    return "Hover";
  }

  return "Default";
}

function getDefaultRowHeight(type) {
  if (type === "Flag" || type === "User profile") {
    return "h-[40px]";
  }
  return "h-[39px]";
}

function getTriggerTextClasses(type, state) {
  if (type === "Text" && state === "Selected") {
    return {
      label: "text-[var(--color-neutral-100-uniform)]",
      supporting: "text-[var(--color-neutral-100-uniform)]",
      icon: "text-[var(--color-neutral-100-uniform)]",
      arrow: "text-[var(--color-neutral-100-uniform)]",
    };
  }

  if (type === "Icon") {
    if (state === "Selected") {
      return {
        label: "text-[var(--color-text-300)]",
        supporting: "text-[var(--color-text-300)]",
        icon: "text-[var(--color-text-300)]",
        arrow: "text-[var(--color-text-300)]",
      };
    }

    if (state === "Hover") {
      return {
        label: "text-[var(--color-text-200)]",
        supporting: "text-[var(--color-text-200)]",
        icon: "text-[var(--color-text-200)]",
        arrow: "text-[var(--color-text-200)]",
      };
    }

    return {
      label: "text-[var(--color-text-200)]",
      supporting: "text-[var(--color-text-100)]",
      icon: "text-[var(--color-text-100)]",
      arrow: "text-[var(--color-text-100)]",
    };
  }

  if (type === "Checkbox") {
    if (state === "Selected") {
      return {
        label: "text-[var(--color-text-300)]",
        supporting: "text-[var(--color-text-300)]",
        icon: "text-[var(--color-text-300)]",
        arrow: "text-[var(--color-text-300)]",
      };
    }

    if (state === "Hover") {
      return {
        label: "text-[var(--color-text-200)]",
        supporting: "text-[var(--color-text-200)]",
        icon: "text-[var(--color-text-200)]",
        arrow: "text-[var(--color-text-200)]",
      };
    }
  }

  const isSelected = state === "Selected";
  const isHovered = state === "Hover";
  const interactiveColor = isSelected
    ? "text-[var(--color-text-300)]"
    : isHovered
      ? "text-[var(--color-text-200)]"
      : "text-[var(--color-text-100)]";

  return {
    label: isSelected
      ? "text-[var(--color-text-300)]"
      : "text-[var(--color-text-200)]",
    supporting: "text-[var(--color-text-100)]",
    icon:
      type === "Icon"
        ? isSelected
          ? "text-[var(--color-text-300)]"
          : isHovered
            ? "text-[var(--color-text-200)]"
            : "text-[var(--color-text-100)]"
        : interactiveColor,
    arrow: interactiveColor,
  };
}

function TriggerLeading({
  type,
  state,
  checked,
  countryCode,
  avatarSrc,
  label,
}) {
  if (type === "Icon") {
    const { icon } = getTriggerTextClasses(type, state);
    return <GridIcon className={clsx("size-5 shrink-0", icon)} />;
  }

  if (type === "Checkbox") {
    return (
      <DropdownCheckbox
        checked={checked}
        visualState={state}
        className="shrink-0"
      />
    );
  }

  if (type === "User profile") {
    return (
      <Avatar
        size="S"
        theme="Neutral"
        content="Image"
        src={avatarSrc}
        alt={label}
        decorative
      />
    );
  }

  if (type === "Flag") {
    return (
      <Flag
        countryCode={countryCode}
        size="24px"
        title={countryCode}
        useSvg
        loading="lazy"
      />
    );
  }

  return null;
}

function renderMenuItemLeading(
  itemType,
  item,
  fallbackAvatarSrc,
  fallbackCountryCode,
) {
  if (itemType === "Checkbox") {
    return (
      <DropdownCheckbox
        checked={item.checked ?? "No"}
        visualState={item.visualState ?? "Default"}
        className="shrink-0"
      />
    );
  }

  if (itemType === "Icon") {
    const iconState =
      item.visualState === "Selected"
        ? "text-[var(--color-text-300)]"
        : item.visualState === "Hover"
          ? "text-[var(--color-text-200)]"
          : "text-[var(--color-text-100)]";

    return <GridIcon className={clsx("size-5 shrink-0", iconState)} />;
  }

  if (itemType === "User profile") {
    return (
      <Avatar
        size="S"
        theme="Neutral"
        content="Image"
        src={item.avatarSrc ?? fallbackAvatarSrc}
        alt={item.label}
        decorative
      />
    );
  }

  if (itemType === "Flag") {
    return (
      <Flag
        countryCode={item.countryCode ?? fallbackCountryCode}
        size="24px"
        title={item.countryCode ?? fallbackCountryCode}
        useSvg
        loading="lazy"
      />
    );
  }

  return null;
}

/**
 * Dropdown menu del sistema (Figma «Dropdown menu»). Con `portal`, el menú se monta en
 * `document.body` con `position: fixed` unido al disparador, para no quedar recortado por
 * contenedores con overflow (p. ej. una tabla con desplazamiento horizontal); sigue al disparador
 * al desplazarse esos contenedores y el clic dentro del menú no cuenta como exterior.
 * Con `maxVisibleItems`, el panel muestra como máximo ese número de opciones y el resto se recorre
 * con el ScrollBar vertical del sistema (las barras nativas se ocultan); `truncateItemLabels`
 * recorta con elipsis las etiquetas que no caben en el ancho del panel y muestra el texto completo
 * en `title`.
 *
 * @param {Object} props - Disparador, opciones, selección y presentación (ver DROPDOWN_MENU_DEFAULT_PROPS).
 * @param {boolean} [props.portal=true] - Monta el menú en un portal flotante anclado al disparador (se desactiva con `preserveMenuSpace` o `portal={false}`).
 * @param {number} [props.maxVisibleItems] - Opciones visibles a la vez; sin valor se muestran todas.
 * @param {number} [props.itemHeight] - Alto en px de cada opción (el de `rowHeightClassName`),
 * necesario para calcular el alto visible con `maxVisibleItems`.
 * @param {boolean} [props.truncateItemLabels=false] - Recorta las etiquetas largas de las opciones.
 * @param {import("react").ReactNode} [props.triggerIcon] - Icono final alternativo del disparador.
 * @param {boolean} [props.focusItemsOnOpen=false] - Enfoca la primera opción al abrir el menú.
 * @param {boolean} [props.singleSelect=false] - Opciones de radio con flechas, foco y marca de selección.
 * @returns {import("react").ReactElement} Disparador con su menú.
 */
function DropdownMenu({
  portal = true,
  maxVisibleItems,
  itemHeight,
  truncateItemLabels = false,
  className,
  triggerClassName,
  triggerIcon,
  triggerId,
  focusItemsOnOpen = false,
  singleSelect = false,
  triggerWrapperClassName,
  contentClassName,
  itemClassName,
  rowHeightClassName,
  triggerHeightClassName = "h-[39px]",
  triggerPaddingXClassName = "px-[12px]",
  contentPaddingClassName = "px-[8px] pt-[8px] pb-[8px]",
  type = DROPDOWN_MENU_DEFAULT_PROPS.type,
  label = DROPDOWN_MENU_DEFAULT_PROPS.label,
  supportingText = DROPDOWN_MENU_DEFAULT_PROPS.supportingText,
  showDivider = DROPDOWN_MENU_DEFAULT_PROPS.showDivider,
  showContainer = DROPDOWN_MENU_DEFAULT_PROPS.showContainer,
  checked = DROPDOWN_MENU_DEFAULT_PROPS.checked,
  countryCode = DROPDOWN_MENU_DEFAULT_PROPS.countryCode,
  avatarSrc = DROPDOWN_MENU_DEFAULT_PROPS.avatarSrc,
  state,
  open,
  defaultOpen = DROPDOWN_MENU_DEFAULT_PROPS.defaultOpen,
  interactive = DROPDOWN_MENU_DEFAULT_PROPS.interactive,
  disabled = DROPDOWN_MENU_DEFAULT_PROPS.disabled,
  items =DROPDOWN_MENU_DEFAULT_PROPS.items,
  hoveredItemId = DROPDOWN_MENU_DEFAULT_PROPS.hoveredItemId,
  selectedItemId = DROPDOWN_MENU_DEFAULT_PROPS.selectedItemId,
  multiple = false,
  truncateTriggerLabel = DROPDOWN_MENU_DEFAULT_PROPS.truncateTriggerLabel,
  preserveMenuSpace = DROPDOWN_MENU_DEFAULT_PROPS.preserveMenuSpace,
  onOpenChange,
  onItemSelect,
  onItemsChange,
  onClick,
  "aria-label": ariaLabel = DROPDOWN_MENU_DEFAULT_PROPS["aria-label"],
  // Describe el disparador (p. ej. el error bajo el campo): en el contenedor no lo anunciaría el
  // lector de pantalla. `aria-invalid` sigue en el contenedor, donde lo buscan los formularios.
  "aria-describedby": ariaDescribedBy,
  ...props
}) {
  const menuId = useId();
  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);
  const contentRef = useRef(null);
  const [portalPosition, setPortalPosition] = useState(null);

  const [isHovered, setIsHovered] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const [internalHoveredItemId, setInternalHoveredItemId] = useState(null);
  const [internalSelectedItemId, setInternalSelectedItemId] = useState(
    selectedItemId ?? null,
  );
  const [internalItems, setInternalItems] = useState(() =>
    Array.isArray(items) && items.length > 0
      ? items
      : getDefaultMenuItems(getResolvedType(type)),
  );
  const [isDarkMode, setIsDarkMode] = useState(getDocumentDarkMode);

  const resolvedType = getResolvedType(type);
  const isOpenControlled = typeof open === "boolean";
  // Un menú deshabilitado nunca se muestra abierto, aunque el consumidor conserve open=true.
  const resolvedOpen = !disabled && (isOpenControlled ? open : internalOpen);

  const baseResolvedState = getResolvedState(state, isHovered, isPressed);
  const resolvedState =
    resolvedOpen && !DROPDOWN_MENU_STATES.includes(state)
      ? "Default"
      : baseResolvedState;

  const triggerTextClasses = getTriggerTextClasses(resolvedType, resolvedState);

  const normalizedItems = useMemo(
    () =>
      Array.isArray(internalItems) && internalItems.length > 0
        ? internalItems
        : getDefaultMenuItems(resolvedType),
    [internalItems, resolvedType],
  );

  const itemsScroll = useVerticalScrollBar();
  // Alto de N opciones más los huecos de 4 px entre ellas (gap del panel).
  const itemsViewportHeight = maxVisibleItems && itemHeight
    ? maxVisibleItems * itemHeight + (maxVisibleItems - 1) * 4
    : null;
  const limitsVisibleItems = itemsViewportHeight !== null && normalizedItems.length > maxVisibleItems;

  const shouldShowContainer = showContainer || resolvedOpen;
  // Monta el menú en portal flotante por defecto para no expandir contenedores con scroll (modales,
  // tablas o formularios); `preserveMenuSpace` o `portal={false}` conservan el montaje inline.
  const usePortal = portal && !preserveMenuSpace;
  // Solo el menú en portal puede abrirse hacia arriba; el inline siempre se despliega debajo.
  const opensUpward = usePortal && portalPosition?.placement === "top";
  const shouldRenderContent = resolvedOpen || preserveMenuSpace;
  const resolvedHoveredItemId = hoveredItemId ?? internalHoveredItemId ?? null;
  const resolvedSelectedItemId =
    selectedItemId ?? internalSelectedItemId ?? null;

  const selectedTriggerItem =
    normalizedItems.find((item) => item.id === resolvedSelectedItemId) ??
    (resolvedType === "Checkbox"
      ? (normalizedItems.find(
          (item) =>
            getResolvedType(item.type ?? resolvedType) === "Checkbox" &&
            item.checked === "Yes",
        ) ?? null)
      : null);

  const triggerLabel = selectedTriggerItem?.label ?? label;
  const triggerSupportingText =
    selectedTriggerItem?.supportingText ?? supportingText;
  const triggerAvatarSrc = selectedTriggerItem?.avatarSrc ?? avatarSrc;
  const triggerCountryCode = selectedTriggerItem?.countryCode ?? countryCode;
  const triggerChecked =
    resolvedType === "Checkbox" && selectedTriggerItem?.checked === "Yes"
      ? "Yes"
      : checked;

  const leading = TriggerLeading({
    type: resolvedType,
    state: resolvedState,
    checked: triggerChecked,
    countryCode: triggerCountryCode,
    avatarSrc: triggerAvatarSrc,
    label: triggerLabel,
  });

  const itemHoverClassName = isDarkMode
    ? "hover:bg-[var(--color-neutral-300)]"
    : "hover:bg-[var(--color-neutral-200)]";

  useEffect(() => {
    if (Array.isArray(items) && items.length > 0) {
      setInternalItems(items);
      return;
    }
    setInternalItems(getDefaultMenuItems(resolvedType));
  }, [items, resolvedType]);

  useEffect(() => {
    setInternalSelectedItemId(selectedItemId ?? null);
  }, [selectedItemId]);

  useEffect(() => {
    if (typeof document === "undefined") {
      return undefined;
    }

    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      setIsDarkMode(getDocumentDarkMode());
    });

    observer.observe(root, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!resolvedOpen || !interactive || typeof document === "undefined") {
      return undefined;
    }

    function setMenuOpen(nextOpen) {
      if (!isOpenControlled) {
        setInternalOpen(nextOpen);
      }
      onOpenChange?.(nextOpen);
    }

    function handlePointerDown(event) {
      // En portal el menú no está dentro del contenedor: elegir una opción no es un clic exterior.
      if (wrapperRef.current?.contains(event.target) || contentRef.current?.contains(event.target)) {
        return;
      }

      setMenuOpen(false);
      setIsPressed(false);
      setIsHovered(false);
      setInternalHoveredItemId(null);
    }

    function handleKeyDown(event) {
      if (event.key !== "Escape") {
        return;
      }

      setMenuOpen(false);
      setIsPressed(false);
      setIsHovered(false);
      setInternalHoveredItemId(null);
      triggerRef.current?.focus();
    }

    function handleFocusIn(event) {
      if (wrapperRef.current?.contains(event.target) || contentRef.current?.contains(event.target)) return;
      setMenuOpen(false);
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    if (singleSelect) document.addEventListener("focusin", handleFocusIn);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      if (singleSelect) document.removeEventListener("focusin", handleFocusIn);
    };
  }, [interactive, isOpenControlled, onOpenChange, resolvedOpen, singleSelect]);

  // En portal, el menú se mide contra el disparador antes del paint (ya montado y oculto, para
  // conocer su altura) y lo acompaña mientras está abierto (scroll de la tabla o del modal,
  // resize, cambios de tamaño y fin de transiciones).
  useLayoutEffect(() => {
    if (!usePortal || !resolvedOpen || !wrapperRef.current) {
      return undefined;
    }
    const anchor = wrapperRef.current;
    const constrainHeight = !limitsVisibleItems;
    const updatePosition = () => setPortalPosition(getPortalMenuPosition(
      anchor.getBoundingClientRect(),
      (constrainHeight ? contentRef.current?.scrollHeight : contentRef.current?.offsetHeight) ?? 0,
      window.innerHeight,
      constrainHeight,
    ));
    updatePosition();
    return observeAnchorLayout({ anchor, getPanel: () => contentRef.current, onChange: updatePosition });
  }, [limitsVisibleItems, resolvedOpen, usePortal]);

  useEffect(() => {
    if (!resolvedOpen || !(focusItemsOnOpen || singleSelect)) return undefined;
    const frame = window.requestAnimationFrame(() => {
      const selected = singleSelect ? contentRef.current?.querySelector('[aria-checked="true"]') : null;
      (selected ?? contentRef.current?.querySelector("button"))?.focus({ preventScroll: !singleSelect });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusItemsOnOpen, resolvedOpen, singleSelect]);

  const setMenuOpen = (nextOpen) => {
    if (!isOpenControlled) {
      setInternalOpen(nextOpen);
    }
    onOpenChange?.(nextOpen);
  };

  const handleToggle = () => {
    if (!interactive) {
      onClick?.();
      return;
    }

    const nextOpen = !resolvedOpen;
    setMenuOpen(nextOpen);
    setIsPressed(false);
    setIsHovered(false);

    if (nextOpen) {
      triggerRef.current?.blur();
    }

    onClick?.();
  };

  const handlePressStart = () => {
    if (!DROPDOWN_MENU_STATES.includes(state)) {
      setIsPressed(true);
    }
  };

  const handlePressEnd = () => {
    if (!DROPDOWN_MENU_STATES.includes(state)) {
      setIsPressed(false);
    }
  };

  const handleItemClick = (item) => {
    const itemType = getResolvedType(item.type ?? resolvedType);

    if (itemType === "Checkbox") {
      const nextItems = updateDropdownCheckboxItems(
        normalizedItems,
        item.id,
        multiple,
      );

      const nextSelectedItem =
        nextItems.find((currentItem) => currentItem.id === item.id) ?? item;

      const nextSelectedItemId = nextSelectedItem.id ?? null;

      setInternalItems(nextItems);
      setInternalSelectedItemId(multiple ? null : nextSelectedItemId);
      onItemsChange?.(nextItems);
      onItemSelect?.(nextSelectedItem);
      if (!multiple) {
        setMenuOpen(false);
        setInternalHoveredItemId(null);
      }
      return;
    }

    setInternalSelectedItemId(item.id ?? null);
    onItemSelect?.(item);
    setMenuOpen(false);
    setInternalHoveredItemId(null);
    if (singleSelect) triggerRef.current?.focus({ preventScroll: true });
  };

  /** Recorre las opciones enfocables y devuelve Tab al orden natural del formulario. */
  function handleMenuNavigation(event) {
    if (event.key === "Tab") {
      setMenuOpen(false);
      triggerRef.current?.focus({ preventScroll: true });
      return;
    }
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    const items = Array.from(contentRef.current?.querySelectorAll('[role="menuitemradio"]') ?? []);
    if (items.length === 0) return;
    event.preventDefault();
    const current = items.indexOf(document.activeElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
      : (current + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  }

  return (
    <div
      ref={wrapperRef}
      className={clsx(
        "relative inline-flex w-full flex-col items-start",
        resolvedOpen ? "z-[100]" : "z-0",
        className,
      )}
      {...props}
    >
      <div
        className={clsx(
          "relative z-[1] w-full border bg-transparent",
          shouldShowContainer
            ? "rounded-[12px] border-[var(--color-neutral-200)]"
            : "rounded-none border-x-transparent border-t-transparent border-b-[var(--color-neutral-400)]",
          resolvedOpen && (opensUpward ? "rounded-t-none" : "rounded-b-none"),
          resolvedOpen && !opensUpward && (showDivider ? "border-b-[var(--color-neutral-200)]" : "border-b-transparent"),
          resolvedOpen && opensUpward && (showDivider ? "border-t-[var(--color-neutral-200)]" : "border-t-transparent"),
          triggerWrapperClassName,
        )}
        data-node-id={
          shouldShowContainer ? DROPDOWN_MENU_NODE_IDS.wrapper : undefined
        }
      >
        <button
          ref={triggerRef}
          id={triggerId}
          type="button"
          className={clsx(
            "group flex w-full items-center gap-[8px] rounded-[12px] text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-10)]",
            disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
            triggerHeightClassName,
            triggerPaddingXClassName,
            resolvedState !== "Default" &&
              !resolvedOpen &&
              "bg-[var(--color-neutral-200)]",
            resolvedOpen && (opensUpward ? "rounded-t-none" : "rounded-b-none"),
            triggerClassName,
          )}
          aria-label={ariaLabel}
          aria-describedby={ariaDescribedBy}
          aria-expanded={resolvedOpen}
          aria-haspopup="menu"
          aria-controls={resolvedOpen ? `${menuId}-content` : undefined}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => {
            setIsHovered(false);
            handlePressEnd();
          }}
          onMouseDown={handlePressStart}
          onMouseUp={handlePressEnd}
          onTouchStart={handlePressStart}
          onTouchEnd={handlePressEnd}
          onTouchCancel={handlePressEnd}
          onBlur={handlePressEnd}
          onKeyDown={(event) => {
            if (singleSelect && !resolvedOpen && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
              event.preventDefault();
              handleToggle();
            }
            if (event.key === "Enter" || event.key === " ") {
              handlePressStart();
            }
          }}
          onKeyUp={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              handlePressEnd();
            }
          }}
          disabled={disabled}
          onClick={handleToggle}
        >
          <div
            className={clsx(
              "flex min-w-0 flex-1 items-center",
              resolvedType === "Text" ? "gap-[0px]" : "gap-[12px]",
            )}
          >
            {leading}

            <div className="flex min-w-0 flex-1 items-center gap-[8px] tracking-[-0.5px]">
              <p
                className={clsx(
                  "text-[14px] font-medium leading-[17px] tracking-[-0.5px]",
                  truncateTriggerLabel ? "min-w-0 flex-1 truncate" : "shrink-0",
                  triggerTextClasses.label,
                )}
              >
                {triggerLabel}
              </p>

              {triggerSupportingText ? (
                <p
                  className={clsx(
                    "min-w-0 flex-1 text-body-4",
                    triggerTextClasses.supporting,
                  )}
                >
                  {triggerSupportingText}
                </p>
              ) : null}
            </div>
          </div>

          {triggerIcon ?? <span
            className={clsx(
              "inline-flex size-5 shrink-0 items-center justify-center",
              triggerTextClasses.arrow,
            )}
          >
            <ArrowDownIcon className="size-5" />
          </span>}
        </button>
      </div>

      {shouldRenderContent ? renderMenuContent(
        <div
          ref={contentRef}
          id={`${menuId}-content`}
          role="menu"
          aria-label={singleSelect ? ariaLabel : undefined}
          onKeyDown={singleSelect ? handleMenuNavigation : undefined}
          className={clsx(
            usePortal
              ? clsx(
                "fixed z-[var(--z-tooltip)] box-border border border-[var(--color-neutral-200)] bg-[var(--color-neutral-100)]",
                opensUpward ? "rounded-t-[12px] border-b-0" : "rounded-b-[12px] border-t-0",
              )
              : "absolute inset-x-0 top-full z-[110] box-border w-auto rounded-b-[12px] border border-[var(--color-neutral-200)] border-t-0 bg-[var(--color-neutral-100)]",
            contentPaddingClassName,
            resolvedOpen ? "flex flex-col gap-[4px]" : "hidden",
            usePortal && !limitsVisibleItems && "overflow-y-auto overscroll-contain [&>button]:shrink-0",
            contentClassName,
          )}
          data-node-id={DROPDOWN_MENU_NODE_IDS.content}
          // Oculto hasta medir el disparador para no dibujarse un frame en el origen.
          style={usePortal ? (portalPosition
            ? { left: portalPosition.left, top: portalPosition.top, width: portalPosition.width, maxHeight: portalPosition.maxHeight }
            : { visibility: "hidden" }) : undefined}
        >
          {limitsVisibleItems ? (
            <div className="relative">
              <div
                ref={itemsScroll.viewportRef}
                className="flex flex-col gap-[4px] overflow-x-hidden overflow-y-auto [&>*]:shrink-0 overscroll-contain pr-[16px] [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                style={{ maxHeight: itemsViewportHeight }}
                data-dropdown-menu-viewport
                onScroll={itemsScroll.syncScrollState}
              >
                {renderMenuItems()}
              </div>
              {itemsScroll.hasOverflow ? (
                <ScrollBar
                  height={itemsScroll.scrollState.height}
                  length={itemsScroll.scrollState.length}
                  position={itemsScroll.scrollState.position}
                  interactive
                  onPositionChange={itemsScroll.handlePositionChange}
                  aria-label={`Desplazar opciones: ${ariaLabel}`}
                  className="absolute right-0 top-0"
                  trackContainerClassName="bg-transparent"
                />
              ) : null}
            </div>
          ) : renderMenuItems()}
        </div>,
      ) : null}
    </div>
  );

  /**
   * Opciones del menú, en el panel o dentro de su viewport con ScrollBar.
   *
   * @returns {Array<import("react").ReactElement>} Botones de las opciones.
   */
  function renderMenuItems() {
    return normalizedItems.map((item, index) => {
      const itemType = getResolvedType(item.type ?? resolvedType);
      const isHoveredItem = item.id === resolvedHoveredItemId;
      const isCheckboxSelected =
        itemType === "Checkbox" && item.checked === "Yes";

      const isSelectedItem =
        itemType === "Checkbox"
          ? isCheckboxSelected
          : item.id === resolvedSelectedItemId;

      const itemVisualState =
        itemType === "Checkbox"
          ? isHoveredItem
            ? "Hover"
            : isCheckboxSelected
              ? "Selected"
              : "Default"
          : isSelectedItem
            ? "Selected"
            : isHoveredItem
              ? "Hover"
              : "Default";

      return (
        <button
          key={item.id ?? `${item.label}-${index}`}
          type="button"
          role={itemType === "Checkbox" ? "menuitemcheckbox" : singleSelect ? "menuitemradio" : "menuitem"}
          tabIndex={singleSelect ? -1 : undefined}
          aria-checked={
            itemType === "Checkbox" ? item.checked === "Yes" : singleSelect ? isSelectedItem : undefined
          }
          className={clsx(
            "group flex w-full items-center gap-[8px] rounded-[8px] px-[8px] text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-10)]",
            rowHeightClassName ?? getDefaultRowHeight(itemType),
            itemType === "Checkbox"
              ? isSelectedItem
                ? "bg-[var(--color-neutral-200)] hover:bg-[var(--color-neutral-200)] focus-visible:bg-[var(--color-neutral-200)]"
                : "hover:bg-[var(--color-neutral-200)] focus-visible:bg-[var(--color-neutral-200)]"
              : isSelectedItem
                ? "bg-[var(--color-neutral-200)] hover:bg-[var(--color-neutral-200)] focus-visible:bg-[var(--color-neutral-200)]"
                : itemHoverClassName,
            isHoveredItem &&
              !isSelectedItem &&
              "bg-[var(--color-neutral-200)]",
            itemClassName,
          )}
          onMouseEnter={() => setInternalHoveredItemId(item.id ?? null)}
          onMouseLeave={() => setInternalHoveredItemId(null)}
          onClick={() =>
            handleItemClick({
              ...item,
              visualState: itemVisualState,
            })
          }
        >
          {singleSelect ? <TickCircle size="16" color="currentColor" aria-hidden="true"
            className={clsx("order-last shrink-0 text-[var(--color-text-300)]", !isSelectedItem && "invisible")} /> : null}
          <div className="flex min-w-0 flex-1 items-center gap-[12px]">
            {renderMenuItemLeading(
              itemType,
              {
                ...item,
                visualState: itemVisualState,
              },
              avatarSrc,
              countryCode,
            )}

            <div className="flex min-w-0 flex-1 items-center gap-[8px] tracking-[-0.5px]">
              <p
                title={truncateItemLabels ? item.label : undefined}
                className={clsx(
                  "text-heading-8",
                  truncateItemLabels ? "min-w-0 flex-1 truncate" : "shrink-0",
                  isSelectedItem
                    ? "text-[var(--color-text-300)]"
                    : isHoveredItem
                      ? "text-[var(--color-text-200)]"
                      : "text-[var(--color-text-200)]",
                )}
              >
                {item.label}
              </p>

              {item.supportingText ? (
                <p
                  className={clsx(
                    "min-w-0 flex-1 text-body-4",
                    isSelectedItem
                      ? "text-[var(--color-text-300)]"
                      : isHoveredItem
                        ? "text-[var(--color-text-200)]"
                        : "text-[var(--color-text-100)]",
                  )}
                >
                  {item.supportingText}
                </p>
              ) : null}
            </div>
          </div>
        </button>
      );
    });
  }

  /**
   * Monta el menú junto al disparador o, con `portal`, en `document.body`. Los eventos de React
   * siguen propagándose por el árbol de componentes en ambos casos.
   *
   * @param {import("react").ReactElement} content - Menú.
   * @returns {import("react").ReactNode} Menú montado.
   */
  function renderMenuContent(content) {
    return usePortal && typeof document !== "undefined" ? createPortal(content, document.body) : content;
  }
}

export default DropdownMenu;
