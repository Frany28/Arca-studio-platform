import { useState } from "react";
import { Calendar2 } from "iconsax-react";
import Input from "../../../components/ui/Input/Input.jsx";
import Label from "../../../components/ui/Label/Label.jsx";
import DateRangeField from "../../../components/ui/DateRangePicker/DateRangeField.jsx";
import InfoHint from "../../../components/ui/Tooltip/InfoHint.jsx";
import { DEFAULT_IN_PROCESS_STAGE_PROGRESS, PROJECT_CONFIGURATION_LIMITS } from "../../../../../Backend/src/domain/projectConfiguration.js";
import { PROJECT_STATUS } from "../../../../../Backend/src/domain/projectStatus.js";
import { configurationFieldProps, previewProgress, STAGE_STATUS_ITEMS } from "../utils/projectConfigurationForm.js";
import { ConfigurationSelect } from "./ConfigurationFields.jsx";
import { ScheduleAddButton, ScheduleInput, ScheduleRemoveButton, updateScheduleRow } from "./ConfigurationScheduleControls.jsx";

/** Reutiliza el calendario de Cotizaciones sin alterar el contrato de fechas YYYY-MM-DD. */
function ProjectDateField({ ariaLabel, disabled, error, label, onChange, range = false, required = false, value }) {
  const dates = range ? { from: value?.from ?? null, to: value?.to ?? null }
    : { from: value || null, to: value || null };
  const hasDate = Boolean(dates.from);
  return (
    <div className="group/date relative flex min-w-0 flex-col gap-[8px]">
      <Label label={label} required={required} information={false} state={disabled ? "Disabled" : "Default"} />
      <DateRangeField align="end" monthsShown={range ? 2 : 1} aria-label={ariaLabel || label} disabled={disabled} invalid={Boolean(error)}
        className="min-w-0" placeholder="Indefinido"
        selection={range ? "range" : "single"} value={dates}
        onChange={(selected) => onChange(range
          ? { from: selected.from, to: selected.to }
          : selected.from)} />
      {hasDate && !disabled ? (
        <button type="button" aria-label={`Quitar ${label.toLowerCase()}`}
          className="absolute right-[40px] top-[30px] z-[2] flex size-[28px] items-center justify-center rounded-[var(--radius-2)] bg-[var(--color-neutral-100)] text-[var(--color-text-100)] opacity-0 transition-[opacity,color] duration-150 hover:text-[var(--color-text-300)] focus-visible:opacity-100 focus-visible:outline-2 group-hover/date:opacity-100 motion-reduce:transition-none"
          onClick={() => onChange(range ? { from: null, to: null } : null)}>
          <span aria-hidden="true" className="text-[20px] leading-none">×</span>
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
  const canAddStage = !disabled && stages.length < PROJECT_CONFIGURATION_LIMITS.maxStages;
  const canAddMilestone = !disabled && milestones.length < PROJECT_CONFIGURATION_LIMITS.maxMilestones;
  return (
    <div className="project-configuration-section-enter flex min-w-0 flex-col gap-[16px]" data-project-tracking-editor>
      <div className="project-configuration-grid">
        <div className="flex min-w-0 flex-col gap-[8px]">
          <div className="flex min-w-0 items-center gap-[2px]">
            <Label label="Progreso General del proyecto" required={false} information={false} />
            <InfoHint label="Información sobre el progreso general del proyecto"
              text={`Promedio del avance de las fases planificadas. Las pendientes cuentan como 0 %, las finalizadas como 100 % y las fases en proceso sin valor manual como ${DEFAULT_IN_PROCESS_STAGE_PROGRESS} %. El total puede variar al agregar o quitar fases.`}
              open={progressHintOpen} onOpenChange={setProgressHintOpen} />
          </div>
          <Input {...configurationFieldProps("Progreso General del proyecto")}
            showLabel={false} value={`${progress}% de avance`} readOnly aria-label="Progreso General del proyecto" />
        </div>
        <ProjectDateField label="Fecha de entrega estimada" disabled={disabled}
          value={form.estimatedDeliveryDate} error={errors.estimatedDeliveryDate || errors["estimatedDeliveryDate.beforeStart"]}
          onChange={(estimatedDeliveryDate) => onChange({ estimatedDeliveryDate })} />
      </div>

      <section className="flex min-w-0 flex-col gap-[16px] rounded-[var(--radius-3)] border border-[var(--color-neutral-200)] bg-[var(--color-neutral-100)] p-[16px]" aria-labelledby="project-tracking-stages-title">
        <div className="flex flex-wrap items-center justify-between gap-[12px]">
          <h2 id="project-tracking-stages-title" className="text-heading-8 text-[var(--color-text-200)]">Fases del Proyecto</h2>
          <ScheduleAddButton iconSize={20} disabled={!canAddStage} onClick={() => {
            const clientKey = crypto.randomUUID();
            onChange({ stages: [...stages, {
              key: clientKey, clientKey, name: "", status: "pending", startDate: null, endDate: null, progress: "",
            }] });
          }}>Agregar Fase</ScheduleAddButton>
        </div>
        {errors.stages || errors["stages.incomplete"] ? (
          <p role="alert" className="text-body-4 text-[var(--color-danger-100)]">
            {errors.stages || errors["stages.incomplete"]}
          </p>
        ) : null}
        <div className="relative flex min-w-0 flex-col gap-[8px]">
          {stages.map((stage, index) => {
            const update = (key) => (value) => onChange({ stages: updateScheduleRow(stages, index, key, value) });
            const hasLinkedMilestones = Boolean(stage.id && milestones.some((milestone) => milestone.stageId === stage.id));
            return (
              <fieldset key={stage.key} className="project-configuration-row-enter group relative min-w-0 rounded-[var(--radius-2)] bg-[var(--color-neutral-10)] p-[16px] pr-[48px]">
                <legend className="sr-only">Fase {index + 1}</legend>
                <div className="project-tracking-fields project-tracking-fields--stage">
                  <ScheduleInput label={`Fase ${index + 1}`} required maxLength={150}
                    showLeftIcon leftIcon={<Calendar2 size="18" color="currentColor" />}
                    placeholder={index === 0 ? "Ej. Propuesta inicial" : "Ej. Ejecución"}
                    disabled={disabled} value={stage.name}
                    error={errors[`stages.${index}.name`]} onChange={update("name")} />
                  <ConfigurationSelect label="Estado" ariaLabel={`Estado de fase ${index + 1}`} value={stage.status || "pending"} options={STAGE_STATUS_ITEMS}
                    requiredForCompletion triggerHeightClassName="h-[39px]"
                    disabled={disabled} error={errors[`stages.${index}.status`]} onChange={update("status")} />
                  <ProjectDateField label="Tiempo estimado" ariaLabel={`Tiempo estimado de fase ${index + 1}`} required range disabled={disabled}
                    value={{ from: stage.startDate, to: stage.endDate }}
                    error={errors[`stages.${index}.startDate`] || errors[`stages.${index}.endDate`]}
                    onChange={({ from, to }) => onChange({
                      stages: stages.map((row, current) => current === index ? {
                        ...row, startDate: from, endDate: to,
                      } : row),
                    })} />
                  {stage.status === PROJECT_STATUS.IN_PROCESS ? (
                    <ScheduleInput label="Avance (%)" name={`stages.${index}.progress`} type="number"
                      min={0} max={100} step={1} inputMode="numeric"
                      placeholder={String(DEFAULT_IN_PROCESS_STAGE_PROGRESS)}
                      disabled={disabled} value={stage.progress}
                      error={errors[`stages.${index}.progress`]} onChange={update("progress")} />
                  ) : null}
                </div>
                {index > 0 ? (
                  <div className="absolute right-0 top-0">
                    <ScheduleRemoveButton plain disabled={disabled || hasLinkedMilestones} label={`Quitar fase ${index + 1}`}
                      onClick={() => onChange({ stages: stages.filter((row) => row.key !== stage.key) })} />
                  </div>
                ) : null}
                {hasLinkedMilestones ? <p className="text-body-4 text-[var(--color-text-100)]">Esta fase tiene hitos asociados y no puede retirarse desde este formulario.</p> : null}
              </fieldset>
            );
          })}
        </div>
      </section>

      <section className="flex min-w-0 flex-col gap-[16px] border-b border-[var(--color-neutral-200)] pb-[16px]" aria-labelledby="project-tracking-milestones-title">
        <div className="flex flex-wrap items-center justify-between gap-[12px]">
          <h2 id="project-tracking-milestones-title" className="text-heading-8 text-[var(--color-text-200)]">Hitos del Proyecto</h2>
          <ScheduleAddButton iconSize={20} disabled={!canAddMilestone} onClick={() => onChange({ milestones: [...milestones, {
            key: crypto.randomUUID(), title: "", dueDate: null,
          }] })}>Agregar Hito</ScheduleAddButton>
        </div>
        {milestones.map((milestone, index) => {
          const update = (key) => (value) => onChange({ milestones: updateScheduleRow(milestones, index, key, value) });
          return (
            <div key={milestone.key} className="project-configuration-row-enter group relative min-w-0 border-t border-[var(--color-neutral-200)] py-[16px] pr-[48px]">
              <div className="project-tracking-fields project-tracking-fields--milestone">
                <ScheduleInput label="Hito" aria-label={`Hito ${index + 1}`} required maxLength={150} disabled={disabled}
                  showLeftIcon leftIcon={<Calendar2 size="18" color="currentColor" />}
                  placeholder={index === 0 ? "Ej. Diseño de interiores" : "Ej. Instalación en sitio"}
                  value={milestone.title} error={errors[`milestones.${index}.title`]} onChange={update("title")} />
                <ProjectDateField label="Fecha estimada" ariaLabel={`Fecha estimada de hito ${index + 1}`} disabled={disabled} required
                  value={milestone.dueDate} error={errors[`milestones.${index}.dueDate`]}
                  onChange={update("dueDate")} />
              </div>
              <div className={`absolute right-[8px] top-[8px] transition-opacity duration-150 motion-reduce:transition-none ${index === 0 ? "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100" : ""}`}>
                <ScheduleRemoveButton plain disabled={disabled} label={`Quitar hito ${index + 1}`}
                  onClick={() => onChange({ milestones: milestones.filter((row) => row.key !== milestone.key) })} />
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}

