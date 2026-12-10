import { OPTIONAL_GENERAL_DATA_PLACEHOLDERS, resolveOptionalGeneralField } from "./quotePdfDraftFormat.js";

/**
 * Sección de Datos generales del nuevo formato PDF de cotización (Figma 5812:285049).
 * Nombre / Razón social, C.I. / RIF y Proyecto son obligatorios; los campos opcionales sin dato
 * muestran su marcador entre corchetes (`[TELÉFONO]`, `[CORREO]`, `[DIRECCIÓN DEL INMUEBLE]`,
 * `[USO DEL ESPACIO]`, `[ÁREA DE CONSTRUCCIÓN]`).
 *
 * @param {Object} props - Datos del cliente y del proyecto.
 * @param {string} props.clientName - Nombre o razón social del cliente (obligatorio).
 * @param {string} props.clientDocument - C.I. o RIF del cliente (obligatorio).
 * @param {string} [props.clientPhone] - Teléfono del cliente (opcional).
 * @param {string} [props.clientEmail] - Correo del cliente (opcional).
 * @param {string} props.projectName - Nombre del proyecto (obligatorio).
 * @param {string} [props.projectLocation] - Dirección del inmueble (opcional).
 * @param {string} [props.projectType] - Tipo / uso del espacio (opcional).
 * @param {string} [props.constructionArea] - Área de construcción con unidad (opcional).
 * @returns {import("react").ReactElement} Bloque de Datos generales.
 */
function QuotePdfDraftGeneralDataSection({
  clientDocument = "V 26.263.049",
  clientEmail = "",
  clientName = "Calogero Provenzani",
  clientPhone = "",
  constructionArea = "35,75 m²",
  projectLocation = "",
  projectName = "Calo's",
  projectType = "",
}) {
  const resolvedClientName = String(clientName ?? "").trim() || "—";
  const resolvedClientDocument = String(clientDocument ?? "").trim() || "—";
  const resolvedProjectName = String(projectName ?? "").trim() || "—";

  return (
    <section aria-label="Datos generales" className="flex w-full shrink-0 flex-col items-start gap-[4px]">
      <div className="flex w-full items-end justify-between">
        <h2 className="text-[16px] font-bold leading-[19px] tracking-[-0.5px] text-[#4e4e4e]">
          Datos generales
        </h2>
      </div>

      <div className="grid w-full grid-cols-2 items-start gap-[24px]">
        <div className="flex min-w-0 flex-col items-start gap-[2px]">
          <div className="flex flex-wrap items-baseline gap-x-[8px]">
            <span className="shrink-0 text-[12px] font-normal leading-[14px] tracking-[-0.5px] text-[#4e4e4e]">
              Nombre / Razón social:
            </span>
            <span className="break-words text-[16px] font-bold leading-[19px] tracking-[-0.5px] text-[#2a2929]">
              {resolvedClientName}
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-[8px]">
            <span className="shrink-0 text-[12px] font-normal leading-[14px] tracking-[-0.5px] text-[#4e4e4e]">
              C.I. / RIF:
            </span>
            <span className="break-words text-[14px] font-medium leading-[17px] tracking-[-0.5px] text-[#2a2929]">
              {resolvedClientDocument}
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-[8px]">
            <span className="shrink-0 text-[12px] font-normal leading-[14px] tracking-[-0.5px] text-[#4e4e4e]">
              Teléfono:
            </span>
            <span className="break-words text-[14px] font-medium leading-[17px] tracking-[-0.5px] text-[#2a2929]">
              {resolveOptionalGeneralField(clientPhone, OPTIONAL_GENERAL_DATA_PLACEHOLDERS.clientPhone)}
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-[8px]">
            <span className="shrink-0 text-[12px] font-normal leading-[14px] tracking-[-0.5px] text-[#4e4e4e]">
              Correo:
            </span>
            <span className="break-words text-[14px] font-medium leading-[17px] tracking-[-0.5px] text-[#2a2929]">
              {resolveOptionalGeneralField(clientEmail, OPTIONAL_GENERAL_DATA_PLACEHOLDERS.clientEmail)}
            </span>
          </div>
        </div>

        <div className="flex min-w-0 flex-col items-start gap-[2px]">
          <div className="flex flex-wrap items-baseline gap-x-[8px]">
            <span className="shrink-0 text-[14px] font-normal leading-[17px] tracking-[-0.5px] text-[#4e4e4e]">
              Proyecto:
            </span>
            <span className="break-words text-[16px] font-bold leading-[19px] tracking-[-0.5px] text-[#2a2929]">
              {resolvedProjectName}
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-[8px]">
            <span className="shrink-0 text-[14px] font-normal leading-[17px] tracking-[-0.5px] text-[#4e4e4e]">
              Ubicación:
            </span>
            <span className="break-words text-[14px] font-medium leading-[17px] tracking-[-0.5px] text-[#2a2929]">
              {resolveOptionalGeneralField(projectLocation, OPTIONAL_GENERAL_DATA_PLACEHOLDERS.projectLocation)}
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-[8px]">
            <span className="shrink-0 text-[14px] font-normal leading-[17px] tracking-[-0.5px] text-[#4e4e4e]">
              Tipo:
            </span>
            <span className="break-words text-[14px] font-medium leading-[17px] tracking-[-0.5px] text-[#2a2929]">
              {resolveOptionalGeneralField(projectType, OPTIONAL_GENERAL_DATA_PLACEHOLDERS.projectType)}
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-[8px]">
            <span className="shrink-0 text-[14px] font-normal leading-[17px] tracking-[-0.5px] text-[#4e4e4e]">
              Área de construcción:
            </span>
            <span className="break-words text-[14px] font-medium leading-[17px] tracking-[-0.5px] text-[#2a2929]">
              {resolveOptionalGeneralField(constructionArea, OPTIONAL_GENERAL_DATA_PLACEHOLDERS.constructionArea)}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

export default QuotePdfDraftGeneralDataSection;
