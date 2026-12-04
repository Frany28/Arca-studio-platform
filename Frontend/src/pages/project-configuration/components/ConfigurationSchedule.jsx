import { useState } from "react";
import { Add, CloseCircle } from "iconsax-react";
import Button from "../../../components/ui/Button/Button.jsx";
import Input from "../../../components/ui/Input/Input.jsx";
import Label from "../../../components/ui/Label/Label.jsx";
import DateRangeField from "../../../components/ui/DateRangePicker/DateRangeField.jsx";
import InfoHint from "../../../components/ui/Tooltip/InfoHint.jsx";
import { configurationFieldProps, previewProgress, STAGE_STATUS_ITEMS } from "../utils/projectConfigurationForm.js";
import { ConfigurationSelect } from "./ConfigurationFields.jsx";

const WARRANTY_FIELDS = [
  ["product", "Producto", 150], ["model", "Modelo", 100], ["code", "Código", 100],
  ["startDate", "Fecha de inicio"], ["serviceDate", "Fecha de servicio"], ["endDate", "Fecha de finalización y último servicio"],
];
const ROW_CARD = "flex min-w-0 flex-col gap-[16px] rounded-[var(--radius-3)] border border-[var(--color-neutral-200)] bg-[var(--color-neutral-100)] p-[16px]";

/** Actualiza una sola fila conservando las claves persistidas y locales. */
function updateRow(rows, index, key, value) {
  return rows.map((row, current) => current === index ? { ...row, [key]: value } : row);
}

function RowInput({ label, error, type, value, onChange, ...props }) {
  return (
    <Input {...configurationFieldProps(label, error)} {...props} value={value ?? ""}
      inputHtmlType={type} onChange={(event) => onChange(event.target.value)} />
  );
}

function AddRow({ children, disabled, onClick }) {
  return <Button theme="Primary" type="Solid" size="S" fitContent showRightIcon={false}
    disabled={disabled} iconLeft={<Add size="16" color="currentColor" />} onClick={onClick}>{children}</Button>;
}

function RemoveRow({ label, disabled, onClick }) {
  return <Button theme="Primary" type="Link" size="S" fitContent showText={false}
    disabled={disabled} showRightIcon={false} iconLeft={<CloseCircle size="18" color="currentColor" />}
    aria-label={label} onClick={onClick} />;
}

/** Reutiliza el calendario de Cotizaciones sin alterar el contrato de fechas YYYY-MM-DD. */
function ProjectDateField({ disabled, error, label, onChange, range = false, required = false, value }) {
  const dates = range ? { from: value?.from ?? null, to: value?.to ?? null }
    : { from: value || null, to: value || null };
  const hasDate = Boolean(dates.from);
  return (
    <div className="flex min-w-0 flex-col gap-[8px]">
      <Label label={label} required={required} information={false} state={disabled ? "Disabled" : "Default"} />
      <DateRangeField align="end" monthsShown={1} aria-label={label} disabled={disabled} invalid={Boolean(error)}
        className="min-w-0" placeholder="Indefinido"
        selection={range ? "range" : "single"} value={dates}
        onChange={(selected) => onChange(range
          ? { from: selected.from, to: selected.to }
          : selected.from)} />
      {hasDate && !disabled ? (
        <button type="button" className="self-start text-body-4 text-[var(--color-text-200)] underline-offset-2 transition-colors hover:underline focus-visible:outline-2 motion-reduce:transition-none"
          onClick={() => onChange(range ? { from: null, to: null } : null)}>
          Quitar fecha
        </button>
      ) : null}
      {error ? <p role="alert" className="text-body-4 text-[var(--color-danger-100)]">{error}</p> : null}
    </div>
  );
}

