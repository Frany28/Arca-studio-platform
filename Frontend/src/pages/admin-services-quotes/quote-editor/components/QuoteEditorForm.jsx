import { blurInputOnEnter } from "../../../../utils/blurInputOnEnter.js";
import { useMemo, useRef, useState } from "react";

import { api } from "../../../../api/http.js";
import { normalizeClientName } from "../../../../../../Backend/src/domain/clientName.js";
import Alert from "../../../../components/ui/Alert/Alert.jsx";
import AlertToast from "../../../../components/ui/AlertToast/AlertToast.jsx";
import Button from "../../../../components/ui/Button/Button.jsx";
import TextArea from "../../../../components/ui/TextArea/TextArea.jsx";
import { useInvalidFieldFocus } from "../../../../hooks/useInvalidFieldFocus.js";
import { useUnsavedChangesGuard } from "../../../../hooks/useUnsavedChangesGuard.js";
import { useQuoteClientField } from "../hooks/useQuoteClientField.js";
import { useQuoteDraft } from "../hooks/useQuoteDraft.js";
import { useQuoteProjectField } from "../hooks/useQuoteProjectField.js";
import { useQuoteSubmit } from "../hooks/useQuoteSubmit.js";
import { resolveQuoteReferenceVat } from "../../../../../../Backend/src/domain/quoteReferenceVat.js";
import { calculateQuotePreview } from "../utils/quoteAmounts.js";
import {
  PROJECT_KIND,
  QUOTE_NOTES_MAX_LENGTH,
  acknowledgeClientMatches,
  isNewClient,
  isQuoteDraftDirty,
  pendingClientMatches,
  validateQuoteDraft,
} from "../utils/quoteDraft.js";
import { QuoteClientMatchesDialog, QuoteCreatedDialog, QuoteDiscardDialog } from "./QuoteEditorDialogs.jsx";
import CreateAdminUserModal from "../../../admin-users/CreateAdminUserModal.jsx";
import QuoteGeneralDataSection from "./QuoteGeneralDataSection.jsx";
import QuoteItemsTable from "./QuoteItemsTable.jsx";
import QuoteServiceEditDialog from "./QuoteServiceEditDialog.jsx";
import QuoteServicePicker from "./QuoteServicePicker.jsx";

// Rol fijo al crear un cliente desde «Nueva cotización» (el selector solo ofrece Cliente).
const QUOTE_CLIENT_ROLES = Object.freeze([{ code: "client", name: "Cliente" }]);

/**
 * Divisoria de 1 px entre secciones del formulario (Figma «Line 3–6»).
 *
 * @returns {import("react").ReactElement} Separador.
 */
function SectionDivider() {
  return <hr className="m-0 border-0 border-t border-[var(--color-neutral-200)]" />;
}

/**
 * Cuerpo del formulario de cotización (Figma 5771:451934): datos generales, selector de servicios,
 * servicios incluidos con su total, observaciones y acciones. El borrador vive en memoria hasta que
 * el servidor confirma el guardado; un error conserva lo escrito y muestra cada mensaje junto a su
 * campo. Las validaciones del cliente reproducen las del backend, que sigue siendo la autoridad.
 * Con cambios sin guardar, toda salida (Cancelar, sidebar, breadcrumb, Atrás, recarga o cierre)
 * pasa por useUnsavedChangesGuard: dentro de la aplicación se confirma con QuoteDiscardDialog.
 * En el alta, un cliente nuevo con coincidencias de nombre sin confirmar abre
 * QuoteClientMatchesDialog antes de enviar: se elige una persona existente o se confirma otra.
 *
 * @param {Object} props - Modo, datos iniciales, catálogo y callbacks.
 * @param {"create"|"edit"} props.mode - Alta o edición.
 * @param {Object} props.initialDraft - Borrador inicial.
 * @param {Object|null} props.quote - Cotización editada (versión y código) o null.
 * @param {{services: Array<Object>, loading: boolean, error: string, reload: () => void}} props.catalog - Tabulador.
 * @param {(response: Object) => void} props.onSaved - Guardado confirmado por la API.
 * @param {() => void} props.onExit - Vuelve al listado; con cambios, la navegación se confirma antes.
 * @param {() => void} props.onReloadQuote - Relee la cotización tras un conflicto de versión.
 * @returns {import("react").ReactElement} Formulario.
 */
