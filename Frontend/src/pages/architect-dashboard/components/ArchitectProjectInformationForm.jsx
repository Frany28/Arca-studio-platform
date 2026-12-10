import { useEffect, useState } from "react";
import { api } from "../../../api/http.js";
import AssigneeMultiSelect from "../../../components/ui/AssigneeMultiSelect.jsx";
import Input from "../../../components/ui/Input/Input.jsx";
import TextArea from "../../../components/ui/TextArea/TextArea.jsx";
import Label from "../../../components/ui/Label/Label.jsx";
import InfoHint from "../../../components/ui/Tooltip/InfoHint.jsx";
import ProjectLocationSuggestions from "../../../components/ui/ProjectRequestFlow/ProjectLocationSuggestions.jsx";
import useAddressSuggestions from "../../../hooks/useAddressSuggestions.js";
import useReverseCoordinateAddress from "../../../hooks/useReverseCoordinateAddress.js";
import QuoteEntityTagField from "../../admin-services-quotes/quote-editor/components/QuoteEntityTagField.jsx";
import { useQuoteClientField } from "../../admin-services-quotes/quote-editor/hooks/useQuoteClientField.js";
import { PROJECT_AREA_UNITS, PROJECT_TYPE_ITEMS, configurationFieldProps, convertProjectAreaDisplay } from "../../project-configuration/utils/projectConfigurationForm.js";
import { ConfigurationSelect } from "../../project-configuration/components/ConfigurationFields.jsx";

const ROOM_EXAMPLE = "Ej.\n • Habitación principal:\n • Habitaciones secundarias:\n • Cocina:\n • Sala:\n • Comedor:";
const ZONING_EXAMPLE = "Ej.\n • Habitación principal: 18 m²\n • Habitaciones secundarias: 15 m² c/u\n • Cocina: 10 m²\n • Sala:\n • Comedor:";
const TECHNICAL_FIELDS = [
  ["zoning", "Zonificación"],
  ["procedures", "Procedimientos"],
  ["conditions", "Condiciones"],
  ["equipment", "Equipo utilizado"],
];

const TECHNICAL_FIELD_HELP = Object.freeze({
  procedures: "Describe los trabajos y métodos previstos para ejecutar el proyecto, por ejemplo: levantamiento, demolición, instalaciones y acabados.",
  conditions: "Indica las condiciones que pueden influir en la ejecución: acceso al inmueble, horarios permitidos, restricciones del espacio y requisitos de seguridad.",
  equipment: "Enumera las herramientas, equipos y maquinaria que se utilizarán durante el proyecto, por ejemplo: taladros, andamios o equipos de medición.",
});

/** Etiqueta y ayuda interactiva; utiliza los mismos componentes que Servicios y Cotizaciones. */
function ProjectTechnicalField({ disabled, error, fieldKey, label, onChange, value }) {
  const [hintOpen, setHintOpen] = useState(false);
  const fieldId = `project-technical-${fieldKey}`;
  return (
    <div className="flex min-w-0 flex-col gap-[8px]">
      <div className="flex min-w-0 items-center gap-[2px]">
        <Label htmlFor={fieldId} label={label} information={false}
          required={fieldKey === "zoning"} state={disabled ? "Disabled" : "Default"} />
        {TECHNICAL_FIELD_HELP[fieldKey] ? (
          <InfoHint label={`Información sobre ${label.toLowerCase()}`}
            text={TECHNICAL_FIELD_HELP[fieldKey]} open={hintOpen}
            onOpenChange={setHintOpen} />
        ) : null}
      </div>
      <TextArea id={fieldId} label={label} showLabel={false} disabled={disabled}
        className="max-w-none" required={false} showHint={Boolean(error)}
        state={error ? "Error" : "Default"} hintText={error}
        placeholder={fieldKey === "zoning" ? ZONING_EXAMPLE : ROOM_EXAMPLE}
        maxLength={4000} minHeight={100} value={value} onChange={onChange} resize
        textareaClassName={String(value ?? "").trim() ? "overflow-y-auto" : "overflow-y-hidden"} />
    </div>
  );
}

const toClientTag = (client) => ({ id: client.id, label: client.name });

/** Configura el Input compartido con la altura y los requisitos visuales de Información general. */
function generalFieldProps(label, error, requiredForCompletion = true) {
  return { ...configurationFieldProps(label, error), size: "M", showRequiredIndicator: requiredForCompletion, inputClassName: "configuration-input-value" };
}

/** Input compartido de Servicios: prefijo métrico de superficie y valor visible en esa unidad. */
function ProjectAreaField({ disabled, error, form, label, name, onChange, placeholder }) {
  const unitKey = `${name}Unit`;
  const unitCode = form[unitKey] || "square_meter";
  return (
    <Input
      {...generalFieldProps(label, error)}
      type="Prefix select"
      inputMode="decimal"
      disabled={disabled}
      prefixOptions={PROJECT_AREA_UNITS}
      prefixValue={unitCode}
      prefixAriaLabel={`Unidad de superficie para ${label.toLowerCase()}`}
      onPrefixChange={(option) => {
        onChange({ [unitKey]: option.id, [name]: convertProjectAreaDisplay(form[name], unitCode, option.id) });
      }}
      placeholder={placeholder}
      value={form[name]}
      onChange={(event) => onChange({ [name]: event.target.value })}
    />
  );
}

