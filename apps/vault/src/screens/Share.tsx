import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { DISCLOSURE, type RespondPresentationResult } from '@meditrust/shared';
import { Button, Card, ErrorNotice, KeyValue, Page, ResultBanner, Row, Spinner, StatusBadge, humanize, useLoad } from '@meditrust/ui';
import { api } from '../api';
import { titleOf } from './kinds';

const INTERNAL = new Set(['content_salt', 'content_hash', 'doctor_authz_id', 'record_id', 'issued_at']);

/** Consent screen: who is asking (and is their licence live), what they get, what stays hidden, which credential. */
export function Share() {
  const { requestId = '' } = useParams();
  const nav = useNavigate();
  const req = useLoad(() => api.getPresentationRequest({ requestId }), [requestId]);
  const held = useLoad(() => api.getVaultCredentials());
  const inbox = useLoad(() => api.getVaultRequests());
  const [credId, setCredId] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [out, setOut] = useState<RespondPresentationResult | null>(null);

  const r = req.data;
  const rule = r ? DISCLOSURE[r.purpose] : null;
  const usable = useMemo(() => (held.data ?? []).filter((c) => r?.acceptedSchemas.includes(c.schemaId) && (c.status ?? 'active') === 'active'), [held.data, r]);
  const cred = usable.find((c) => c.credentialId === credId);
  const allowed = useMemo(() => (r && rule ? r.requestedClaims.filter((n) => rule.disclose.includes(n) && !rule.forbidden.includes(n)) : []), [r, rule]);
  const offered = cred ? allowed.filter((n) => cred.claims[n] !== undefined) : [];
  const hidden = cred ? Object.keys(cred.claims).filter((n) => !offered.includes(n) && !INTERNAL.has(n)) : [];

  useEffect(() => {
    if (!usable.length || credId) return;
    const hint = inbox.data?.find((i) => i.requestId === requestId)?.credentialId;
    setCredId(usable.find((c) => c.credentialId === hint)?.credentialId ?? usable[0].credentialId);
  }, [usable, inbox.data, requestId, credId]);
  useEffect(() => { setPicked(new Set(offered)); }, [credId, offered.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  if (req.loading || held.loading) return <Page title="Request"><Spinner /></Page>;
  if (!r || !rule) return <Page title="Request">{req.error ? <ErrorNotice error={req.error} /> : null}</Page>;

  const v = r.verifier;
  const ord = r.order;
  const closed = ord && ['used_up', 'cancelled', 'expired'].includes(ord.state) ? ord : undefined;
  const closedText = closed && (closed.state === 'used_up'
    ? closed.orderType === 'medicine'
      ? { title: 'No medicine left on this prescription', detail: `All ${closed.quantityTotal ?? ''} of ${closed.title}${closed.doctorName ? ` from ${closed.doctorName}` : ''} has already been given. Please visit your doctor for a new prescription.` }
      : { title: 'This test is already done', detail: `The lab has issued your report for ${closed.title}. You'll find it under Lab reports in your wallet.` }
    : closed.state === 'cancelled'
      ? { title: 'Your doctor cancelled this order', detail: `${closed.title} can no longer be used. Please visit your doctor if you still need it.` }
      : { title: 'This prescription has expired', detail: `${closed.title} is past its validity date. Please visit your doctor for a new prescription.` });
  const licensed = v.licence.type === 'none' || v.licence.status === 'active';
  const open = r.status === 'pending';
  const approve = async () => {
    setBusy(true); setErr(null);
    try { setOut(await api.respondPresentationRequest({ requestId }, { credentialId: credId, disclose: [...picked] })); }
    catch (x) { setErr(x); } finally { setBusy(false); }
  };

  if (out) return (
    <Page title="Shared">
      <ResultBanner status={out.status === 'verified' ? 'verified' : 'failed'} title={out.status === 'verified' ? `${v.name} received it` : 'Not accepted'}
        detail={out.status === 'verified' ? 'They saw only the fields you approved. Your proof was checked on Sethu.' : out.errorCode} />
      <Row><Button onClick={() => nav('/')}>Back to wallet</Button></Row>
    </Page>
  );

  return (
    <Page title={rule.label} subtitle="Check who is asking before you approve.">
      {err ? <ErrorNotice error={err} /> : null}
      {closedText && <ResultBanner tone="bad" title={closedText.title} detail={closedText.detail} />}
      {!open && !closedText && <ResultBanner status={r.status} detail="This request is closed." />}
      {ord && !closed && (
        <Card title="About this order">
          <KeyValue items={[
            { label: ord.orderType === 'medicine' ? 'Medicine' : 'Tests', value: ord.title },
            ...(ord.doctorName ? [{ label: 'Prescribed by', value: ord.doctorName }] : []),
            ...(ord.quantityTotal != null ? [{ label: 'Left on this prescription', value: `${ord.quantityLeft} of ${ord.quantityTotal}` }] : []),
          ]} />
        </Card>
      )}
      <Card title="Who is asking">
        <KeyValue items={[
          { label: 'Name', value: v.name },
          { label: 'Role', value: humanize(v.role) },
          { label: 'Licence', value: v.licence.type === 'none' ? 'Not needed' : <><StatusBadge status={v.licence.status} /> {v.licence.type}</> },
        ]} />
        {!licensed && <ResultBanner tone="bad" title="Do not share" detail={`Their ${v.licence.type} licence is ${v.licence.status}. MediTrust will refuse this request.`} />}
      </Card>
      {licensed && open && !closed && (
        <>
          <Card title="Which credential">
            {!usable.length ? <p>{ord ? 'This order is no longer in your wallet as usable. Please visit your doctor for a new one.' : 'You have no active credential this request accepts.'}</p> : (
              <div className="mt-stack">
                {usable.map((c) => (
                  <label key={c.credentialId} className="mt-list-item">
                    <input type="radio" name="cred" checked={credId === c.credentialId} onChange={() => setCredId(c.credentialId)} />
                    <span><strong>{titleOf(c)}</strong><div className="mt-hint">{c.issuerName}</div></span>
                  </label>
                ))}
              </div>
            )}
          </Card>
          {cred && (
            <Card title="What they will see">
              <div className="mt-stack">
                {offered.filter((n) => n !== 'report_sha256').map((n) => (
                  <label key={n} className="mt-list-item">
                    <input type="checkbox" checked={picked.has(n)} onChange={(e) => {
                      const s = new Set(picked);
                      // The PDF goes as one item: its file reference and its fingerprint travel together.
                      const names = n === 'report_ref' ? ['report_ref', 'report_sha256'].filter((x) => offered.includes(x)) : [n];
                      names.forEach((x) => (e.target.checked ? s.add(x) : s.delete(x)));
                      setPicked(s);
                    }} />
                    {n === 'report_ref'
                      ? <span><strong>Lab report PDF</strong><div className="mt-hint">The doctor can open the report file. It stays encrypted for everyone else.</div></span>
                      : <span><strong>{humanize(n)}</strong><div className="mt-hint">{String(Array.isArray(cred.claims[n]) ? (cred.claims[n] as unknown[]).join(', ') : cred.claims[n])}</div></span>}
                  </label>
                ))}
                {!!hidden.length && <p className="mt-hint">Stays hidden: {hidden.map(humanize).join(', ')}.</p>}
                <Row>
                  <Button loading={busy} disabled={!picked.size} onClick={() => void approve()}>Approve and share</Button>
                  <Button variant="ghost" onClick={() => nav('/inbox')}>Not now</Button>
                </Row>
              </div>
            </Card>
          )}
        </>
      )}
    </Page>
  );
}
