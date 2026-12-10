import { useState } from "react";
import { Add, Edit2, Profile } from "iconsax-react";

import Button from "../../../../components/ui/Button/Button.jsx";
import DropdownMenu from "../../../../components/ui/DropdownMenu/DropdownMenu.jsx";
import HintText from "../../../../components/ui/HintText/HintText.jsx";
import Input from "../../../../components/ui/Input/Input.jsx";
import Label from "../../../../components/ui/Label/Label.jsx";
import ProjectLocationSuggestions from "../../../../components/ui/ProjectRequestFlow/ProjectLocationSuggestions.jsx";
import useAddressSuggestions from "../../../../hooks/useAddressSuggestions.js";
import useReverseCoordinateAddress from "../../../../hooks/useReverseCoordinateAddress.js";
import {
  PROJECT_KIND, PROJECT_SOURCE, QUOTE_PROJECT_TYPE_OPTIONS, describeExistingProjectMatch, isNewClient,
} from "../utils/quoteDraft.js";
import QuoteEntityTagField from "./QuoteEntityTagField.jsx";

// Mismo ancho base que QuoteEntityTagField (Figma 5771:451934: 320 px en escritorio, 100 % en móvil).
const FIELD_COLUMN_CLASS = "flex w-[320px] max-w-full flex-col gap-[8px] max-[767px]:w-full";
// Permanecen deshabilitados hasta cerrar el diseño del PDF de cotización (el backend y las sugerencias ya están conectados).
const PENDING_PROJECT_FIELDS_ENABLED = false;

// Unidades de superficie para proyectos arquitectónicos (Figma 5770:363580: Input «Prefix select»).
const CONSTRUCTION_AREA_UNIT_OPTIONS = Object.freeze([
  { id: "m²", label: "m²", description: "Metro cuadrado" },
  { id: "ft²", label: "ft²", description: "Pie cuadrado" },
  { id: "ha", label: "ha", description: "Hectárea" },
  { id: "yd²", label: "yd²", description: "Yarda cuadrada" },
  { id: "km²", label: "km²", description: "Kilómetro cuadrado" },
]);

/**
 * Tag de un cliente: su nombre y la foto de su usuario de contacto, si existe.
 *
 * @param {{id: number, name: string, profilePhotoUrl?: string}} client - Cliente.
 * @returns {{id: number, label: string, avatarSrc: string}} Tag.
 */
function toClientTag(client) {
  return { avatarSrc: client.profilePhotoUrl || "", id: client.id, label: client.name };
}

/**
 * Tag de un proyecto: solo su nombre (Figma lo muestra sin avatar).
 *
 * @param {{id: number, kind?: "project"|"request", name: string, status?: string}} project - Proyecto o solicitud.
 * @returns {{id: string, label: string}} Tag con identidad compuesta para evitar colisiones.
 */
function toProjectTag(project) {
  const source = project.source ?? project.kind ?? PROJECT_SOURCE.PROJECT;
  const status = source === PROJECT_SOURCE.REQUEST
    ? "Solicitud"
    : project.status === "in_process" ? "En proceso" : "";
  return { id: `${source}:${project.id}`, label: status ? `${project.name} · ${status}` : project.name };
}

/**
 * Aviso del campo de proyecto mientras se escribe un nombre nuevo (solo en el alta): pide elegir
 * la coincidencia exacta con un proyecto existente o confirma que se creará como Draft al guardar.
 *
 * @param {{newProjectName: string, exactMatch: Object|null}} projectField - Estado del campo.
 * @returns {{error: string, status: string}} Error o aviso informativo (vacíos si no aplica).
 */
function describeNewProjectName({ exactMatch, newProjectName }) {
  if (!newProjectName.trim()) return { error: "", status: "" };
  if (exactMatch) return { error: describeExistingProjectMatch(exactMatch), status: "" };
  return { error: "", status: "Se creará como proyecto Draft al guardar la cotización." };
}

