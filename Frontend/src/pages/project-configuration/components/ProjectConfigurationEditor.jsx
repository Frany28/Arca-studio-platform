import { useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ExportSquare } from "iconsax-react";
import AdminPageTitle from "../../../components/AdminPageTitle.jsx";
import Button from "../../../components/ui/Button/Button.jsx";
import ProgressStepBase from "../../../components/ui/ProgressStepBase.jsx";
import { useInvalidFieldFocus } from "../../../hooks/useInvalidFieldFocus.js";
import { useUnsavedChangesGuard } from "../../../hooks/useUnsavedChangesGuard.js";
import ArchitectProjectInformationForm from "../../architect-dashboard/components/ArchitectProjectInformationForm.jsx";
import {
  CONFIGURATION_STEPS, describeMissingRequirements, toFieldErrors, toGeneralForm, toGeneralPayload,
  toTrackingForm, toTrackingPayload, toWarrantiesForm, toWarrantiesPayload, validateGeneralForm, validateTrackingForm,
} from "../utils/projectConfigurationForm.js";
import ConfigurationFiles from "./ConfigurationFiles.jsx";
import ConfigurationExitDialog from "./ConfigurationExitDialog.jsx";
import ConfigurationPreview from "./ConfigurationPreview.jsx";
import { ConfigurationWarranties } from "./ConfigurationSchedule.jsx";
import { ConfigurationTracking } from "./ConfigurationTracking.jsx";

export const NEW_PROJECT_PATH = "/dashboard-arquitecto/nuevo-proyecto";
const MANAGE_PROJECTS_PATH = "/gestion-proyectos";
const FORM_ADAPTERS = { general: toGeneralForm, tracking: toTrackingForm, warranties: toWarrantiesForm };
const SECTION_PAYLOADS = { general: toGeneralPayload, tracking: toTrackingPayload, warranties: toWarrantiesPayload };

function initialForms(configuration) {
  return Object.fromEntries(Object.entries(FORM_ADAPTERS).map(([id, toForm]) => [id, toForm(configuration)]));
}

