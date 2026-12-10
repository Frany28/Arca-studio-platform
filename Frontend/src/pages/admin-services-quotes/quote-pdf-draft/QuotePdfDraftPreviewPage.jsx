import { useState } from "react";
import { ArrowLeft } from "iconsax-react";
import { useNavigate } from "react-router-dom";

import { computeQuoteValidUntil } from "../../../../../Backend/src/domain/quoteValidity.js";
import AdminPageTitle from "../../../components/AdminPageTitle.jsx";
import Badge from "../../../components/ui/Badge/Badge.jsx";
import Button from "../../../components/ui/Button/Button.jsx";
import Input from "../../../components/ui/Input/Input.jsx";
import QuotePdfDraftSheet from "./QuotePdfDraftSheet.jsx";

/**
 * Área aislada para diseñar y revisar el borrador del nuevo formato PDF de cotización
 * (`/servicios-cotizaciones/cotizaciones/borrador-pdf`) sin afectar el generador PDF vigente en
 * staging/producción.
 *
 * @returns {import("react").ReactElement} Vista previa del borrador PDF.
 */
function QuotePdfDraftPreviewPage() {
  const navigate = useNavigate();
  const [quoteCode, setQuoteCode] = useState("COT-014");
  const [issueDate, setIssueDate] = useState("26/11/2026");
  const [clientName, setClientName] = useState("Calogero Provenzani");
  const [clientDocument, setClientDocument] = useState("C.I. V 26.263.049");
  const computedValidUntil = computeQuoteValidUntil(issueDate);

  return (
    <section
      className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-[24px] px-[16px] pb-[48px] sm:px-[24px] lg:px-[48px]"
      aria-labelledby="quote-pdf-draft-title"
    >
      <header className="flex flex-col gap-[16px] border-b border-[var(--color-neutral-200)] pb-[20px] print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-[12px]">
          <div className="flex flex-wrap items-center gap-[12px]">
            <Button
              theme="Primary"
              type="Ghost"
              size="S"
              fitContent
              showLeftIcon
              iconLeft={<ArrowLeft size="18" color="currentColor" />}
              showRightIcon={false}
              onClick={() => navigate("/servicios-cotizaciones/cotizaciones")}
            >
              Volver a cotizaciones
            </Button>
            <Badge label="Borrador aislado · No afecta el PDF actual" theme="Brand 2" variation="Simple" size="S" />
          </div>
        </div>
        <div className="flex flex-col gap-[4px]">
          <AdminPageTitle id="quote-pdf-draft-title">Borrador de nuevo formato PDF</AdminPageTitle>
          <p className="text-body-3 text-[var(--color-text-100)]">
            Vista previa de la estructura fija de la hoja: cabecera, vigencia, aceptación de la oferta con firmas y pie de página.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-3">
          <Input
            id="pdf-draft-code"
            type="Default input"
            size="S"
            label="N.° de cotización"
            required={false}
            showLabelInfo={false}
            showLeftIcon={false}
            showRightIcon={false}
            showHint={false}
            value={quoteCode}
            onChange={(event) => setQuoteCode(event.target.value)}
            className="max-w-none"
          />
          <Input
            id="pdf-draft-issue-date"
            type="Default input"
            size="S"
            label="Fecha de emisión"
            required={false}
            showLabelInfo={false}
            showLeftIcon={false}
            showRightIcon={false}
            showHint={false}
            value={issueDate}
            onChange={(event) => setIssueDate(event.target.value)}
            className="max-w-none"
          />
          <Input
            id="pdf-draft-valid-until"
            type="Default input"
            size="S"
            label="Válida hasta (1 semana)"
            required={false}
            showLabelInfo={false}
            showLeftIcon={false}
            showRightIcon={false}
            showHint={Boolean(issueDate.trim()) && !computedValidUntil}
            state={Boolean(issueDate.trim()) && !computedValidUntil ? "Error" : "Default"}
            hintText="Usa formato DD/MM/AAAA para calcular el vencimiento."
            value={computedValidUntil ?? "—"}
            disabled
            className="max-w-none"
          />
          <Input
            id="pdf-draft-client-name"
            type="Default input"
            size="S"
            label="Cliente (firma)"
            required={false}
            showLabelInfo={false}
            showLeftIcon={false}
            showRightIcon={false}
            showHint={false}
            value={clientName}
            onChange={(event) => setClientName(event.target.value)}
            className="max-w-none"
          />
          <Input
            id="pdf-draft-client-document"
            type="Default input"
            size="S"
            label="C.I. / RIF del cliente (firma)"
            required={false}
            showLabelInfo={false}
            showLeftIcon={false}
            showRightIcon={false}
            showHint={false}
            value={clientDocument}
            onChange={(event) => setClientDocument(event.target.value)}
            className="max-w-none"
          />
        </div>
      </header>

      <div className="flex w-full justify-center overflow-x-auto rounded-[12px] bg-[var(--color-neutral-200)] p-[16px] sm:p-[32px] print:overflow-visible print:bg-transparent print:p-0">
        <QuotePdfDraftSheet
          quoteCode={quoteCode.trim() || "COT-014"}
          issueDate={issueDate.trim() || "26/11/2026"}
          validUntil={computedValidUntil ?? undefined}
          clientName={clientName}
          clientDocument={clientDocument}
          pageNumber={1}
        />
      </div>
    </section>
  );
}

export default QuotePdfDraftPreviewPage;