/**
 * Aviso del campo de cliente mientras se escribe un cliente nuevo (solo en el alta): informa de
 * las personas registradas con un nombre igual o parecido o confirma que se creará al guardar.
 *
 * @param {ReturnType<typeof import("../hooks/useQuoteClientField.js").useQuoteClientField>} clientField - Estado del campo.
 * @returns {string} Aviso informativo (vacío si no aplica).
 */
function describeNewClientName({ matches, newClientName }) {
  if (!newClientName.trim()) return "";
  if (matches.loading) return "Buscando personas con un nombre igual o parecido…";
  const count = matches.options.length;
  if (count === 1) return "Hay 1 persona registrada con un nombre igual o parecido. Selecciónala en las sugerencias o confirma al guardar que es otra persona.";
  if (count > 1) return `Hay ${count} personas registradas con un nombre igual o parecido. Selecciona una en las sugerencias o confirma al guardar que es otra persona.`;
  return "Se creará como cliente nuevo, con una cuenta pendiente de activación, al guardar la cotización.";
}

/**
 * «Datos generales» del formulario (Figma 5771:449998): cliente registrado y proyecto de ese
 * cliente, ambos con búsqueda en la API. Los proyectos solo se consultan tras elegir el cliente y
 * cambiar de cliente retira el proyecto elegido o escrito (lo hace el borrador) y la búsqueda. En el
 * alta, un nombre que no corresponde a ningún proyecto se guarda como proyecto nuevo (Draft) y un
 * nombre de cliente sin seleccionar, como cliente nuevo con su cuenta pendiente.
 *
 * @param {Object} props - Selección, errores y callbacks.
 * @param {Object|null} props.client - Cliente del borrador (existente o nuevo).
 * @param {ReturnType<typeof import("../hooks/useQuoteClientField.js").useQuoteClientField>} props.clientField - Campo de cliente.
 * @param {(client: Object|null) => void} props.onClientChange - Elige o retira un cliente existente.
 * @param {ReturnType<typeof import("../hooks/useQuoteProjectField.js").useQuoteProjectField>} props.projectField - Campo de proyecto.
 * @param {(project: Object|null) => void} props.onProjectChange - Elige o retira el proyecto.
 * @param {Record<string, string>} props.errors - Errores de validación (`clientId`, `newClient.name`, `projectId`...).
 * @param {boolean} props.disabled - Bloquea los campos durante el guardado.
 * @returns {import("react").ReactElement} Sección.
 */
