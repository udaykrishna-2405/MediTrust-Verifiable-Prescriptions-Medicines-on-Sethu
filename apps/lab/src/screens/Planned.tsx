import { Card, EmptyState, KeyValue, Page } from '@meditrust/ui';
import type { ScreenSpec } from './index';

/** Placeholder until the real screen exists. Delete once every screen is built. */
export function Planned({ spec }: { spec: ScreenSpec }) {
  return (
    <Page title={spec.label} subtitle={spec.description}>
      <Card title="To build">
        <KeyValue
          items={[
            { label: 'Route', value: <code>{spec.path}</code> },
            { label: 'API calls', value: spec.calls.length ? spec.calls.map((c) => <code key={c} style={{ marginRight: 8 }}>api.{c}()</code>) : '—' },
            { label: 'Owner', value: 'P2 (doctor + lab + regulator apps)' },
          ]}
        />
      </Card>
      <EmptyState title="Screen not built yet">Build it with components from @meditrust/ui (docs/12).</EmptyState>
    </Page>
  );
}
