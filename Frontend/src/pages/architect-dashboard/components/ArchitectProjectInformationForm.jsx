import { useEffect, useState } from "react";
import { api } from "../../../api/http.js";
import AssigneeMultiSelect from "../../../components/ui/AssigneeMultiSelect.jsx";
import Input from "../../../components/ui/Input/Input.jsx";
import TextArea from "../../../components/ui/TextArea/TextArea.jsx";
import ProjectLocationSuggestions from "../../../components/ui/ProjectRequestFlow/ProjectLocationSuggestions.jsx";
import useAddressSuggestions from "../../../hooks/useAddressSuggestions.js";
import QuoteEntityTagField from "../../admin-services-quotes/quote-editor/components/QuoteEntityTagField.jsx";
import { useQuoteClientField } from "../../admin-services-quotes/quote-editor/hooks/useQuoteClientField.js";
import { PROJECT_TYPE_ITEMS, configurationFieldProps } from "../../project-configuration/utils/projectConfigurationForm.js";
import { ConfigurationSelect } from "../../project-configuration/components/ConfigurationFields.jsx";

const TECHNICAL_FIELDS = [
  ["zoning", "Zonificación", "Ej. Habitación principal: 18 m²"],
  ["procedures", "Procedimientos", "Describe los procedimientos del proyecto."],
  ["conditions", "Condiciones", "Describe las condiciones del proyecto."],
  ["equipment", "Equipo utilizado", "Indica el equipo utilizado."],
];

const toClientTag = (client) => ({ id: client.id, label: client.name });

/** Selecciona una dirección existente o permite conservar una dirección manual con coordenadas opcionales. */
function ProjectLocationFields({ errors, form, onChange }) {
  const [editing, setEditing] = useState(false);
  const search = useAddressSuggestions({ enabled: editing, query: form.location, selected: Boolean(form.formattedAddress) });
  return (
    <>
      <div className="relative" onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setEditing(false);
      }}>
        <Input {...configurationFieldProps("Ubicación del proyecto", errors.location)}
          maxLength={255} value={form.location} placeholder="Escribe una dirección"
          onChange={(event) => onChange({ coordinates: "", formattedAddress: null, location: event.target.value, providerPlaceId: null })}
          onFocus={() => setEditing(true)}
          onKeyDown={(event) => { if (event.key === "Escape") setEditing(false); }} />
        {search.error ? <p role="status" className="text-body-4">Puedes escribir la dirección manualmente. {search.error}</p> : null}
        <ProjectLocationSuggestions suggestions={search.suggestions} onSelect={(suggestion) => {
          setEditing(false);
          onChange({
            coordinates: suggestion.latitude == null || suggestion.longitude == null ? "" : `${suggestion.latitude}, ${suggestion.longitude}`,
            formattedAddress: suggestion.formattedAddress,
            location: suggestion.formattedAddress.slice(0, 255),
            providerPlaceId: suggestion.placeId ?? null,
          });
        }} />
      </div>
      <Input {...configurationFieldProps("Coordenadas del proyecto", errors.coordinates || errors.latitude || errors.longitude)}
        value={form.coordinates} maxLength={80} placeholder="Latitud, longitud (decimal)"
        onChange={(event) => onChange({ coordinates: event.target.value, formattedAddress: null, providerPlaceId: null })} />
    </>
  );
}

/** Conserva identidades de cliente y responsables de la API y los textos editables del borrador. */
export default function ArchitectProjectInformationForm({ errors, form, projectId, onChange }) {
  const [assignees, setAssignees] = useState({ loading: true, options: [], error: "" });
  const client = form.clientId ? { id: form.clientId, name: form.clientName } : null;
  const changeClient = (selected) => onChange({ clientId: selected?.id ?? null, clientName: selected?.name ?? "" });
  const clientField = useQuoteClientField({ allowNewClient: false, client, onClientChange: changeClient });

  useEffect(() => {
    const controller = new AbortController();
    api.admin.listAssignees({ signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted) setAssignees({ loading: false, options: result.assignees, error: "" });
    }).catch((error) => {
      if (!controller.signal.aborted) setAssignees({ loading: false, options: [], error: error.message });
    });
    return () => controller.abort();
  }, []);

  const updateText = (key) => (event) => onChange({ [key]: event.target.value });
  return (
    <div className="flex flex-col gap-[16px]">
      <div className="project-configuration-grid">
        <Input {...configurationFieldProps("Nombre del proyecto", errors.name)} required maxLength={150}
          value={form.name} placeholder="Ej. Apto. Noventa y Uno" onChange={updateText("name")} />
        <QuoteEntityTagField id="configuration-client" label="Cliente del proyecto" placeholder="Busca un cliente"
          selected={clientField.selectedClient} toTag={toClientTag} remote={clientField.remote}
          query={clientField.query} onQueryChange={clientField.changeQuery} onChange={changeClient}
          emptyMessage="No hay clientes disponibles que coincidan." error={errors.clientId}
          explicitSelection disabled={Boolean(projectId)} />
        <div className="flex min-w-0 flex-col gap-[6px]">
          <span className="text-body-3">Responsables del proyecto</span>
          <AssigneeMultiSelect aria-label="Responsables del proyecto" value={form.assignees}
            options={assignees.options} loading={assignees.loading} error={errors.assigneeIds || assignees.error}
            showAssignmentFeedback={false} showTagAvatars={false}
            onChange={(next) => onChange({ assignees: next })} />
        </div>
      </div>
      <div className="project-configuration-grid">
        <ConfigurationSelect label="Tipo de proyecto" value={form.projectType ?? ""} options={PROJECT_TYPE_ITEMS}
          prompt="Selecciona tipo de proyecto" error={errors.projectType}
          onChange={(event) => onChange({ projectType: event.target.value || null })} />
      </div>
      <div className="project-configuration-grid">
        <Input {...configurationFieldProps("Área general", errors.generalArea)} inputMode="decimal"
          placeholder="Ej. 200 m²" value={form.generalArea} onChange={updateText("generalArea")} />
        <Input {...configurationFieldProps("Área de construcción", errors.constructionArea)} inputMode="decimal"
          placeholder="Ej. 80 m²" value={form.constructionArea} onChange={updateText("constructionArea")} />
      </div>
      <div className="project-configuration-grid">
        <ProjectLocationFields form={form} errors={errors} onChange={onChange} />
      </div>
      <div className="project-configuration-grid project-configuration-grid--technical border-t border-[var(--color-neutral-200)] pt-[16px]">
        {TECHNICAL_FIELDS.map(([key, label, placeholder]) => (
          <TextArea key={key} label={label} required={false} showLabelInfo={false} showHint={Boolean(errors[key])}
            state={errors[key] ? "Error" : "Default"} hintText={errors[key]} placeholder={placeholder}
            maxLength={4000} minHeight={102} value={form[key]} onChange={updateText(key)} resize />
        ))}
      </div>
    </div>
  );
}