/** Selecciona una dirección existente o permite conservar una dirección manual con coordenadas opcionales. */
function ProjectLocationFields({ disabled, errors, form, onChange }) {
  const [editing, setEditing] = useState(false);
  const [reverseLookupActive, setReverseLookupActive] = useState(false);
  const search = useAddressSuggestions({ enabled: editing && !disabled, query: form.location, selected: Boolean(form.formattedAddress) });
  useReverseCoordinateAddress({
    coordinates: form.coordinates,
    enabled: !disabled && reverseLookupActive,
    onResolved: (suggestion) => {
      setReverseLookupActive(false);
      onChange({
        formattedAddress: suggestion.formattedAddress,
        location: suggestion.formattedAddress.slice(0, 255),
        providerPlaceId: suggestion.placeId ?? null,
      });
    },
  });
  return (
    <>
      <div className="relative" onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setEditing(false);
      }}>
        <Input {...generalFieldProps("Ubicación del proyecto", errors.location)} disabled={disabled}
          maxLength={255} value={form.location} placeholder="Ej. Calle 78 Dr. Portillo, Maracaibo"
          onChange={(event) => {
            setReverseLookupActive(false);
            onChange({ coordinates: "", formattedAddress: null, location: event.target.value, providerPlaceId: null });
          }}
          onFocus={() => setEditing(true)}
          onKeyDown={(event) => { if (event.key === "Escape") setEditing(false); }} />
        {search.error ? <p role="status" className="text-body-4">Puedes escribir la dirección manualmente. {search.error}</p> : null}
        <ProjectLocationSuggestions suggestions={disabled ? [] : search.suggestions} onSelect={(suggestion) => {
          setEditing(false);
          setReverseLookupActive(false);
          onChange({
            coordinates: suggestion.latitude == null || suggestion.longitude == null ? "" : `${suggestion.latitude}, ${suggestion.longitude}`,
            formattedAddress: suggestion.formattedAddress,
            location: suggestion.formattedAddress.slice(0, 255),
            providerPlaceId: suggestion.placeId ?? null,
          });
        }} />
      </div>
      <Input {...generalFieldProps("Coordenadas del proyecto", errors.coordinates || errors.latitude || errors.longitude, false)} disabled={disabled}
        value={form.coordinates} maxLength={80} placeholder="Latitud, longitud (decimal)"
        onChange={(event) => {
          setReverseLookupActive(true);
          onChange({ coordinates: event.target.value, formattedAddress: null, providerPlaceId: null });
        }} />
    </>
  );
}

/** Conserva identidades de cliente y responsables de la API y los textos editables del borrador. */
export default function ArchitectProjectInformationForm({ disabled, errors, form, projectId, onChange }) {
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
      <p className="sr-only">Los campos marcados son necesarios para finalizar. Para crear el borrador, basta con el nombre y el cliente.</p>
      <div className="project-configuration-grid">
        <Input {...generalFieldProps("Nombre del proyecto", errors.name)} disabled={disabled} required maxLength={150}
          value={form.name} placeholder="Ej. Apto. Noventa y Uno" onChange={updateText("name")} />
        <QuoteEntityTagField id="configuration-client" label="Cliente del proyecto" placeholder="Busca un cliente"
          selected={clientField.selectedClient} toTag={toClientTag} remote={clientField.remote}
          query={clientField.query} onQueryChange={clientField.changeQuery} onChange={changeClient}
          emptyMessage="No hay clientes disponibles que coincidan." error={errors.clientId}
          className="project-configuration-tag-field" size="M" showLeadingIcon={false} withAvatar={false} showDisabledTags wrapTags
          tagGroupPlacement="overlay" explicitSelection disabled={disabled || Boolean(projectId)} />
        <AssigneeMultiSelect aria-label="Responsables del proyecto" label="Responsables del proyecto"
          className="project-configuration-tag-field" size="M" disabled={disabled} showLeadingIcon={false} showRequiredIndicator wrapTags value={form.assignees}
          options={assignees.options} loading={assignees.loading} error={errors.assigneeIds || assignees.error}
          showAssignmentFeedback={false} showTagAvatars={false} onChange={(next) => onChange({ assignees: next })} />
      </div>
      <div className="project-configuration-grid">
        <ConfigurationSelect label="Tipo de proyecto" value={form.projectType ?? ""} options={PROJECT_TYPE_ITEMS}
          prompt="Selecciona tipo de proyecto" disabled={disabled} error={errors.projectType} requiredForCompletion
          onChange={(projectType) => onChange({ projectType: projectType || null })} />
      </div>
      <div className="project-configuration-grid">
        <ProjectAreaField disabled={disabled} error={errors.generalArea} form={form}
          label="Área general" name="generalArea" onChange={onChange} placeholder="Ej. 200" />
        <ProjectAreaField disabled={disabled} error={errors.constructionArea} form={form}
          label="Área de construcción" name="constructionArea" onChange={onChange} placeholder="Ej. 80" />
      </div>
      <div className="project-configuration-grid">
        <ProjectLocationFields disabled={disabled} form={form} errors={errors} onChange={onChange} />
      </div>
      <div className="project-configuration-grid project-configuration-grid--technical border-t border-[var(--color-neutral-200)] pt-[16px]">
        {TECHNICAL_FIELDS.map(([key, label]) => (
          <ProjectTechnicalField key={key} fieldKey={key} label={label}
            disabled={disabled} error={errors[key]} value={form[key]}
            onChange={updateText(key)} />
        ))}
      </div>
    </div>
  );
}
