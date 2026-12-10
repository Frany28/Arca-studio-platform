import { useMemo, useState } from "react";

import { formatUnitLabel } from "../../../../../../Backend/src/domain/measurementUnitLabel.js";
import { useInvalidFieldFocus } from "../../../../hooks/useInvalidFieldFocus.js";
import { useMeasurementUnitBaseOptions } from "../../measurement-units/hooks/useMeasurementUnitBaseOptions.js";
import { toEditBaseUnitOptions } from "../../measurement-units/utils/measurementUnitPresentation.js";
import { useActiveDenominations } from "../../service-catalog/hooks/useActiveDenominations.js";
import { useInlineDenominationCreator } from "../../service-catalog/hooks/useInlineDenominationCreator.js";
import { useServiceDetail } from "../../service-catalog/hooks/useServiceDetail.js";
import { getServiceFormErrorFeedback } from "../../service-catalog/utils/serviceCatalogErrors.js";
import { createServiceDraft, validateServiceDraft } from "../../service-catalog/utils/serviceFormValues.js";
import { getServiceUnitCatalog, preservesServiceUnit } from "../../service-catalog/utils/serviceUnitSelection.js";
import ServiceFormModal from "../../service-catalog/components/ServiceFormModal.jsx";

const NO_ERRORS = Object.freeze({});

/**
 * Construye el borrador inicial del modal «Editar servicio» dentro de una cotización,
 * superponiendo los ajustes locales que el usuario ya haya hecho en esa línea sobre el servicio
 * original del tabulador.
 *
 * @param {Object|null} service - Detalle leído de `GET /admin/services/:id`.
 * @param {Object} line - Concepto de la cotización en curso.
 * @returns {Object} Borrador compatible con `ServiceFormModal`.
 */
function buildQuoteLineServiceDraft(service, line) {
  const base = createServiceDraft(service);
  if (!service) return base;
  return {
    ...base,
    description: line.serviceDescription ?? base.description,
    kind: line.serviceKind ?? base.kind,
    measurementUnitId: line.serviceMeasurementUnitId ?? base.measurementUnitId,
    name: line.serviceName ?? base.name,
    referenceRate: line.unitRate ?? base.referenceRate,
    scopeAndDeliverables: line.serviceScopeAndDeliverables ?? base.scopeAndDeliverables,
    unitDenomination: line.serviceUnitDenomination !== undefined
      ? line.serviceUnitDenomination
      : base.unitDenomination,
  };
}

/**
 * Modal «Editar servicio» exclusivo para una línea de la cotización actual: reutiliza
 * `ServiceFormModal` con las mismas validaciones del tabulador, pero al guardar actualiza
 * únicamente la línea en el borrador de la cotización sin modificar el servicio original en
 * `public.services`.
 *
 * @param {Object} props - Línea editada y callbacks.
 * @param {Object} props.line - Concepto de «Servicios incluidos».
 * @param {() => void} props.onClose - Cierra sin aplicar cambios.
 * @param {(key: string, patch: Object) => void} props.onSave - Aplica los cambios solo a esta línea.
 * @returns {import("react").ReactElement} Modal de edición local para la cotización.
 */
