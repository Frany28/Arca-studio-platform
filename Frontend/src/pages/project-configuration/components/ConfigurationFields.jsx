import { useId, useMemo } from "react";
import DropdownMenu from "../../../components/ui/DropdownMenu/DropdownMenu.jsx";
import HintText from "../../../components/ui/HintText/HintText.jsx";
import Label from "../../../components/ui/Label/Label.jsx";

/** Compone el dropdown del sistema con etiqueta, selección única y error del formulario. */
export function ConfigurationSelect({ ariaLabel, disabled, label, error, options, prompt, requiredForCompletion = false, triggerHeightClassName = "h-[36px]", value, onChange }) {
  const id = useId();
  const selectedLabel = options.find((option) => option.id === value)?.label;
  const description = [selectedLabel ? `${id}-selection` : null, error ? `${id}-error` : null].filter(Boolean).join(" ");
  const items = useMemo(() => prompt && value ? [{ id: "", label: prompt, type: "Text" }, ...options] : options, [options, prompt, value]);
  return (
    <div className="flex min-w-0 flex-col gap-[8px]">
      <Label htmlFor={id} label={label} information={false} required={requiredForCompletion} state={error ? "Error" : "Default"} />
      {selectedLabel ? <span id={`${id}-selection`} className="sr-only">{selectedLabel}</span> : null}
      <DropdownMenu
        aria-label={ariaLabel || label}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={description || undefined}
        triggerId={id}
        triggerHeightClassName={triggerHeightClassName}
        triggerPaddingXClassName="px-[16px]"
        triggerWrapperClassName={error ? "!border-[var(--color-danger-100)]" : undefined}
        type="Text"
        label={prompt || "Selecciona una opción"}
        supportingText=""
        items={items}
        selectedItemId={value}
        onItemSelect={(item) => onChange(item.id)}
        disabled={disabled}
        truncateTriggerLabel
        truncateItemLabels
        showContainer
        interactive
        portal
        singleSelect
      />
      {error ? <HintText id={`${id}-error`} state="Error" hintText={error} role="alert" /> : null}
    </div>
  );
}
