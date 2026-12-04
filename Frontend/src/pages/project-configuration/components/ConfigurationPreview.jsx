import { useEffect, useRef } from "react";
import Button from "../../../components/ui/Button/Button.jsx";
import { getProjectTypeLabel } from "../../../utils/projectTypeDisplay.js";
import ProjectOverviewHeader from "../../projects/components/ProjectOverviewHeader.jsx";
import ProjectInfoPanel from "../../projects/panels/ProjectInfoPanel.jsx";
import { parseProjectArea, parseCoordinates, previewProgress } from "../utils/projectConfigurationForm.js";

/** Presenta los datos locales con el encabezado y el panel de información del detalle del proyecto. */
export default function ConfigurationPreview({ form, tracking, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  const coordinates = parseCoordinates(form.coordinates);
  const project = {
    title: form.name.trim() || "Proyecto sin nombre",
    category: form.projectType ? getProjectTypeLabel(form.projectType) : "",
    projectType: form.projectType,
    generalArea: parseProjectArea(form.generalArea, form.generalAreaUnit) || null,
    constructionArea: parseProjectArea(form.constructionArea, form.constructionAreaUnit) || null,
    areaUnit: "m²",
    location: form.location,
    locationCoordinates: coordinates?.latitude != null ? coordinates : null,
    progressValue: previewProgress(tracking.stages),
    technicalSpecifications: [
      ["zoning", "Zonificación"], ["procedures", "Procedimientos"],
      ["conditions", "Condiciones"], ["equipment", "Equipo utilizado"],
    ].filter(([key]) => form[key].trim()).map(([id, title]) => ({ id, title, description: form[id], defaultOpen: true })),
  };
  return (
    <dialog ref={dialog} aria-labelledby="configuration-preview-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="fixed m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-[960px] overflow-y-auto rounded-[var(--radius-3)] border border-[var(--color-neutral-200)] bg-[var(--color-neutral-bg)] p-[16px] text-[var(--color-text-300)] backdrop:bg-black/60 sm:p-[24px]">
      <header className="mb-[16px] flex flex-wrap items-center justify-between gap-[8px]">
        <h2 id="configuration-preview-title" className="text-heading-6">Vista previa</h2>
        <Button theme="Primary" type="Outline" size="S" fitContent showLeftIcon={false} showRightIcon={false} onClick={onClose}>Cerrar vista previa</Button>
      </header>
      <ProjectOverviewHeader project={project} />
      <div className="my-[16px] flex flex-wrap gap-[16px] text-body-3">
        {form.clientName ? <p>Cliente: {form.clientName}</p> : null}
        {form.assignees.length ? <p>Responsables: {form.assignees.map((person) => person.name).join(", ")}</p> : null}
      </div>
      <ProjectInfoPanel project={project} preview />
    </dialog>
  );
}