function QuoteEditorForm({ catalog, initialDraft, mode, onExit, onReloadQuote, onSaved, quote }) {
  const { actions, draft } = useQuoteDraft(initialDraft);
  const submission = useQuoteSubmit({ expectedVersion: quote?.currentVersion ?? null, mode, quoteId: quote?.id ?? null });
  const [attempted, setAttempted] = useState(false);
  // Respuesta del alta confirmada mientras se muestra «Has creado la cotización»; null si no.
  const [createdResponse, setCreatedResponse] = useState(null);
  // Coincidencias del cliente nuevo pendientes de decisión antes de guardar (vacío: sin diálogo).
  const [clientMatches, setClientMatches] = useState([]);
  const [checkingMatches, setCheckingMatches] = useState(false);
  const [newUserOpen, setNewUserOpen] = useState(false);
  const [editingLineKey, setEditingLineKey] = useState(null);
  const [userFeedback, setUserFeedback] = useState(null);
  const editingLine = draft.lines.find((line) => line.key === editingLineKey) ?? null;
  // Misma regla que el backend: 16 % fijo al crear; al editar, el IVA de la versión guardada.
  const referenceVat = resolveQuoteReferenceVat({ stored: quote?.referenceVat });
  // La tasa es texto: depender de ella (no del objeto) evita recalcular en cada render.
  const vatRate = referenceVat.enabled ? referenceVat.rate : null;
  const preview = useMemo(
    () => calculateQuotePreview(draft.lines, vatRate === null ? null : { enabled: true, rate: vatRate }),
    [draft.lines, vatRate],
  );
  const activeServices = useMemo(() => catalog.services.filter((service) => service.isActive), [catalog.services]);
  const includedIds = useMemo(() => new Set(draft.lines.map((line) => line.serviceId)), [draft.lines]);
  /**
   * Cambia el proyecto del borrador (existente o nombre nuevo) y retira el error anterior del campo.
   *
   * @param {Object|null} project - Proyecto existente, nombre nuevo o null.
   * @returns {void}
   */
  function changeProject(project) {
    submission.clearFieldError("projectId");
    submission.clearFieldError("projectRequestId");
    submission.clearFieldError("newProjectName");
    actions.setProject(project);
  }
  /**
   * Cambia el cliente del borrador (existente o nombre nuevo) y retira los errores anteriores del campo.
   *
   * @param {Object|null} client - Cliente existente, nombre nuevo o null.
   * @returns {void}
   */
  function changeClient(client) {
    submission.clearFieldError("clientId");
    submission.clearFieldError("newClient.name");
    actions.setClient(client);
  }
  // Solo el alta crea clientes nuevos (con cuenta pendiente); la edición elige clientes existentes.
  const clientField = useQuoteClientField({ allowNewClient: mode === "create", client: draft.client, onClientChange: changeClient });
  // Solo el alta crea proyectos nuevos (Draft); la edición elige proyectos existentes, incluidos Drafts.
  const projectField = useQuoteProjectField({ allowNewProject: mode === "create", client: draft.client, onProjectChange: changeProject, project: draft.project });
  const localErrors = validateQuoteDraft(draft, preview, { existingProjectMatch: projectField.exactMatch });
  // Los errores locales se muestran tras el primer intento de guardar; los del servidor, siempre.
  const errors = { ...(attempted ? localErrors : {}), ...submission.result.fieldErrors };
  const submitting = submission.submitting || checkingMatches;
  const dialogMatches = clientMatches.length ? clientMatches : submission.result.clientMatches;
  const guard = useUnsavedChangesGuard({ when: isQuoteDraftDirty(initialDraft, draft) });
  const formRef = useRef(null);
  const focusInvalidField = useInvalidFieldFocus({ getContainer: () => formRef.current });

  /**
   * Comprueba, justo antes de guardar un cliente nuevo, si hay personas con un nombre igual o
   * parecido que el administrador no confirmó. Un fallo de la consulta no bloquea: el backend vuelve
   * a comprobarlo y responde 409 CLIENT_NAME_MATCHES.
   *
   * @param {Object} client - Cliente nuevo del borrador.
   * @returns {Promise<Array<Object>>} Coincidencias que requieren decisión (vacío si ninguna).
   */
  async function findUnconfirmedMatches(client) {
    setCheckingMatches(true);
    try {
      const { matches } = await api.quotes.listClientMatches({ name: normalizeClientName(client.name) });
      return pendingClientMatches(matches, client.acknowledged).length ? matches : [];
    } catch {
      return [];
    } finally {
      setCheckingMatches(false);
    }
  }

  /**
   * Envía el borrador y resuelve el resultado: errores junto a sus campos, coincidencias que pide el
   * servidor (abren el diálogo) o el guardado confirmado.
   *
   * @param {Object} nextDraft - Borrador que se guarda.
   * @returns {Promise<void>}
   */
  async function save(nextDraft) {
    const response = await submission.submit(nextDraft);
    if (!response) {
      // Los errores del servidor por campo se señalan igual que los locales; uno general (Alert)
      // no marca campos y la navegación no hace nada.
      focusInvalidField();
      return;
    }
    // Guardado confirmado: el borrador ya no tiene cambios que perder al volver al listado.
    guard.allowNavigation();
    if (mode === "create") setCreatedResponse(response);
    else onSaved(response);
  }

  /**
   * Valida y guarda el borrador. Con errores locales no se envía nada y se señalan los campos; un
   * cliente nuevo con coincidencias sin confirmar abre antes el diálogo de coincidencias.
   *
   * @param {import("react").FormEvent<HTMLFormElement>} event - Envío del formulario.
   * @returns {Promise<void>}
   */
  async function handleSubmit(event) {
    event.preventDefault();
    setAttempted(true);
    if (submitting) return;
    if (Object.keys(localErrors).length) {
      focusInvalidField();
      return;
    }
    if (isNewClient(draft.client)) {
      const matches = await findUnconfirmedMatches(draft.client);
      if (matches.length) {
        setClientMatches(matches);
        return;
      }
    }
    await save(draft);
  }

  /**
   * Cierra el diálogo de coincidencias sin guardar.
   *
   * @returns {void}
   */
  function closeClientMatches() {
    setClientMatches([]);
    submission.clearClientMatches();
  }

  /**
   * Confirma que todas las coincidencias mostradas son otras personas y guarda el cliente nuevo.
   *
   * @returns {Promise<void>}
   */
  async function confirmNewClient() {
    const client = { ...draft.client, acknowledged: acknowledgeClientMatches(dialogMatches) };
    closeClientMatches();
    actions.setClient(client);
    await save({ ...draft, client });
  }

  /**
   * Usa un cliente existente en lugar de crear otro y conserva el nombre de proyecto nuevo escrito.
   *
   * @param {{id: number, name: string}} match - Cliente existente elegido en el diálogo.
   * @returns {void}
   */
  function selectExistingClient(match) {
    const project = draft.project?.kind === PROJECT_KIND.NEW ? draft.project : null;
    closeClientMatches();
    changeClient({ id: match.id, name: match.name, profilePhotoUrl: "" });
    if (project) actions.setProject(project);
  }

  /**
   * Crea el cliente desde el modal «Nuevo usuario» (sin exigir correo ni enviar código de
   * activación) y lo selecciona automáticamente en el campo «Nombre del cliente».
   *
   * @param {Object} payload - Datos del formulario de CreateAdminUserModal.
   * @returns {Promise<void>}
   */
  async function handleCreateQuoteClient(payload) {
    try {
      const response = await api.admin.createUser(payload);
      const created = response?.user;
      if (created?.clientId != null) {
        projectField.resetSearch();
        changeClient({ id: created.clientId, name: created.name, profilePhotoUrl: "" });
      }
      setNewUserOpen(false);
      setUserFeedback({
        ariaLabel: "Usuario creado correctamente",
        description: created?.name
          ? `Se agregó «${created.name}» y quedó seleccionado como cliente del proyecto.`
          : "El usuario se registró y quedó seleccionado como cliente del proyecto.",
        id: Date.now(),
        theme: "Success",
        title: "Usuario creado correctamente",
      });
    } catch (error) {
      setUserFeedback({
        ariaLabel: "No se pudo crear el usuario",
        description: error?.message || "No se pudo agregar el usuario. Verifica los datos e inténtalo de nuevo.",
        id: Date.now(),
        theme: "Danger",
        title: "No se pudo crear el usuario",
      });
      throw error;
    }
  }

  return (
    <>
    <form ref={formRef} className="flex flex-col gap-[48px]" noValidate onKeyDown={blurInputOnEnter} onSubmit={handleSubmit} aria-busy={submitting || undefined}>
      <SectionDivider />
      <QuoteGeneralDataSection
        client={draft.client}
        clientField={clientField}
        projectField={projectField}
        projectType={draft.projectType}
        constructionArea={draft.constructionArea}
        areaUnit={draft.areaUnit}
        location={draft.location}
        formattedAddress={draft.formattedAddress}
        coordinates={draft.coordinates}
        errors={errors}
        disabled={submitting}
        onOpenNewUser={mode === "create" ? () => setNewUserOpen(true) : undefined}
        onClientChange={(client) => changeClient(client ? { id: client.id, name: client.name, profilePhotoUrl: client.profilePhotoUrl || "" } : null)}
        onProjectChange={changeProject}
        onProjectTypeChange={(projectType) => {
          submission.clearFieldError("projectType");
          actions.setProjectType(projectType);
        }}
        onProjectDetailsChange={(patch) => {
          for (const key of ["areaUnit", "constructionArea", "coordinates", "formattedAddress", "latitude", "location", "longitude", "providerPlaceId"]) {
            if (key in patch) submission.clearFieldError(key);
          }
          if ("coordinates" in patch) {
            submission.clearFieldError("latitude");
            submission.clearFieldError("longitude");
          }
          actions.setProjectDetails(patch);
        }}
      />
      <SectionDivider />
      <QuoteServicePicker
        services={activeServices}
        loading={catalog.loading}
        error={catalog.error}
        onRetry={catalog.reload}
        includedIds={includedIds}
        disabled={submitting}
        onAdd={(services) => {
          submission.clearFieldError("items");
          actions.addServices(services);
        }}
      />
      <SectionDivider />
      <div className="flex flex-col gap-[48px]">
        <QuoteItemsTable
          lines={draft.lines}
          services={activeServices}
          preview={preview}
          referenceVat={referenceVat}
          errors={errors}
          disabled={submitting}
          onLineChange={(key, field, value) => actions.updateLine(key, field, value)}
          onEditLine={(line) => setEditingLineKey(line.key)}
          onRemove={actions.removeLine}
          onRemoveMany={actions.removeLines}
          onServiceChange={(key, service) => {
            submission.clearFieldError("items");
            actions.replaceService(key, service);
          }}
        />
        <TextArea
          id="quote-notes"
          label="Observaciones (opcional)"
          placeholder="Observaciones generales o elementos a tomar en cuenta."
          showLabelInfo={false}
          showHint={Boolean(errors.notes)}
          hintText={errors.notes || ""}
          state={errors.notes ? "Error" : "Default"}
          value={draft.notes}
          maxLength={QUOTE_NOTES_MAX_LENGTH}
          disabled={submitting}
          // Figma 5771:452385: todo el ancho y caja de 130 px con su borde: 102 de texto, 12 + 12 de
          // relleno, 1 + 1 del borde transparente del campo (foco) y 1 + 1 del borde de la caja.
          // Con rows={4} la altura la fija minHeight.
          rows={4}
          minHeight={102}
          className="max-w-none"
          onChange={(event) => actions.setNotes(event.target.value)}
        />
      </div>

      {submission.result.formError ? (
        <div className="flex flex-col items-start gap-[12px]">
          <Alert
            className="w-full"
            theme="Danger"
            visible
            showActions={false}
            showCloseButton={false}
            title={submission.result.conflict ? "La cotización cambió mientras la editabas" : "No se pudo guardar la cotización"}
            description={submission.result.formError}
            aria-label="Error al guardar la cotización"
          />
          {/* Recargar descarta el borrador, así que es una decisión explícita y no automática. */}
          {submission.result.conflict ? (
            <Button theme="Primary" type="Outline" size="M" fitContent showLeftIcon={false} showRightIcon={false} onClick={onReloadQuote}>
              Recargar cotización
            </Button>
          ) : null}
        </div>
      ) : null}

      <SectionDivider />
      <div className="flex items-center justify-end gap-[12px]">
        <Button theme="Primary" type="Outline" size="M" fitContent showLeftIcon={false} showRightIcon={false} disabled={submitting} onClick={onExit}>
          Cancelar
        </Button>
        <Button theme="Primary" type="Solid" size="M" fitContent htmlType="submit" showLeftIcon={false} showRightIcon={false} disabled={submitting} aria-busy={submitting || undefined}>
          {submitting ? "Guardando..." : mode === "edit" ? "Actualizar" : "Guardar"}
        </Button>
      </div>

      <QuoteClientMatchesDialog
        clientName={isNewClient(draft.client) ? draft.client.name : ""}
        matches={isNewClient(draft.client) ? dialogMatches : []}
        busy={submitting}
        onCancel={closeClientMatches}
        onConfirmNew={confirmNewClient}
        onUseExisting={selectExistingClient}
      />
      <QuoteCreatedDialog open={createdResponse !== null} onAccept={() => onSaved(createdResponse)} />
      {/* Cancelar navega al listado: con cambios, el bloqueo lo detiene y aquí se confirma. */}
      <QuoteDiscardDialog open={guard.blocked} onStay={guard.reset} onDiscard={guard.proceed} />
    </form>
    {newUserOpen ? (
      <CreateAdminUserModal
        open
        roles={QUOTE_CLIENT_ROLES}
        emailOptional
        submitLabel="Crear usuario"
        onClose={() => setNewUserOpen(false)}
        onCreate={handleCreateQuoteClient}
      />
    ) : null}
    {editingLine ? (
      <QuoteServiceEditDialog
        key={editingLine.key}
        line={editingLine}
        onClose={() => setEditingLineKey(null)}
        onSave={(key, patch) => {
          actions.updateLineDetails(key, patch);
          setEditingLineKey(null);
        }}
      />
    ) : null}
    <AlertToast
      trigger={userFeedback}
      theme={userFeedback?.theme || "Success"}
      title={userFeedback?.title || ""}
      description={userFeedback?.description || ""}
      aria-label={userFeedback?.ariaLabel || userFeedback?.title || "Resultado de creación de usuario"}
      onDismiss={() => setUserFeedback(null)}
    />
    </>
  );
}

export default QuoteEditorForm;
