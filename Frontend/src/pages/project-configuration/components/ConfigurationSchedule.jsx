import { Add, CloseCircle } from "iconsax-react";
import Button from "../../../components/ui/Button/Button.jsx";
import Input from "../../../components/ui/Input/Input.jsx";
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

function AddRow({ children, onClick }) {
  return <Button theme="Primary" type="Solid" size="S" fitContent showRightIcon={false}
    iconLeft={<Add size="16" color="currentColor" />} onClick={onClick}>{children}</Button>;
}

function RemoveRow({ label, onClick }) {
  return <Button theme="Primary" type="Link" size="S" fitContent showText={false}
    showRightIcon={false} iconLeft={<CloseCircle size="18" color="currentColor" />} aria-label={label} onClick={onClick} />;
}

/** Compone entrega, fases y hitos con fechas civiles y progreso derivado de las fases. */
export function ConfigurationTracking({ errors, form, onChange }) {
  const { stages, milestones } = form;
  return (
    <div className="flex flex-col gap-[16px]">
      <div className="project-configuration-grid">
        <Input {...configurationFieldProps("Progreso General del proyecto")} value={`${previewProgress(stages)}% del proyecto finalizado`} readOnly />
        <RowInput label="Fecha de entrega estimada" type="date" value={form.estimatedDeliveryDate}
          error={errors.estimatedDeliveryDate || errors["estimatedDeliveryDate.beforeStart"]}
          onChange={(estimatedDeliveryDate) => onChange({ estimatedDeliveryDate })} />
      </div>
      <section className={ROW_CARD} aria-label="Fases del Proyecto">
        <div className="flex flex-wrap items-center justify-between gap-[8px]">
          <h2 className="text-body-3">Fases del Proyecto</h2>
          <AddRow onClick={() => onChange({ stages: [...stages, { key: crypto.randomUUID(), name: "", status: "pending" }] })}>Agregar fase</AddRow>
        </div>
        {errors.stages || errors["stages.incomplete"] ? <p role="alert">{errors.stages || errors["stages.incomplete"]}</p> : null}
        {stages.map((stage, index) => {
          const update = (key) => (value) => onChange({ stages: updateRow(stages, index, key, value) });
          return (
            <fieldset key={stage.key} className="min-w-0 rounded-[var(--radius-2)] bg-[var(--color-neutral-bg)] p-[12px]">
              <legend className="sr-only">Fase {index + 1}</legend>
              <div className="project-configuration-grid">
                <RowInput label={`Fase ${index + 1}`} required maxLength={150} value={stage.name}
                  error={errors[`stages.${index}.name`]} onChange={update("name")} />
                <ConfigurationSelect label="Estado" value={stage.status} options={STAGE_STATUS_ITEMS}
                  error={errors[`stages.${index}.status`]} onChange={(event) => update("status")(event.target.value)} />
                <div className="project-configuration-date-pair">
                  <RowInput label="Inicio estimado" type="date" value={stage.startDate} error={errors[`stages.${index}.startDate`]} onChange={update("startDate")} />
                  <RowInput label="Fin estimado" type="date" value={stage.endDate} error={errors[`stages.${index}.endDate`]} onChange={update("endDate")} />
                </div>
              </div>
              <div className="flex justify-end">
                <RemoveRow label={`Quitar fase ${index + 1}`} onClick={() => onChange({ stages: stages.filter((row) => row.key !== stage.key) })} />
              </div>
            </fieldset>
          );
        })}
      </section>
      <section className="flex min-w-0 flex-col gap-[16px]" aria-label="Hitos del Proyecto">
        <div className="flex flex-wrap items-center justify-between gap-[8px]">
          <h2 className="text-body-3">Hitos del Proyecto</h2>
          <AddRow onClick={() => onChange({ milestones: [...milestones, { key: crypto.randomUUID(), title: "", dueDate: null }] })}>Agregar hito</AddRow>
        </div>
        {milestones.map((milestone, index) => {
          const update = (key) => (value) => onChange({ milestones: updateRow(milestones, index, key, value) });
          return (
            <div key={milestone.key} className="project-configuration-grid border-t border-[var(--color-neutral-200)] pt-[16px]">
              <RowInput label={`Hito ${index + 1}`} required maxLength={150} value={milestone.title}
                error={errors[`milestones.${index}.title`]} onChange={update("title")} />
              <RowInput label="Fecha estimada" type="date" value={milestone.dueDate}
                error={errors[`milestones.${index}.dueDate`]} onChange={update("dueDate")} />
              <RemoveRow label={`Quitar hito ${index + 1}`} onClick={() => onChange({ milestones: milestones.filter((row) => row.key !== milestone.key) })} />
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