/** Conserva cada sección al navegar y guarda solo mediante los contratos administrativos de borrador. */
export default function ProjectConfigurationEditor({ projectId, workflow }) {
  const navigate = useNavigate();
  const [query, setQuery] = useSearchParams();
  const requested = query.get("etapa");
  const index = projectId ? Math.max(0, CONFIGURATION_STEPS.findIndex((step) => step.id === requested)) : 0;
  const step = CONFIGURATION_STEPS[index].id;
  const [saved, setSaved] = useState(() => initialForms(workflow.configuration));
  const [forms, setForms] = useState(saved);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState(false);
  const [exitIssue, setExitIssue] = useState(null);
  const [busy, setBusy] = useState(false);
  const writeInProgress = useRef(false);
  const contentRef = useRef(null);
  const headingRef = useRef(null);
  const dirty = Object.keys(saved).filter((key) => JSON.stringify(saved[key]) !== JSON.stringify(forms[key]));
  const guard = useUnsavedChangesGuard({ when: true, warnBeforeUnload: dirty.length > 0 || busy });
  const focusInvalidField = useInvalidFieldFocus({ getContainer: () => contentRef.current });

  function goTo(id) {
    setQuery({ etapa: id }, { replace: true });
    window.requestAnimationFrame(() => headingRef.current?.focus());
  }

  function selectStep(id) {
    setErrors({});
    setMessage("");
    goTo(id);
  }

  function update(updateValues) {
    setForms((current) => ({ ...current, [step]: step === "warranties" ? updateValues : { ...current[step], ...updateValues } }));
    setErrors((current) => step === "warranties"
      ? {} : Object.fromEntries(Object.entries(current).filter(([key]) => !Object.keys(updateValues).some((updatedKey) =>
        key === updatedKey || key.startsWith(`${updatedKey}.`) || (updatedKey === "stages" && key === "estimatedDeliveryDate.beforeStart")))));
  }

  function applySaved(section, configuration) {
    const value = FORM_ADAPTERS[section](configuration);
    setSaved((current) => ({ ...current, [section]: value }));
    setForms((current) => ({ ...current, [section]: value }));
  }

  function createDraftFromGeneral() {
    const { name, ...general } = toGeneralPayload(forms.general);
    return workflow.createDraft({ clientId: forms.general.clientId, name, general });
  }

  async function saveSection(section) {
    const result = await workflow.saveSection(section, SECTION_PAYLOADS[section](forms[section]));
    applySaved(section, result.configuration);
  }

  /** Confirma la salida solo cuando el servidor haya guardado todas las secciones modificadas. */
  async function saveAndExit() {
    if (writeInProgress.current) return;
    if (dirty.length === 0) {
      guard.proceed();
      return;
    }
    setExitIssue(null);
    if (dirty.includes("general")) {
      const invalid = validateGeneralForm(forms.general);
      if (Object.keys(invalid).length) {
        setExitIssue({ section: "general", fields: invalid, message: Object.values(invalid).join(" ") });
        return;
      }
    }
    writeInProgress.current = true;
    setBusy(true);
    let section = "general";
    try {
      if (!projectId) {
        const { configuration } = await createDraftFromGeneral();
        applySaved("general", configuration);
      } else {
        for (const changedSection of dirty) {
          section = changedSection;
          await saveSection(section);
        }
      }
      guard.proceed();
    } catch (error) {
      const fields = toFieldErrors(error.fields);
      if (error.code === "PROJECT_NAME_ALREADY_EXISTS") fields.name = error.message;
      const label = CONFIGURATION_STEPS.find((item) => item.id === section).label;
      const detail = Object.keys(fields).length ? Object.values(fields).join(" ") : error.message;
      setExitIssue({ section, fields, message: `No se pudo guardar ${label.toLowerCase()}. ${detail || "Intenta de nuevo."}` });
    } finally {
      writeInProgress.current = false;
      setBusy(false);
    }
  }

  function stayInEditor() {
    if (writeInProgress.current) return;
    guard.reset();
    if (exitIssue) {
      const { section, fields, message: issueMessage } = exitIssue;
      setExitIssue(null);
      setErrors(fields);
      setMessage(issueMessage);
      if (section !== step) goTo(section);
      focusInvalidField();
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (writeInProgress.current) return;
    setMessage("");
    setErrors({});
    if (step === "general") {
      const invalid = validateGeneralForm(forms.general, { requireCompletion: true });
      if (Object.keys(invalid).length) {
        setErrors(invalid);
        focusInvalidField();
        return;
      }
    }
    if (step === "tracking") {
      const invalid = validateTrackingForm(forms.tracking);
      if (Object.keys(invalid).length) {
        setErrors(invalid);
        setMessage("Revisa los campos señalados en Seguimiento antes de continuar.");
        focusInvalidField();
        return;
      }
    }
    if (step === "warranties" && dirty.some((id) => id !== step)) {
      goTo(dirty.find((id) => id !== step));
      setMessage("Guarda los cambios de esta etapa antes de finalizar.");
      return;
    }
    writeInProgress.current = true;
    setBusy(true);
    let finalizing = false;
    try {
      if (!projectId) {
        const result = await createDraftFromGeneral();
        guard.allowNavigation();
        navigate(`${NEW_PROJECT_PATH}/${result.projectId}?etapa=tracking`, { replace: true });
        return;
      }
      if (step === "general" || step === "tracking" || (step === "warranties" && dirty.includes(step))) {
        await saveSection(step);
      }
      if (step === "warranties") {
        finalizing = true;
        await workflow.finalize();
        guard.allowNavigation();
        navigate(MANAGE_PROJECTS_PATH, { replace: true });
        return;
      }
      goTo(CONFIGURATION_STEPS[index + 1].id);
    } catch (error) {
      const fields = toFieldErrors(error.fields);
      if (error.code === "PROJECT_NAME_ALREADY_EXISTS") fields.name = error.message;
      if (finalizing && Object.keys(fields).length) {
        const { firstStep, messages } = describeMissingRequirements(fields);
        goTo(firstStep);
        setMessage(messages.join(" "));
      } else {
        setMessage(error.message || "No se pudo guardar el proyecto.");
      }
      setErrors(fields);
      focusInvalidField();
    } finally {
      writeInProgress.current = false;
      setBusy(false);
    }
  }

  const footer = (
    <footer className="project-configuration-footer mt-[16px] flex flex-wrap justify-end gap-[12px] border-t border-[var(--color-neutral-200)] pt-[16px] max-[479px]:[&>button]:flex-1">
      <Button theme="Primary" type="Outline" size="M" fitContent showLeftIcon={false} showRightIcon={false}
        className="h-[41px]" disabled={busy} onClick={() => navigate(MANAGE_PROJECTS_PATH)}>Cancelar</Button>
      <Button theme="Primary" type="Solid" size="M" fitContent showLeftIcon={false} showRightIcon={false}
        className="h-[41px]" htmlType="submit" disabled={busy}>{busy ? "Guardando…" : step === "warranties" ? "Finalizar" : "Guardar y continuar"}</Button>
    </footer>
  );
  return (
    <div className="flex min-w-0 flex-col">
      <header className="project-configuration-header flex items-start justify-between gap-[8px] sm:items-center">
        <div className="flex min-w-0 flex-col gap-[4px]">
          <AdminPageTitle>Nuevo Proyecto</AdminPageTitle>
          <p className="text-body-1">Modo Edición</p>
        </div>
        <Button theme="Primary" type="Solid" size="M" fitContent showRightIcon={false}
          iconLeft={<ExportSquare size="20" color="currentColor" />} onClick={() => setPreview(true)}>Vista previa</Button>
      </header>
      <nav aria-label="Etapas de configuración" className="mt-[16px] mb-[32px] sm:mb-[48px]">
        <ol className="project-configuration-steps">
          {CONFIGURATION_STEPS.map(({ id, label }, position) => (
            <li key={id} className="min-w-0">
              <button type="button" className="flex min-w-0 w-full justify-center rounded-[var(--radius-2)] focus-visible:outline-2"
                aria-label={label} aria-current={step === id ? "step" : undefined}
                disabled={busy || (!projectId && position > 0)} onClick={() => selectStep(id)}>
                <ProgressStepBase aria-label={label} title={label} number={String(position + 1).padStart(2, "0")} size="S" showSubtext={false}
                  state={step === id ? "Active" : position < index ? "Completed" : "Incomplete"} className="w-full min-w-0" />
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <h2 ref={headingRef} tabIndex={-1} id="configuration-section-title" className="sr-only">{CONFIGURATION_STEPS[index].label}</h2>
      {message ? <p role="alert" className="mb-[16px] text-body-3 text-[var(--color-danger-100)]">{message}</p> : null}
      {step === "files" ? <ConfigurationFiles key={projectId} projectId={projectId} projectName={saved.general.name} disabled={busy} /> : null}
      <form noValidate aria-labelledby="configuration-section-title" ref={contentRef} onSubmit={submit} aria-busy={busy || undefined}>
        <fieldset disabled={busy} className="min-w-0">
          {step === "general" ? <ArchitectProjectInformationForm disabled={busy} errors={errors} form={forms.general} projectId={projectId} onChange={update} /> : null}
          {step === "tracking" ? <ConfigurationTracking disabled={busy} errors={errors} form={forms.tracking} onChange={update} /> : null}
          {step === "warranties" ? <ConfigurationWarranties errors={errors} rows={forms.warranties} onChange={update} /> : null}
        </fieldset>
        {footer}
      </form>
      {guard.blocked ? <ConfigurationExitDialog
        busy={busy} error={exitIssue?.message} hasChanges={dirty.length > 0} hasDraft={Boolean(projectId)}
        onStay={stayInEditor} onExit={saveAndExit}
      /> : null}
      {preview ? <ConfigurationPreview form={forms.general} tracking={forms.tracking} onClose={() => setPreview(false)} /> : null}
    </div>
  );
}
