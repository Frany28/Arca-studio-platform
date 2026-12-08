import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Buildings, Sms, User } from "iconsax-react";

import group1Logo from "../../assets/logos/Group 1.svg";
import { api } from "../../api/http.js";
import AuthLayout from "../../components/layout/AuthLayout.jsx";
import AuthToast, { AuthToastMailIcon } from "../../components/ui/AuthToast/AuthToast.jsx";
import Button from "../../components/ui/Button/Button.jsx";
import HorizontalTabMenu from "../../components/ui/HorizontalTabMenu/HorizontalTabMenu.jsx";
import Input from "../../components/ui/Input/Input.jsx";
import { useInvalidFieldFocus } from "../../hooks/useInvalidFieldFocus.js";
import VerifyIdentityStep from "./components/VerifyIdentityStep.jsx";
import VerifyPhoneStep from "./components/VerifyPhoneStep.jsx";
import {
  DEFAULT_DOCUMENT_PREFIX,
  DOCUMENT_PREFIX_OPTIONS,
  formatDocumentInput,
  getCreateAccountErrors,
  getDocumentPlaceholder,
  normalizeDocumentNumber,
} from "./utils/createAccountValidation.js";

const referralItems = ["Instagram", "Referido", "WhatsApp", "Otro"];
const referralValues = ["instagram", "referred", "whatsapp", "other"];

function FieldIcon({ icon }) {
  const ResolvedIcon = icon;
  return (
    <ResolvedIcon
      size="20"
      variant="Linear"
      color="currentColor"
      className="size-5"
      aria-hidden="true"
    />
  );
}

function getInputState(value) {
  return String(value ?? "").trim() ? "Filled" : "Default";
}

