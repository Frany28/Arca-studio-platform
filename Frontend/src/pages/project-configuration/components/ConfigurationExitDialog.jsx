import { useEffect, useId, useRef } from "react";
import { Warning2 } from "iconsax-react";
import { ModalDialog } from "../../../components/ui/Modal/Modal.jsx";

const TITLE = "¿Deseas salir del proyecto?";

/** Reutiliza el panel de confirmación de Figma con una acción de guardado y cierre modal nativo. */
export default function ConfigurationExitDialog({ busy, error, hasChanges, hasDraft, onStay, onExit }) {
  const dialogRef = useRef(null);
  const stayRef = useRef(null);
  const descriptionId = useId();
  const description = hasChanges
    ? "Tus cambios se guardarán como borrador para que puedas continuar más tarde."
    : hasDraft ? "El proyecto quedará guardado como borrador." : "Puedes volver al formulario o salir de esta área.";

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
        icon={<Warning2 size="20" color="currentColor" className="text-[var(--color-danger-100)]" aria-hidden="true" />}
        primaryActionTheme="Danger"
        secondaryActionTheme="Danger"
        primaryActionLabel={busy ? "Guardando…" : hasChanges ? "Guardar y salir" : "Salir"}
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