/** Seguimiento de Figma 3727:619723; campos reales y calendario compartido. */
export function ConfigurationTracking({ disabled, errors, form, onChange }) {
  const { stages, milestones } = form;
  const [progressHintOpen, setProgressHintOpen] = useState(false);
  const progress = previewProgress(stages);
  return (
    <div className="project-configuration-section-enter flex min-w-0 flex-col gap-[16px]" data-project-tracking-editor>
      <div className="project-configuration-grid">
        <div className="flex min-w-0 flex-col gap-[8px]">
          <div className="flex min-w-0 items-center gap-[2px]">
            <Label label="Progreso General del proyecto" required={false} information={false} />
            <InfoHint label="Información sobre el progreso general del proyecto"
              text="Calculado automáticamente según el avance de las fases del proyecto. Cada fase finalizada aporta la misma proporción al porcentaje total."
              open={progressHintOpen} onOpenChange={setProgressHintOpen} />
          </div>
          <Input {...configurationFieldProps("Progreso General del proyecto")}
            showLabel={false} value={`${progress}% del proyecto finalizado`} readOnly aria-label="Progreso General del proyecto" />
        </div>
        <ProjectDateField label="Fecha de entrega estimada" disabled={disabled}
          value={form.estimatedDeliveryDate} error={errors.estimatedDeliveryDate || errors["estimatedDeliveryDate.beforeStart"]}
          onChange={(estimatedDeliveryDate) => onChange({ estimatedDeliveryDate })} />
      </div>

      <section className={ROW_CARD} aria-labelledby="project-tracking-stages-title">
        <div className="flex flex-wrap items-center justify-between gap-[12px]">
          <h2 id="project-tracking-stages-title" className="text-heading-8 text-[var(--color-text-200)]">Fases del Proyecto</h2>
          <AddRow disabled={disabled} onClick={() => onChange({ stages: [...stages, {
            key: crypto.randomUUID(), name: "", status: "pending", startDate: null, endDate: null,
          }] })}>Agregar Fase</AddRow>
        </div>
        {errors.stages || errors["stages.incomplete"] ? (
          <p role="alert" className="text-body-4 text-[var(--color-danger-100)]">
            {errors.stages || errors["stages.incomplete"]}
          </p>
        ) : null}
        <div className="flex min-w-0 flex-col gap-[16px]">
          {stages.map((stage, index) => {
            const update = (key) => (value) => onChange({ stages: updateRow(stages, index, key, value) });
            return (
              <fieldset key={stage.key} className="project-configuration-row-enter relative min-w-0 rounded-[var(--radius-2)] bg-[var(--color-neutral-10)] p-[16px] pr-[52px]">
                <legend className="sr-only">Fase {index + 1}</legend>
                <div className="project-tracking-fields">
                  <RowInput label={`Fase ${index + 1}`} required maxLength={150}
                    placeholder={index === 0 ? "Ej. Propuesta inicial" : "Ej. Ejecución"}
                    disabled={disabled} value={stage.name}
                    error={errors[`stages.${index}.name`]} onChange={update("name")} />
                  <ConfigurationSelect label="Estado" value={stage.status || "pending"} options={STAGE_STATUS_ITEMS}
                    disabled={disabled} error={errors[`stages.${index}.status`]} onChange={update("status")} />
                  <ProjectDateField label="Tiempo estimado" required range disabled={disabled}
                    value={{ from: stage.startDate, to: stage.endDate }}
                    error={errors[`stages.${index}.startDate`] || errors[`stages.${index}.endDate`]}
                    onChange={({ from, to }) => onChange({
                      stages: stages.map((row, current) => current === index ? {
                        ...row, startDate: from, endDate: to,
                      } : row),
                    })} />
                </div>
                <div className="absolute right-[8px] top-[12px]">
                  <RemoveRow disabled={disabled} label={`Quitar fase ${index + 1}`}
                    onClick={() => onChange({ stages: stages.filter((row) => row.key !== stage.key) })} />
                </div>
              </fieldset>
            );
          })}
        </div>
      </section>

      <section className="flex min-w-0 flex-col gap-[16px]" aria-labelledby="project-tracking-milestones-title">
        <div className="flex flex-wrap items-center justify-between gap-[12px]">
          <h2 id="project-tracking-milestones-title" className="text-heading-8 text-[var(--color-text-200)]">Hitos del Proyecto</h2>
          <AddRow disabled={disabled} onClick={() => onChange({ milestones: [...milestones, {
            key: crypto.randomUUID(), title: "", dueDate: null,
          }] })}>Agregar Hito</AddRow>
        </div>
        {milestones.map((milestone, index) => {
          const update = (key) => (value) => onChange({ milestones: updateRow(milestones, index, key, value) });
          return (
            <div key={milestone.key} className="project-configuration-row-enter relative min-w-0 border-t border-[var(--color-neutral-200)] py-[16px] pr-[52px]">
              <div className="project-tracking-fields project-tracking-fields--milestone">
                <RowInput label={`Hito ${index + 1}`} required maxLength={150} disabled={disabled}
                  placeholder={index === 0 ? "Ej. Diseño de interiores" : "Ej. Instalación en sitio"}
                  value={milestone.title} error={errors[`milestones.${index}.title`]} onChange={update("title")} />
                <ProjectDateField label="Fecha estimada" disabled={disabled} required
                  value={milestone.dueDate} error={errors[`milestones.${index}.dueDate`]}
                  onChange={update("dueDate")} />
              </div>
              <div className="absolute right-[8px] top-[12px]">
                <RemoveRow disabled={disabled} label={`Quitar hito ${index + 1}`}
                  onClick={() => onChange({ milestones: milestones.filter((row) => row.key !== milestone.key) })} />
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}

/** Permite completar o retirar garantías con sus identidades estables. */
export function ConfigurationWarranties({ errors, rows, onChange }) {
  return (
    <div className="flex flex-col items-start gap-[16px]">
      {rows.map((row, index) => (
        <fieldset key={row.key} className={`${ROW_CARD} w-full`}>
          <legend className="sr-only">Garantía {index + 1}</legend>
          <div className="project-configuration-grid">
            {WARRANTY_FIELDS.map(([key, label, maxLength]) => (
              <RowInput key={key} label={label} required maxLength={maxLength} type={maxLength ? undefined : "date"}
                value={row[key]} error={errors[`warranties.${index}.${key}`]}
                onChange={(value) => onChange(updateRow(rows, index, key, value))} />
            ))}
          </div>
          <div className="flex justify-end">
            <RemoveRow label={`Quitar garantía ${index + 1}`} onClick={() => onChange(rows.filter((item) => item.key !== row.key))} />
          </div>
        </fieldset>
      ))}
      <AddRow onClick={() => onChange([...rows, { key: crypto.randomUUID() }])}>Agregar garantía</AddRow>
    </div>
  );
}
