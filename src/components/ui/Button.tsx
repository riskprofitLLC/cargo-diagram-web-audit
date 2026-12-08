// Кнопка оболочки: вариант и размер — классом, целиком презентационная.
import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "md" | "sm";
}

export function Button({ variant = "secondary", size = "md", className, type = "button", ...rest }: Props) {
  const variantClass = variant === "secondary" ? "" : ` ${variant}`;
  const sizeClass = size === "sm" ? " sm" : "";
  const extra = className ? ` ${className}` : "";
  return <button type={type} className={`btn${variantClass}${sizeClass}${extra}`} {...rest} />;
}