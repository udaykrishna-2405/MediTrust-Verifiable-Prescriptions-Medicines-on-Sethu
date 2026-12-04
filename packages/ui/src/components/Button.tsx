import type { ButtonHTMLAttributes, ReactNode } from 'react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'md' | 'sm';
  block?: boolean;
  loading?: boolean;
  children: ReactNode;
}

/** One primary button per screen: the main next step. Destructive actions use "danger". */
export function Button({ variant = 'primary', size = 'md', block, loading, disabled, children, type = 'button', className, ...rest }: ButtonProps) {
  const cls = ['mt-btn', `mt-btn-${variant}`, size === 'sm' && 'mt-btn-sm', block && 'mt-btn-block', className].filter(Boolean).join(' ');
  return (
    <button type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && <span className="mt-spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}
