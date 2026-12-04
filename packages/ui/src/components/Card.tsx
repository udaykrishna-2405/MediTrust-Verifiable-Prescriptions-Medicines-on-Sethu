import type { ReactNode } from 'react';

export interface CardProps { title?: ReactNode; actions?: ReactNode; children: ReactNode }

export function Card({ title, actions, children }: CardProps) {
  return (
    <div className="mt-card">
      {(title || actions) && (
        <div className="mt-card-head">
          {title && <h2>{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </div>
  );
}
