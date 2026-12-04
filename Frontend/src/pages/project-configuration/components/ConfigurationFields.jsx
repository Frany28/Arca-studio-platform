import { useId } from "react";
import { ArrowDown2 } from "iconsax-react";

/** Selector nativo para catálogos pequeños, con etiqueta y error explícitos. */
export function ConfigurationSelect({ label, error, options, prompt, ...props }) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-[6px]">
      <label htmlFor={id} className="text-body-3">{label}</label>
      <div className="relative">
        <select {...props} id={id} aria-invalid={Boolean(error) || undefined} aria-describedby={error ? `${id}-error` : undefined}
          className="text-body-3 h-[40px] w-full appearance-none rounded-[var(--radius-2)] border border-[var(--color-neutral-200)] bg-[var(--color-neutral-100)] pl-[12px] pr-[36px] text-[var(--color-text-300)] hover:border-[var(--color-neutral-400)] focus-visible:outline-2 focus-visible:outline-[var(--color-text-300)] aria-invalid:border-[var(--color-danger-100)]">
          {prompt ? <option value="">{prompt}</option> : null}
          {options.map(({ id: value, label: text }) => <option key={value} value={value}>{text}</option>)}
        </select>
        <ArrowDown2 aria-hidden="true" color="currentColor" size="18" className="pointer-events-none absolute right-[12px] top-1/2 -translate-y-1/2 text-[var(--color-text-200)]" />
      </div>
      {error ? <p id={`${id}-error`} className="text-body-4 text-[var(--color-danger-100)]">{error}</p> : null}
    </div>
  );
}
