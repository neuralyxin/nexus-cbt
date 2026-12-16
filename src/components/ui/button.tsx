import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost";
type Size = "md" | "lg";

export function buttonStyles(variant: Variant = "secondary", size: Size = "md"): string {
  return cn(
    "inline-flex min-h-11 min-w-11 select-none items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium",
    "transition-colors duration-150 ease-out",
    "disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60",
    size === "lg" && "min-h-12 px-5 text-base",
    // Hindi lines inside <Bi> default to the secondary text colour, which is illegible on the brand fill.
    variant === "primary" && "bg-brand text-bg hover:bg-brand-hover disabled:hover:bg-brand [&_[lang=hi]]:text-bg",
    variant === "secondary" && "border border-border-strong bg-surface-raised text-primary hover:bg-surface-hover",
    variant === "ghost" && "text-secondary hover:bg-surface-raised hover:text-primary",
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export function Button({ variant, size, className, type = "button", ...rest }: ButtonProps) {
  return <button type={type} className={cn(buttonStyles(variant, size), className)} {...rest} />;
}

interface ButtonLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: string;
  variant?: Variant;
  size?: Size;
}

export function ButtonLink({ variant, size, className, href, ...rest }: ButtonLinkProps) {
  return <Link href={href} className={cn(buttonStyles(variant, size), className)} {...rest} />;
}
