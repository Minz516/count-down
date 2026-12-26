import { forwardRef, type ButtonHTMLAttributes } from "react";
import { clsx } from "clsx";

type ButtonVariant = "primary" | "ghost" | "danger";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

// Contrast verified per variant (npm run check:contrast). `button-metal` is in app/globals.css.
const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "button-metal text-on-primary-container",
  ghost: "border border-field-border/60 text-on-surface hover:border-primary hover:bg-surface-container-high",
  danger: "border border-error/50 text-error hover:border-error hover:bg-error/10",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", className, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      className={clsx(
        "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 py-2 sm:min-h-10",
        "font-body text-sm font-semibold transition-[scale,background-color,border-color,background-position] duration-200",
        "active:scale-[0.96] disabled:pointer-events-none disabled:opacity-50",
        "focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2",
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    />
  );
});