function QuoteGeneralDataSection({
  areaUnit = "m²", client, clientField, constructionArea = "", coordinates = "", disabled, errors,
  formattedAddress = null, location = "", onClientChange, onOpenNewUser, onProjectChange,
  onProjectDetailsChange, onProjectTypeChange, projectField, projectType = "",
}) {
  const newProject = describeNewProjectName(projectField);
  const newClient = isNewClient(client);
  const pendingFieldsDisabled = disabled || !PENDING_PROJECT_FIELDS_ENABLED;
  const [locationEditing, setLocationEditing] = useState(false);
  const [reverseLookupActive, setReverseLookupActive] = useState(false);
  const locationSearch = useAddressSuggestions({
    enabled: locationEditing && !pendingFieldsDisabled,
    query: location,
    selected: Boolean(formattedAddress),
  });
  useReverseCoordinateAddress({
    coordinates,
    enabled: !pendingFieldsDisabled && reverseLookupActive,
    onResolved: (suggestion) => {
      setReverseLookupActive(false);
      onProjectDetailsChange?.({
        formattedAddress: suggestion.formattedAddress,
        location: suggestion.formattedAddress.slice(0, 255),
        providerPlaceId: suggestion.placeId ?? null,
      });
    },
  });

  return (
    <section className="flex flex-col gap-[16px]" aria-labelledby="quote-general-data-title">
      <h2 id="quote-general-data-title" className="text-heading-5 text-[var(--color-text-300)]">Datos generales</h2>
      {/* Figma 5771:451934: 3 filas en max-w-[992px]. Los 4 campos nuevos permanecen deshabilitados hasta cerrar el diseño del PDF y su contrato en backend. */}
      <div className="flex w-full max-w-[992px] flex-col gap-[16px]">
        {/* items-start + mt-[25px] (17 px de Label + 8 px de gap) mantiene «+ Nuevo usuario» alineado al input aunque se desplieguen sugerencias o avisos debajo. */}
        <div className="flex w-full flex-wrap items-start gap-[16px]">
          <QuoteEntityTagField
            id="quote-client"
            label="Nombre del cliente"
            icon={<Profile size="20" color="currentColor" />}
            placeholder="Ej. “Leonel Pérez”"
            emptyMessage="No hay clientes activos que coincidan."
            selected={clientField.selectedClient}
            toTag={toClientTag}
            withAvatar
            remote={clientField.remote}
            query={clientField.query}
            onQueryChange={clientField.changeQuery}
            onChange={(nextClient) => {
              projectField.resetSearch();
              onClientChange(nextClient);
            }}
            error={errors.clientId || errors["newClient.name"]}
            statusHint={describeNewClientName(clientField)}
            disabled={disabled}
          />
          <Button
            theme="Primary"
            type="Solid"
            size="S"
            fitContent
            showLeftIcon
            iconLeft={<Add size="20" color="currentColor" />}
            showRightIcon={false}
            disabled={disabled || !onOpenNewUser}
            className="sm:mt-[25px]"
            onClick={onOpenNewUser}
          >
            Nuevo usuario
          </Button>
        </div>
        <div className="flex w-full flex-wrap items-start gap-[16px]">
          <QuoteEntityTagField
            id="quote-project"
            label="Nombre del proyecto"
            icon={<Edit2 size="20" color="currentColor" />}
            placeholder={client ? "Ej. “Apto. 910”" : "Selecciona primero el cliente"}
            emptyMessage={newClient ? "Escribe el nombre del proyecto nuevo." : "Este cliente no tiene proyectos que coincidan."}
            selected={projectField.selectedProject}
            toTag={toProjectTag}
            withAvatar={false}
            remote={projectField.remote}
            query={projectField.query}
            onQueryChange={projectField.changeQuery}
            onChange={(project) => onProjectChange(project ? {
              id: project.id,
              kind: PROJECT_KIND.EXISTING,
              name: project.name,
              source: project.kind ?? PROJECT_SOURCE.PROJECT,
              status: project.status ?? null,
            } : null)}
            error={errors.projectId || errors.projectRequestId || errors.newProjectName || newProject.error}
            statusHint={newProject.status}
            explicitSelection
            disabled={disabled || !client}
          />
          <div id="quote-project-type" className={FIELD_COLUMN_CLASS}>
            <Label label="Tipo de proyecto" required information={false} state={disabled ? "Disabled" : "Default"} />
            <DropdownMenu
              type="Text"
              label="Selecciona el tipo de proyecto"
              supportingText=""
              items={QUOTE_PROJECT_TYPE_OPTIONS}
              selectedItemId={projectType || undefined}
              interactive
              disabled={disabled}
              rowHeightClassName="h-[35px]"
              contentPaddingClassName="px-[4px] py-[8px]"
              className={`w-full ${errors.projectType ? "border-[var(--color-danger-100)]" : ""}`}
              aria-label="Tipo de proyecto"
              aria-invalid={errors.projectType ? true : undefined}
              aria-describedby={errors.projectType ? "quote-project-type-error" : undefined}
              onItemSelect={(item) => {
                if (item.id !== projectType) onProjectTypeChange?.(item.id);
              }}
            />
            {errors.projectType ? (
              <HintText id="quote-project-type-error" state="Error" hintText={errors.projectType} role="alert" className="w-full" />
            ) : null}
          </div>
        </div>
        <div className="flex w-full flex-wrap items-start gap-[16px]">
          <div className={FIELD_COLUMN_CLASS} data-quote-pending-field="constructionArea">
            <Input
              id="quote-construction-area"
              type="Prefix select"
              size="S"
              label="Área de construcción"
              required={false}
              showLabelInfo={false}
              showLeftIcon={false}
              showRightIcon={false}
              prefixOptions={CONSTRUCTION_AREA_UNIT_OPTIONS}
              prefixValue={areaUnit || "m²"}
              prefixAriaLabel="Unidad de área de construcción"
              onPrefixChange={(option) => onProjectDetailsChange?.({ areaUnit: option.id })}
              placeholder="Ej. 80"
              inputMode="decimal"
              value={constructionArea}
              onChange={(event) => onProjectDetailsChange?.({ constructionArea: event.target.value })}
              state={errors.constructionArea || errors.areaUnit ? "Error" : "Default"}
              hintText={errors.constructionArea || errors.areaUnit || ""}
              showHint={Boolean(errors.constructionArea || errors.areaUnit)}
              disabled={pendingFieldsDisabled}
              className="max-w-none"
            />
          </div>
          <div
            className={`${FIELD_COLUMN_CLASS} relative`}
            data-quote-pending-field="projectLocation"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setLocationEditing(false);
            }}
          >
            <Input
              id="quote-project-location"
              type="Default input"
              size="S"
              label="Ubicación del proyecto"
              required={false}
              showLabelInfo={false}
              showLeftIcon={false}
              showRightIcon={false}
              maxLength={255}
              placeholder="Ej. Calle 78A Dr. Portillo, Maracaibo"
              value={location}
              onFocus={() => setLocationEditing(true)}
              onKeyDown={(event) => { if (event.key === "Escape") setLocationEditing(false); }}
              onChange={(event) => {
                setReverseLookupActive(false);
                onProjectDetailsChange?.({
                  coordinates: "",
                  formattedAddress: null,
                  location: event.target.value,
                  providerPlaceId: null,
                });
              }}
              state={errors.location ? "Error" : "Default"}
              hintText={errors.location || ""}
              showHint={Boolean(errors.location)}
              disabled={pendingFieldsDisabled}
              className="max-w-none"
            />
            {!pendingFieldsDisabled && locationSearch.error ? (
              <p role="status" className="text-body-4 text-[var(--color-text-400)]">
                Puedes escribir la dirección manualmente. {locationSearch.error}
              </p>
            ) : null}
            <ProjectLocationSuggestions
              suggestions={pendingFieldsDisabled || !locationEditing ? [] : locationSearch.suggestions}
              onSelect={(suggestion) => {
                setLocationEditing(false);
                setReverseLookupActive(false);
                onProjectDetailsChange?.({
                  coordinates: suggestion.latitude == null || suggestion.longitude == null
                    ? ""
                    : `${suggestion.latitude}, ${suggestion.longitude}`,
                  formattedAddress: suggestion.formattedAddress,
                  location: suggestion.formattedAddress.slice(0, 255),
                  providerPlaceId: suggestion.placeId ?? null,
                });
              }}
            />
          </div>
          <div className={FIELD_COLUMN_CLASS} data-quote-pending-field="projectCoordinates">
            <Input
              id="quote-project-coordinates"
              type="Default input"
              size="S"
              label="Coordenadas del proyecto"
              required={false}
              showLabelInfo={false}
              showLeftIcon={false}
              showRightIcon={false}
              maxLength={80}
              placeholder="Ej. 10.665528, -71.595861"
              value={coordinates}
              onChange={(event) => {
                setReverseLookupActive(true);
                onProjectDetailsChange?.({
                  coordinates: event.target.value,
                  formattedAddress: null,
                  providerPlaceId: null,
                });
              }}
              state={errors.coordinates || errors.latitude || errors.longitude ? "Error" : "Default"}
              hintText={errors.coordinates || errors.latitude || errors.longitude || ""}
              showHint={Boolean(errors.coordinates || errors.latitude || errors.longitude)}
              disabled={pendingFieldsDisabled}
              className="max-w-none"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

export default QuoteGeneralDataSection;
