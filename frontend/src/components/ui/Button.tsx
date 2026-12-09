import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router-dom'

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'danger-solid' | 'ghost'
export type ButtonSize = 'md' | 'lg'

function classes(variant: ButtonVariant, size: ButtonSize, fullWidth?: boolean, extra?: string) {
  return [
    'ui-btn',
    variant !== 'primary' && `ui-btn--${variant}`,
    size === 'lg' && 'ui-btn--lg',
    fullWidth && 'ui-btn--full',
    extra,
  ]
    .filter(Boolean)
    .join(' ')
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
  icon?: ReactNode
}

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth,
  icon,
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button className={classes(variant, size, fullWidth, className)} {...rest}>
      {icon}
      <span>{children}</span>
    </button>
  )
}

interface LinkButtonProps extends LinkProps {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
  icon?: ReactNode
}

export function LinkButton({
  variant = 'primary',
  size = 'md',
  fullWidth,
  icon,
  className,
  children,
  ...rest
}: LinkButtonProps) {
  return (
    <Link className={classes(variant, size, fullWidth, className)} {...rest}>
      {icon}
      <span>{children}</span>
    </Link>
  )
}
