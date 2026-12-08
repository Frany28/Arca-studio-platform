import { Message, Sms } from "iconsax-react";

import group1Logo from "../../../assets/logos/Group 1.svg";
import IconContainer from "../../../components/ui/IconContainer/IconContainer.jsx";
import { maskEmail, maskPhone } from "../utils/createAccountValidation.js";

/**
 * Paso «Verifica tu identidad» del registro de cuenta (Figma 4278:702576).
 * Permite elegir entre recibir el enlace por correo electrónico o un código por WhatsApp,
 * reutilizando el contenedor de tarjeta auth y `IconContainer` del sistema de diseño.
 *
 * @param {Object} props - Datos de contacto y manejadores de selección.
 * @param {string} props.email - Correo electrónico ingresado en el paso anterior.
 * @param {string} props.phone - Número de teléfono ingresado en el paso anterior.
 * @param {string} [props.phonePrefix="+58"] - Prefijo telefónico del país seleccionado.
 * @param {boolean} [props.isSubmitting=false] - Bloquea las opciones mientras se procesa el envío.
 * @param {() => void} props.onSelectEmail - Inicia la verificación por enlace de correo.
 * @param {() => void} props.onSelectPhone - Inicia la verificación por código de WhatsApp.
 * @returns {import("react").ReactElement} Tarjeta de selección de método de verificación.
 */
function VerifyIdentityStep({
  email,
  phone,
  phonePrefix = "+58",
  isSubmitting = false,
  onSelectEmail,
  onSelectPhone,
}) {
  const maskedEmail = maskEmail(email);
  const maskedPhone = maskPhone(phone, phonePrefix);

  const optionRowClassName =
    "group flex w-full cursor-pointer items-start gap-[12px] border-b border-[var(--color-neutral-200)] bg-[var(--color-neutral-100)] px-0 py-[20px] text-left transition-colors duration-150 hover:border-[var(--color-neutral-300)] hover:bg-[var(--color-neutral-10)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-10)] disabled:cursor-not-allowed disabled:opacity-60 dark:hover:border-[#4A4A4A] dark:hover:bg-[rgba(42,41,41,0.10)]";

  return (
    <section
      aria-labelledby="verify-identity-heading"
      className="box-border flex w-full max-w-[579px] shrink-0 items-center rounded-[var(--radius-4)] border border-[var(--color-neutral-200)] bg-[var(--color-neutral-100)] p-[16px] shadow-[var(--shadow-e2)]"
    >
      <div className="flex w-full flex-col items-start justify-center gap-[16px] p-[24px] sm:p-[40px] lg:p-[56px]">
        <div className="flex w-full flex-col items-start gap-[8px] border-b border-[var(--color-neutral-200)] pb-[16px]">
          <img
            src={group1Logo}
            alt="ARCA Studio"
            className="h-[48px] w-[50.64px] object-contain"
          />
          <h1
            id="verify-identity-heading"
            className="text-heading-3 m-0 w-full text-[var(--color-text-300)] max-sm:text-[40px] max-sm:leading-[46px]"
          >
            Verifica tu identidad
          </h1>
        </div>

        <div className="flex w-full flex-col items-start gap-[4px] text-[var(--color-text-300)]">
          <p className="text-heading-6 m-0 w-full">
            Elige cómo quieres recibir tu código o enlace de verificación.
          </p>
          <p className="text-body-2 m-0 w-full">
            Necesitamos confirmar que tienes acceso a uno de tus métodos de
            contacto antes de continuar con la creación de tu cuenta.
          </p>
        </div>

        <div className="flex w-full flex-col items-start">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onSelectEmail}
            className={optionRowClassName}
          >
            <IconContainer
              size="L"
              type="Outline"
              decorative
              className="shrink-0"
              icon={
                <Sms
                  size={24}
                  variant="Linear"
                  color="currentColor"
                  aria-hidden="true"
                />
              }
            />
            <span className="flex min-w-0 flex-1 flex-col items-start gap-[4px]">
              <span className="text-heading-8 text-[var(--color-text-300)]">
                Recibir un enlace por correo electrónico
              </span>
              <span className="text-body-3 text-[var(--color-text-200)]">
                <span className="block">
                  Te enviaremos un enlace de verificación a
                </span>
                <span className="block">{maskedEmail}</span>
              </span>
            </span>
          </button>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onSelectPhone}
            className={optionRowClassName}
          >
            <IconContainer
              size="L"
              type="Outline"
              decorative
              className="shrink-0"
              icon={
                <Message
                  size={24}
                  variant="Linear"
                  color="currentColor"
                  aria-hidden="true"
                />
              }
            />
            <span className="flex min-w-0 flex-1 flex-col items-start gap-[4px]">
              <span className="text-heading-8 text-[var(--color-text-300)]">
                Recibir un código por teléfono
              </span>
              <span className="text-body-3 text-[var(--color-text-200)]">
                Te enviaremos un código de verificación por WhatsApp a{" "}
                {maskedPhone}
              </span>
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}

export default VerifyIdentityStep;
