import { Add, CloseCircle } from "iconsax-react";
import Button from "../../../components/ui/Button/Button.jsx";
import Input from "../../../components/ui/Input/Input.jsx";
import { configurationFieldProps } from "../utils/projectConfigurationForm.js";

/** Componentes compartidos por las fases, hitos y garantías; usan los tokens de ARCA. */
export function updateScheduleRow(rows, index, key, value) {
  return rows.map((row, current) => current === index ? { ...row, [key]: value } : row);
}

export function ScheduleInput({ label, error, type, value, onChange, ...props }) {
  return (
    <Input {...configurationFieldProps(label, error)} {...props} value={value ?? ""}
      inputHtmlType={type} onChange={(event) => onChange(event.target.value)} />
  );
}

export function ScheduleAddButton({ children, disabled, iconSize = 16, onClick }) {
  return (
    <Button theme="Primary" type="Solid" size="S" fitContent showRightIcon={false}
      disabled={disabled} iconLeft={<Add size={iconSize} color="currentColor" />} onClick={onClick}>
      {children}
    </Button>
  );
}

/** X-mark lineal de 20 px para las filas de Seguimiento, sin círculo decorativo. */
function ScheduleXMark() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none">
      <path d="M5 5L15 15M15 5L5 15" stroke="currentColor" strokeWidth="1.5"
        strokeLinecap="round" />
    </svg>
  );
}

/** Reutiliza el botón del sistema; la variante plain coincide con el x-mark de Figma. */
export function ScheduleRemoveButton({ label, disabled, onClick, plain = false }) {
  return (
    <Button theme="Primary" type={plain ? "Ghost" : "Link"} size={plain ? "M" : "S"} fitContent
      showText={false} disabled={disabled} showRightIcon={false}
      iconLeft={plain ? <ScheduleXMark /> : <CloseCircle size="18" color="currentColor" />}
      aria-label={label} onClick={onClick} />
  );
}
