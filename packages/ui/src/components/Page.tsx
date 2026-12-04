import type { ReactNode } from 'react';

export interface PageProps { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode }

/** Every screen starts with Page: one title, optional subtitle, actions on the right. */
export function Page({ title, subtitle, actions, children }: PageProps) {
  return (
    <section>
      <div className="mt-page-head">
        <div>
          <h1>{title}</h1>
          {subtitle && <p className="mt-page-sub">{subtitle}</p>}
        </div>
        {actions && <div className="mt-row">{actions}</div>}
      </div>
      <div className="mt-stack">{children}</div>
    </section>
  );
}

export function Stack({ children }: { children: ReactNode }) {
  return <div className="mt-stack">{children}</div>;
}

export function Row({ children }: { children: ReactNode }) {
  return <div className="mt-row">{children}</div>;
}
