import { SecuritySafe } from "iconsax-react";

import group1Logo from "../../../assets/logos/Group 1.svg";
import Button from "../../../components/ui/Button/Button.jsx";
import Input from "../../../components/ui/Input/Input.jsx";
import { formatDisplayPhone } from "../utils/createAccountValidation.js";

/**
 * Paso «Verifica tu número» del registro de cuenta (Figma 4276:700239).
 * Muestra el campo del código de verificación enviado por WhatsApp, las acciones
 * «Reenviar código» y «Usar otro método», y «Cambiar número de teléfono» para volver
 * al formulario conservando los datos ingresados.
 *
 * @param {Object} props - Datos de teléfono, estado del código y manejadores.
 * @param {string} props.phone - Número de teléfono ingresado en el formulario.
 * @param {string} [props.phonePrefix="+58"] - Prefijo telefónico del país seleccionado.
 * @param {string} props.code - Código de verificación ingresado (solo dígitos).
 * @param {string} [props.codeError=""] - Mensaje de error del campo de código.
 * @param {boolean} [props.isResending=false] - Indica si hay un reenvío en curso.
 * @param {(nextCode: string) => void} props.onCodeChange - Actualiza el código saneado.
 * @param {() => void} props.onSubmitCode - Procesa el envío del código al pulsar Enter.
 * @param {() => void} props.onResendCode - Solicita un nuevo código por WhatsApp.
 * @param {() => void} props.onUseAnotherMethod - Regresa a la selección de método de verificación.
 * @param {() => void} props.onChangePhoneNumber - Regresa al formulario conservando los datos.
 * @returns {import("react").ReactElement} Tarjeta de verificación telefónica.
 */
function VerifyPhoneStep({
  phone,
  phonePrefix = "+58",
  code,
  codeError = "",
  isVerifying = false,
  isResending = false,
  onCodeChange,
  onSubmitCode,
  onResendCode,
  onUseAnotherMethod,
  onChangePhoneNumber,
}) {
  const displayPhone = formatDisplayPhone(phone, phonePrefix);

  const handleSubmit = (event) => {
    event.preventDefault();
    onSubmitCode?.(code);
  };

  return (
    <section
      aria-labelledby="verify-phone-heading"
      className="box-border flex w-full max-w-[579px] shrink-0 items-center rounded-[var(--radius-4)] border border-[var(--color-neutral-200)] bg-[var(--color-neutral-100)] p-[16px] shadow-[var(--shadow-e2)]"
    >
      <div className="flex w-full flex-col items-start justify-center gap-[16px] p-[24px] sm:p-[40px] lg:p-[56px]">
        <form
          noValidate
          onSubmit={handleSubmit}
          className="flex w-full flex-col items-start gap-[16px]"
        >
          <div className="flex w-full flex-col items-start gap-[8px] border-b border-[var(--color-neutral-200)] pb-[16px]">
            <img
              src={group1Logo}
              alt="ARCA Studio"
              className="h-[48px] w-[50.64px] object-contain"
            />
            <h1
              id="verify-phone-heading"
              className="text-heading-3 m-0 w-full text-[var(--color-text-300)] max-sm:text-[40px] max-sm:leading-[46px]"
            >
              Verifica tu número
            </h1>
          </div>

          <div className="flex w-full flex-col items-start gap-[4px] text-[var(--color-text-300)]">
            <p className="text-heading-6 m-0 w-full">
              Confirma tu número telefónico para continuar
            </p>
            <p className="text-body-2 m-0 w-full">
              Enviamos un código de verificación por WhatsApp al número{" "}
              {displayPhone}. Confirma que tienes acceso a este número y
              continúa con la creación de tu cuenta.
            </p>
          </div>

          <Input
            type="Default input"
            size="S"
            value={code}
            state={
              codeError
                ? "Error"
                : String(code ?? "").trim()
                  ? "Filled"
                  : "Default"
            }
            placeholder="Introduce el código de verificación"
            aria-label="Código de verificación"
            showLabel={false}
            showLabelInfo={false}
            showHint={Boolean(codeError)}
            hintText={codeError}
            required={false}
            showLeftIcon
            showRightIcon={false}
            leftIcon={
              <SecuritySafe
                size="20"
                variant="Linear"
                color="currentColor"
                className="size-5"
                aria-hidden="true"
              />
            }
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            autoComplete="one-time-code"
            disabled={isVerifying}
            className="w-full max-w-none"
            onChange={(event) => {
              const sanitized = event.target.value.replace(/\D/g, "").slice(0, 6);
              onCodeChange?.(sanitized);
              if (sanitized.length === 6) {
                onSubmitCode?.(sanitized);
              }
            }}
          />

          <div className="flex w-full flex-col gap-[8px] sm:flex-row">
            <Button
              theme="Primary"
              type="Outline"
              size="M"
              fitContent={false}
              showLeftIcon={false}
              showRightIcon={false}
              className="w-full sm:flex-1"
              disabled={isResending || isVerifying}
              onClick={onResendCode}
            >
              {isResending ? "Reenviando..." : "Reenviar código"}
            </Button>
            <Button
              theme="Primary"
              type="Solid"
              size="M"
              fitContent={false}
              showLeftIcon={false}
              showRightIcon={false}
              className="w-full sm:flex-1"
              disabled={isVerifying}
              onClick={onUseAnotherMethod}
            >
              Usar otro método
            </Button>
          </div>

          <Button
            theme="Primary"
            type="Ghost"
            size="M"
            fitContent={false}
            showLeftIcon={false}
            showRightIcon={false}
            className="h-[41px] w-full !bg-transparent !text-[var(--color-text-300)] hover:!bg-transparent hover:!text-[var(--color-text-50)]"
            disabled={isVerifying}
            onClick={onChangePhoneNumber}
          >
            Cambiar número de teléfono
          </Button>
        </form>
      </div>
    </section>
  );
}

export default VerifyPhoneStep;
