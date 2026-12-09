import { updateScheduleRow } from "../utils/projectConfigurationForm.js";
import { ScheduleAddButton, ScheduleInput, ScheduleRemoveButton } from "./ConfigurationScheduleControls.jsx";

const WARRANTY_FIELDS = [
  ["product", "Producto", 150], ["model", "Modelo", 100], ["code", "Código", 100],
  ["startDate", "Fecha de inicio"], ["serviceDate", "Fecha de servicio"], ["endDate", "Fecha de finalización y último servicio"],
];
const ROW_CARD = "flex min-w-0 flex-col gap-[16px] rounded-[var(--radius-3)] border border-[var(--color-neutral-200)] bg-[var(--color-neutral-100)] p-[16px]";

/** Permite completar o retirar garantías con sus identidades estables. */
export function ConfigurationWarranties({ errors, rows, onChange }) {
  return (
    <div className="flex flex-col items-start gap-[16px]">
      {rows.map((row, index) => (
        <fieldset key={row.key} className={`${ROW_CARD} w-full`}>
          <legend className="sr-only">Garantía {index + 1}</legend>
          <div className="project-configuration-grid">
            {WARRANTY_FIELDS.map(([key, label, maxLength]) => (
              <ScheduleInput key={key} label={label} required maxLength={maxLength} type={maxLength ? undefined : "date"}
                value={row[key]} error={errors[`warranties.${index}.${key}`]}
                onChange={(value) => onChange(updateScheduleRow(rows, index, key, value))} />
            ))}
          </div>
          <div className="flex justify-end">
            <ScheduleRemoveButton label={`Quitar garantía ${index + 1}`} onClick={() => onChange(rows.filter((item) => item.key !== row.key))} />
          </div>
        </fieldset>
      ))}
      <ScheduleAddButton onClick={() => onChange([...rows, { key: crypto.randomUUID() }])}>Agregar garantía</ScheduleAddButton>
    </div>
  );
}
