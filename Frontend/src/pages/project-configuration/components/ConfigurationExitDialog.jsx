import { useEffect, useId, useRef } from "react";
import { InfoCircle } from "iconsax-react";
import { ModalDialog } from "../../../components/ui/Modal/Modal.jsx";

const TITLE = "¿Deseas salir del proyecto?";

/** Modal de salida Figma 3727:619732: presentación del diálogo existente sin alterar su guardado. */
export default function ConfigurationExitDialog({ busy, error, onStay, onExit }) {
  const dialogRef = useRef(null);
  const stayRef = useRef(null);
  const descriptionId = useId();
  const description = "Si optas por salir sin cancelar, se guardará el progreso de tu proyecto y se almacenará en Drafts, permitiéndote retomarlo más tarde.";

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    stayRef.current?.focus();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-label={TITLE}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onStay();
      }}
      className="project-configuration-exit m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-[400px] overflow-y-auto rounded-[var(--radius-3)] bg-transparent p-0"
    >
      <ModalDialog
        alignment="Centered"
        title={TITLE}
        description={<><span id={descriptionId}>{description}</span>
          {error ? <span className="mt-[8px] block text-[var(--color-danger-100)]" role="alert">{error}</span> : null}
        </>}
        icon={<InfoCircle size="20" color="currentColor" className="text-[var(--color-warning-200)]" aria-hidden="true" />}
        primaryActionTheme="Primary"
        secondaryActionTheme="Primary"
        primaryActionLabel={busy ? "Guardando…" : "Guardar y salir"}
        secondaryActionLabel="Volver"
        secondaryActionRef={stayRef}
        actionsDisabled={busy}
        primaryActionBusy={busy}
        onClose={onStay}
        onSecondaryAction={onStay}
        onPrimaryAction={onExit}
      />
    </dialog>
  );
}