function CreateAccount() {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [documentPrefix, setDocumentPrefix] = useState(DEFAULT_DOCUMENT_PREFIX);
  const [documentNumber, setDocumentNumber] = useState("");
  const [company, setCompany] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneCountryCode, setPhoneCountryCode] = useState("VE");
  const [phonePrefix, setPhonePrefix] = useState("+58");
  const [phoneVerificationCode, setPhoneVerificationCode] = useState("");
  const [phoneCodeError, setPhoneCodeError] = useState("");
  const [referralIndex, setReferralIndex] = useState(0);
  const [step, setStep] = useState("form");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isVerifyingPhone, setIsVerifyingPhone] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [toast, setToast] = useState(null);
  const formRef = useRef(null);
  const focusInvalidField = useInvalidFieldFocus({ getContainer: () => formRef.current });

  const handleSubmit = (event) => {
    event.preventDefault();
    const validationErrors = getCreateAccountErrors({
      documentNumber,
      documentPrefix,
      email,
      fullName,
      phone,
    });

    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      setToast({
        id: Date.now(),
        title: "Revisa tus datos",
        description: "Completa correctamente los campos obligatorios.",
      });
      focusInvalidField();
      return;
    }

    setFieldErrors({});
    setStep("verify-identity");
  };

  const startRegistrationWithChannel = async (verificationChannel) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setFieldErrors({});
    try {
      await api.auth.startRegistration({
        fullName,
        email,
        documentNumber: normalizeDocumentNumber(documentPrefix, documentNumber),
        company,
        phone,
        referralSource: referralValues[referralIndex],
        verificationChannel,
      });
      if (verificationChannel === "whatsapp") {
        setPhoneVerificationCode("");
        setPhoneCodeError("");
        setStep("verify-phone");
      } else {
        setStep("verify-email");
      }
    } catch (error) {
      const errors = { ...(error.fields || {}) };
      if (error.code === "EMAIL_ALREADY_EXISTS") errors.email = error.message;
      if (error.code === "PHONE_ALREADY_EXISTS") errors.phone = error.message;
      setFieldErrors(errors);
      setStep("form");
      setToast({ id: Date.now(), title: "No pudimos continuar", description: error.message });
      requestAnimationFrame(() => focusInvalidField());
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectEmailVerification = () => startRegistrationWithChannel("email");

  const handleSelectPhoneVerification = () => startRegistrationWithChannel("whatsapp");

  const handleSubmitPhoneCode = async (submittedCode = phoneVerificationCode) => {
    if (isVerifyingPhone) return;
    const normalizedCode = String(submittedCode ?? "").trim();
    if (!/^\d{6}$/.test(normalizedCode)) {
      setPhoneCodeError("Ingresa el código de 6 dígitos.");
      return;
    }

    setIsVerifyingPhone(true);
    setPhoneCodeError("");
    try {
      const result = await api.auth.verifyRegistrationPhone({
        email,
        code: normalizedCode,
      });
      if (result?.token) {
        navigate(`/crear-contrasena?token=${encodeURIComponent(result.token)}`, {
          replace: true,
        });
      }
    } catch (error) {
      setPhoneCodeError(error.message || "El código de verificación no es válido.");
      setToast({
        id: Date.now(),
        title: "Código inválido",
        description: error.message,
      });
    } finally {
      setIsVerifyingPhone(false);
    }
  };

  const handleResendPhoneCode = async () => {
    if (isResending) return;
    setIsResending(true);
    setPhoneCodeError("");
    try {
      const result = await api.auth.resendRegistration({
        email,
        verificationChannel: "whatsapp",
      });
      setToast({
        id: Date.now(),
        title: "Código reenviado",
        description: result?.message || "Enviamos un nuevo código por WhatsApp.",
      });
    } catch (error) {
      setToast({
        id: Date.now(),
        title: "No pudimos reenviar",
        description: error.message,
      });
    } finally {
      setIsResending(false);
    }
  };

  const handleResend = async () => {
    setIsResending(true);
    try {
      const result = await api.auth.resendRegistration({ email });
      setToast({ id: Date.now(), title: "Correo reenviado", description: result.message });
    } catch (error) {
      setToast({ id: Date.now(), title: "No pudimos reenviar", description: error.message });
    } finally {
      setIsResending(false);
    }
  };

  if (step === "verify-identity") {
    return (
      <AuthLayout>
        <AuthToast trigger={toast?.id} title={toast?.title || ""} description={toast?.description || ""} />
        <VerifyIdentityStep
          email={email}
          phone={phone}
          phonePrefix={phonePrefix}
          isSubmitting={isSubmitting}
          onSelectEmail={handleSelectEmailVerification}
          onSelectPhone={handleSelectPhoneVerification}
        />
      </AuthLayout>
    );
  }

  if (step === "verify-phone") {
    return (
      <AuthLayout>
        <AuthToast trigger={toast?.id} title={toast?.title || ""} description={toast?.description || ""} />
        <VerifyPhoneStep
          phone={phone}
          phonePrefix={phonePrefix}
          code={phoneVerificationCode}
          codeError={phoneCodeError}
          isVerifying={isVerifyingPhone}
          isResending={isResending}
          onCodeChange={(nextCode) => {
            setPhoneVerificationCode(nextCode);
            setPhoneCodeError("");
          }}
          onSubmitCode={handleSubmitPhoneCode}
          onResendCode={handleResendPhoneCode}
          onUseAnotherMethod={() => setStep("verify-identity")}
          onChangePhoneNumber={() => setStep("form")}
        />
      </AuthLayout>
    );
  }

  if (step === "verify-email") {
    return (
      <AuthLayout>
        <AuthToast trigger={toast?.id} title={toast?.title || ""} description={toast?.description || ""} leading={<AuthToastMailIcon />} />
        <section className="box-border flex w-full max-w-[579px] shrink-0 items-center rounded-[var(--radius-4)] border border-[var(--color-neutral-200)] bg-[var(--color-neutral-100)] p-[16px] shadow-[var(--shadow-e2)]">
          <div className="flex w-full flex-col items-start justify-center gap-[16px] p-[24px] sm:p-[40px] lg:p-[56px]">
            <div className="flex w-full flex-col items-start gap-[8px] border-b border-[var(--color-neutral-200)] pb-[16px]">
              <img
                src={group1Logo}
                alt="ARCA Studio"
                className="h-[48px] w-[50.64px] object-contain"
              />
              <h1 className="text-heading-3 m-0 text-[var(--color-text-300)] max-sm:text-[40px] max-sm:leading-[46px]">
                Verifica tu correo electrónico
              </h1>
            </div>

            <div className="flex w-full flex-col items-start gap-[4px] text-[var(--color-text-300)]">
              <p className="text-heading-6 m-0">
                Antes de continuar, necesitamos confirmar tu dirección de
                correo electrónico.
              </p>
              <p className="text-body-2 m-0">
                Hemos enviado un enlace de verificación a tu bandeja de
                entrada. Una vez confirmado, podrás crear tu contraseña y
                acceder a tu cuenta.
              </p>
            </div>

            <div className="flex w-full flex-col gap-[8px] sm:flex-row">
              <Button
                theme="Primary"
                type="Outline"
                size="L"
                fitContent={false}
                showLeftIcon={false}
                showRightIcon={false}
                className="w-full sm:flex-1"
                disabled={isResending}
                onClick={handleResend}
              >
                {isResending ? "Reenviando..." : "Reenviar correo"}
              </Button>
              <Button
                theme="Primary"
                type="Solid"
                size="L"
                fitContent={false}
                showLeftIcon={false}
                showRightIcon={false}
                className="w-full sm:flex-1"
                onClick={() => navigate("/")}
              >
                Entendido
              </Button>
            </div>

            <p className="text-body-2 m-0 w-full text-center text-[var(--color-text-200)]">
              ¿No encuentras el correo? Revisa tu carpeta de spam o solicita
              un nuevo enlace.
            </p>
          </div>
        </section>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <AuthToast trigger={toast?.id} title={toast?.title || ""} description={toast?.description || ""} />
      <section className="box-border flex w-full max-w-[579px] shrink-0 items-center rounded-[var(--radius-4)] border border-[var(--color-neutral-200)] bg-[var(--color-neutral-100)] p-[16px] shadow-[var(--shadow-e2)]">
        <div className="flex w-full flex-col items-start justify-center gap-[16px] p-[24px] sm:p-[40px] lg:p-[56px]">
          <form ref={formRef} noValidate onSubmit={handleSubmit} className="flex w-full flex-col gap-[16px]">
            <div className="flex w-full flex-col items-start gap-[8px] border-b border-[var(--color-neutral-200)] pb-[16px]">
              <img
                src={group1Logo}
                alt="ARCA Studio"
                className="h-[48px] w-[50.64px] object-contain"
              />
              <h1 className="text-heading-3 m-0 self-stretch text-[var(--color-text-300)] max-sm:text-[40px] max-sm:leading-[46px]">
                Crear cuenta
              </h1>
            </div>

            <Input
              label="Nombre Completo"
              type="Default input"
              size="S"
              value={fullName}
              state={fieldErrors["body.fullName"] ? "Error" : getInputState(fullName)}
              placeholder="Escribe tu nombre y apellido"
              showHint={Boolean(fieldErrors["body.fullName"])}
              hintText={fieldErrors["body.fullName"]}
              showLabelInfo={false}
              required
              showRightIcon={false}
              leftIcon={<FieldIcon icon={User} />}
              className="w-full max-w-none"
              onChange={(event) => {
                setFullName(event.target.value);
                setFieldErrors((current) => ({
                  ...current,
                  "body.fullName": undefined,
                }));
              }}
            />

            <Input
              label="Correo Electrónico"
              type="Default input"
              size="S"
              value={email}
              state={fieldErrors.email || fieldErrors["body.email"] ? "Error" : getInputState(email)}
              placeholder="ejemplo@dominio.com"
              showHint={Boolean(fieldErrors.email || fieldErrors["body.email"])}
              hintText={fieldErrors.email || fieldErrors["body.email"]}
              showLabelInfo={false}
              required
              showRightIcon={false}
              leftIcon={<FieldIcon icon={Sms} />}
              className="w-full max-w-none"
              onChange={(event) => {
                setEmail(event.target.value);
                setFieldErrors((current) => ({
                  ...current,
                  email: undefined,
                  "body.email": undefined,
                }));
              }}
            />

            <Input
              label="C.I./RIF"
              type="Prefix select"
              size="S"
              value={documentNumber}
              state={fieldErrors.documentNumber || fieldErrors["body.documentNumber"] ? "Error" : getInputState(documentNumber)}
              placeholder={getDocumentPlaceholder(documentPrefix)}
              prefixOptions={DOCUMENT_PREFIX_OPTIONS}
              prefixValue={documentPrefix}
              prefixAriaLabel="Tipo de documento"
              showHint={Boolean(fieldErrors.documentNumber || fieldErrors["body.documentNumber"])}
              hintText={fieldErrors.documentNumber || fieldErrors["body.documentNumber"]}
              showLabelInfo={false}
              required
              showLeftIcon={false}
              showRightIcon={false}
              inputMode={documentPrefix === "P" ? "text" : "numeric"}
              className="w-full max-w-none"
              onPrefixChange={(option) => {
                setDocumentPrefix(option.id);
                setDocumentNumber((current) => formatDocumentInput(option.id, current));
                setFieldErrors((current) => ({
                  ...current,
                  documentNumber: undefined,
                  "body.documentNumber": undefined,
                }));
              }}
              onChange={(event) => {
                setDocumentNumber(formatDocumentInput(documentPrefix, event.target.value));
                setFieldErrors((current) => ({
                  ...current,
                  documentNumber: undefined,
                  "body.documentNumber": undefined,
                }));
              }}
            />

            <Input
              label="Empresa (opcional)"
              type="Default input"
              size="S"
              value={company}
              state={getInputState(company)}
              placeholder="Nombre de la empresa"
              showHint={false}
              showLabelInfo={false}
              required={false}
              showRightIcon={false}
              leftIcon={<FieldIcon icon={Buildings} />}
              className="w-full max-w-none"
              onChange={(event) => setCompany(event.target.value)}
            />

            <Input
              label="Número de teléfono"
              type="Phone number"
              size="S"
              value={phone}
              state={fieldErrors.phone || fieldErrors["body.phone"] ? "Error" : getInputState(phone)}
              placeholder="(414) 1234-5678"
              countryCode={phoneCountryCode}
              countryPrefix={phonePrefix}
              onPhoneCountryChange={(country) => {
                if (country?.countryCode) setPhoneCountryCode(country.countryCode);
                if (country?.dialCode) setPhonePrefix(country.dialCode);
              }}
              showHint={Boolean(fieldErrors.phone || fieldErrors["body.phone"])}
              hintText={fieldErrors.phone || fieldErrors["body.phone"]}
              showLabelInfo={false}
              required
              showRightIcon={false}
              className="w-full max-w-none"
              onChange={(event) => {
                setPhone(event.target.value);
                setFieldErrors((current) => ({
                  ...current,
                  phone: undefined,
                  "body.phone": undefined,
                }));
              }}
            />

            <div className="flex w-full flex-col items-start gap-[8px]">
              <p className="text-heading-8 m-0 text-[var(--color-text-300)]">
                ¿Cómo nos conoció?
              </p>
              <HorizontalTabMenu
                items={referralItems}
                activeIndex={referralIndex}
                interactive
                filled="off"
                style="Brand"
                aria-label="Cómo nos conoció"
                onChange={setReferralIndex}
              />
            </div>

            <Button
              htmlType="submit"
              theme="Primary"
              type="Solid"
              size="M"
              fitContent={false}
              showLeftIcon={false}
              showRightIcon={false}
              className="w-full"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Enviando..." : "Continuar"}
            </Button>

            <Button
              theme="Primary"
              type="Ghost"
              size="M"
              fitContent={false}
              showLeftIcon={false}
              showRightIcon={false}
              className="h-[41px] w-full !bg-transparent !text-[var(--color-text-300)] hover:!bg-transparent hover:!text-[var(--color-text-50)]"
              onClick={() => navigate("/")}
            >
              Ya tengo una cuenta
            </Button>
          </form>
        </div>
      </section>
    </AuthLayout>
  );
}

export default CreateAccount;