function QuoteServiceEditDialog({ line, onClose, onSave }) {
  const detail = useServiceDetail(line.serviceId);
  const service = detail.service;
  const status = service ? "ready" : detail.error ? "error" : "loading";
  const loadError = detail.error ? getServiceFormErrorFeedback(detail.error, "No se pudo cargar el servicio.") : null;
  const baseUnits = useMeasurementUnitBaseOptions({ enabled: true });
  const activeDenominations = useActiveDenominations({ enabled: status === "ready" });
  const [draftState, setDraftState] = useState(null);
  const draft = draftState ?? buildQuoteLineServiceDraft(service, line);
  const [fieldErrors, setFieldErrors] = useState(NO_ERRORS);
  const [unitNotice, setUnitNotice] = useState("");
  const [focusRequest, setFocusRequest] = useState(null);
  const focusInvalidField = useInvalidFieldFocus({ getContainer: () => document.getElementById("service-form") });

  const baseOptions = useMemo(
    () => (service ? toEditBaseUnitOptions(baseUnits.options, service.measurementUnit) : baseUnits.options),
    [baseUnits.options, service],
  );
  const unitCatalog = useMemo(
    () => getServiceUnitCatalog(baseUnits.options, activeDenominations.options),
    [activeDenominations.options, baseUnits.options],
  );
  const selectedBaseOption = baseOptions.find((option) => option.id === draft.measurementUnitId) ?? null;
  const preserveStoredUnit = preservesServiceUnit(draft, service);
  const unitHint = activeDenominations.error
    || (activeDenominations.loading ? "Cargando unidades de medida..." : "")
    || (status === "ready" && unitCatalog.prefixOptions.length === 0 ? "No hay unidades base activas disponibles." : "");
  const createUnitHint = baseUnits.error
    || (baseUnits.loading ? "Cargando unidades base..." : "")
    || (baseUnits.options.length === 0 && !baseUnits.loading ? "No hay una unidad base activa disponible." : "");

  function changeDraft(patch, field) {
    setDraftState((current) => ({ ...(current ?? draft), ...patch }));
    setFieldErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    if (field === "unit" || "measurementUnitId" in patch) setUnitNotice("");
  }

  function selectDenomination(denomination, notice = "") {
    changeDraft({
      measurementUnitId: denomination.measurementUnit.id,
      unitDenomination: { id: denomination.id, denomination: denomination.denomination },
    }, "unit");
    setUnitNotice(notice);
    setFocusRequest({ target: "unit" });
  }

  const creator = useInlineDenominationCreator({
    baseOptions: baseUnits.options,
    preferredUnitId: draft.measurementUnitId,
    onCreated: (created) => {
      activeDenominations.add(created);
      selectDenomination(created);
    },
  });

  function handleSubmit() {
    const errors = validateServiceDraft(draft, {
      availableBases: unitCatalog.prefixOptions,
      availableDenominations: unitCatalog.denominations,
      preserveStoredUnit,
      requireDescription: Boolean(service?.description?.trim() || draft.description.trim()),
      requireScopeAndDeliverables: Boolean(service?.scopeAndDeliverables?.trim() || draft.scopeAndDeliverables.trim()),
    });
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      focusInvalidField();
      return;
    }

    const baseSymbol = selectedBaseOption?.label ?? service?.measurementUnit?.symbol ?? "";
    const denominationText = draft.unitDenomination?.denomination ?? null;
    const sameAsOriginalUnit = service
      && draft.measurementUnitId === service.measurementUnit?.id
      && (draft.unitDenomination?.id ?? null) === (service.unitDenomination?.id ?? null);
    const nextUnitLabel = sameAsOriginalUnit
      ? (service.unitLabel || formatUnitLabel(baseSymbol, denominationText))
      : (baseSymbol ? formatUnitLabel(baseSymbol, denominationText) : line.unitLabel);

    onSave(line.key, {
      customDescription: draft.description.trim() || null,
      customName: draft.name.trim(),
      customScopeAndDeliverables: draft.scopeAndDeliverables.trim() || null,
      customUnitAllowsDecimals: selectedBaseOption?.allowsDecimals ?? line.unitAllowsDecimals,
      customUnitLabel: nextUnitLabel,
      serviceDescription: draft.description.trim() || null,
      serviceKind: draft.kind,
      serviceMeasurementUnitId: draft.measurementUnitId,
      serviceName: draft.name.trim(),
      serviceScopeAndDeliverables: draft.scopeAndDeliverables.trim() || null,
      serviceUnitDenomination: draft.unitDenomination ?? null,
      unitAllowsDecimals: selectedBaseOption?.allowsDecimals ?? line.unitAllowsDecimals,
      unitLabel: nextUnitLabel,
      unitRate: draft.referenceRate.trim().replace(",", "."),
    });
  }

  return (
    <ServiceFormModal
      mode="edit"
      status={status}
      loadError={loadError?.message}
      onRetryLoad={loadError?.notFound ? undefined : detail.retry}
      draft={draft}
      fieldErrors={fieldErrors}
      submitError=""
      submitting={false}
      kindLocked={false}
      selectedBaseOption={selectedBaseOption}
      bases={unitCatalog.prefixOptions}
      denominations={{ ...activeDenominations, options: unitCatalog.denominations }}
      unitHint={unitHint}
      unitNotice={unitNotice}
      catalogUnavailable={false}
      focusRequest={focusRequest}
      onDraftChange={changeDraft}
      onKindChange={(kind) => changeDraft({ kind }, "kind")}
      onCancel={onClose}
      onSubmit={handleSubmit}
      unitCreation={{
        baseOptions: baseUnits.options,
        creator,
        hint: createUnitHint,
        onCancel: () => { creator.cancel(); setFocusRequest({ target: "create-unit" }); },
        onSave: creator.submit,
        onStart: () => { creator.start(); setFocusRequest({ target: "new-unit" }); },
        onUseExisting: (existing) => {
          activeDenominations.add(existing);
          creator.cancel();
          selectDenomination(existing, "Esta unidad ya existía y fue seleccionada.");
        },
      }}
    />
  );
}

export default QuoteServiceEditDialog;
