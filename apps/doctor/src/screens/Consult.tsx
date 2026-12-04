import { useState } from 'react';
import { decodeQr, type IssueOrderResult, type OrderDraftResult, type PatPayload, type PresentationRequest } from '@meditrust/shared';
import {
  AskPatient, Button, Card, ErrorNotice, KeyValue, Page, QrCode, ResultBanner, Row, Scanner, SelectField, TextAreaField, TextField,
  VerificationView, approveWithPasskey, PasskeySetup, useSession,
} from '@meditrust/ui';
import { api } from '../api';

const TEMPLATES = [
  { generic: 'Paracetamol', strength: '500 mg', form: 'tablet', dosage: '1 tablet every 6 hours if fever, max 4 a day', quantityTotal: 10, maxPerFill: 5, schedule: 'OTC' },
  { generic: 'Paracetamol', strength: '250 mg/5 ml', form: 'syrup', dosage: '5 ml every 6 hours if fever, max 4 doses a day', quantityTotal: 1, maxPerFill: 1, schedule: 'OTC' },
  { generic: 'Amoxicillin', strength: '500 mg', form: 'capsule', dosage: '1 capsule three times a day for 5 days', quantityTotal: 15, maxPerFill: 15, schedule: 'H1' },
  { generic: 'Codeine phosphate + Chlorpheniramine', strength: '10 mg + 4 mg/5 ml', form: 'syrup', dosage: '5 ml at night for 3 days', quantityTotal: 1, maxPerFill: 1, schedule: 'H1' },
  { generic: 'Metformin', strength: '500 mg', form: 'tablet', dosage: '1 tablet twice a day after food', quantityTotal: 60, maxPerFill: 30, schedule: 'H' },
];
const TESTS = ['CBC', 'HbA1c', 'Fasting blood sugar', 'Lipid profile', 'Liver function test', 'Kidney function test', 'Dengue NS1 antigen', 'Urine routine'];
const AGE = ['0-5', '6-12', '13-17', '18-59', '60+'];
const FORMS = ['tablet', 'capsule', 'syrup', 'injection', 'drops', 'ointment', 'inhaler', 'other'];

type Step = 'scan' | 'identity' | 'form' | 'review' | 'done';

export function Consult() {
  const { user } = useSession();
  const [step, setStep] = useState<Step>('scan');
  const [patientDid, setPatientDid] = useState('');
  const [identity, setIdentity] = useState<PresentationRequest | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<OrderDraftResult | null>(null);
  const [issued, setIssued] = useState<IssueOrderResult | null>(null);
  // form
  const [orderType, setOrderType] = useState<'medicine' | 'test'>('medicine');
  const [name, setName] = useState('');
  const [ageBand, setAgeBand] = useState('18-59');
  const [weight, setWeight] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [med, setMed] = useState({ ...TEMPLATES[0] });
  const [tests, setTests] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});

  const onScan = (text: string) => {
    setError(null);
    try {
      const d = decodeQr(text);
      if (d.kind !== 'pat') throw new Error('That is not a patient ID QR. Ask the patient to open My ID in their vault.');
      setPatientDid((d.payload as PatPayload).did);
      setStep('identity');
    } catch (e) { setError(e); }
  };

  const onIdentity = (r: PresentationRequest) => {
    setIdentity(r);
    const id = r.result?.identity;
    if (r.result?.pass && id) {
      setName(id.holderName);
      const band = r.result.disclosed.age_band;
      if (typeof band === 'string') setAgeBand(band);
    }
  };

  const review = async () => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Enter the patient’s name';
    const child = ageBand === '0-5' || ageBand === '6-12';
    const w = Number(weight);
    if (child && !(w > 0)) e.weight = 'Weight is required for children under 13';
    if (weight && !(w > 0 && w <= 300)) e.weight = 'Enter a weight in kg';
    if (orderType === 'medicine') {
      if (!med.generic.trim()) e.generic = 'Enter the medicine';
      if (!med.dosage.trim()) e.dosage = 'Enter how to take it';
      if (!(med.quantityTotal >= 1)) e.qty = 'Enter the total quantity';
      if (!(med.maxPerFill >= 1) || med.maxPerFill > med.quantityTotal) e.max = 'Must be between 1 and the total';
    } else if (!tests.length) e.tests = 'Choose at least one test';
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true); setError(null);
    try {
      setDraft(await api.createOrderDraft({
        patientDid, identityRequestId: identity!.requestId, orderType,
        patient: { name: name.trim(), ageBand: ageBand as never, ...(weight ? { weightKg: w } : {}) },
        ...(diagnosis.trim() ? { diagnosis: diagnosis.trim() } : {}),
        ...(orderType === 'medicine' ? { medicine: { ...med, form: med.form as never, schedule: med.schedule as never } } : { test: { tests, ...(notes.trim() ? { notes: notes.trim() } : {}) } }),
      }));
      setStep('review');
    } catch (err) { setError(err); } finally { setBusy(false); }
  };

  const approve = async () => {
    setBusy(true); setError(null);
    try {
      const assertion = await approveWithPasskey(draft!.webauthnOptions);
      setIssued(await api.issueOrder({ draftId: draft!.draftId, passkeyAssertion: assertion }));
      setStep('done');
    } catch (err) { setError(err); } finally { setBusy(false); }
  };

  const another = () => { setDraft(null); setIssued(null); setDiagnosis(''); setTests([]); setNotes(''); setStep('form'); };
  const restart = () => { setPatientDid(''); setIdentity(null); setName(''); setWeight(''); another(); setStep('scan'); };

  return (
    <Page title="New consultation" subtitle="Check the patient’s health ID, write the order, approve it with your passkey.">
      {!user.hasPasskey && (
        <Card title="Set up your passkey to sign orders">
          <p className="mt-hint">You skipped it at sign-in. Every prescription and test order is signed with it, so a copy can never be passed off as yours.</p>
          <PasskeySetup api={api} compact />
        </Card>
      )}
      {error ? <ErrorNotice error={error} /> : null}
      {step === 'scan' && <Card title="1 · Scan the patient’s ID QR"><Scanner onScan={onScan} label="Ask the patient to open My ID in their MediTrust vault" /></Card>}

      {step === 'identity' && !identity && <AskPatient api={api} purpose="patient-identity" patientDid={patientDid} onDone={onIdentity} onCancel={restart} />}
      {step === 'identity' && identity && (
        <>
          <VerificationView r={identity} title={identity.result?.pass ? 'Health ID verified' : 'Health ID not verified'} />
          {identity.result?.identity && (
            <Card title="Patient">
              <KeyValue items={[
                { label: 'Name', value: identity.result.identity.holderName },
                { label: 'Health ID', value: <span className="mt-mono">{identity.result.identity.healthId}</span> },
                ...Object.entries(identity.result.disclosed).filter(([k]) => ['age_band', 'year_of_birth', 'gender', 'blood_group'].includes(k)).map(([k, v]) => ({ label: k.replace(/_/g, ' '), value: String(v) })),
              ]} />
            </Card>
          )}
          <Row>
            {identity.result?.pass && <Button onClick={() => setStep('form')}>Write order</Button>}
            <Button variant="secondary" onClick={restart}>Start again</Button>
          </Row>
        </>
      )}

      {step === 'form' && (
        <Card title="2 · Order">
          <div className="mt-stack">
            <SelectField label="Order type" value={orderType} onChange={(e) => setOrderType(e.target.value as never)} options={[{ value: 'medicine', label: 'Medicine (prescription)' }, { value: 'test', label: 'Lab test' }]} />
            <div className="mt-grid-2">
              <TextField label="Patient name" value={name} onChange={(e) => setName(e.target.value)} error={errs.name} hint="Prefilled from the health ID; change it if treating a child of the card holder." />
              <SelectField label="Age band" value={ageBand} onChange={(e) => setAgeBand(e.target.value)} options={AGE.map((a) => ({ value: a, label: a }))} />
              <TextField label="Weight (kg)" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} error={errs.weight} />
            </div>
            <TextField label="Diagnosis (stays in the patient’s vault, never shared with pharmacy or lab)" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} />
            {orderType === 'medicine' ? (
              <>
                <SelectField label="Start from a template" value="" onChange={(e) => { const t = TEMPLATES[Number(e.target.value)]; if (t) setMed({ ...t }); }}
                  options={[{ value: '', label: 'Choose…' }, ...TEMPLATES.map((t, i) => ({ value: String(i), label: `${t.generic} ${t.strength} ${t.form}` }))]} />
                <div className="mt-grid-2">
                  <TextField label="Generic name" value={med.generic} onChange={(e) => setMed({ ...med, generic: e.target.value })} error={errs.generic} />
                  <TextField label="Strength" value={med.strength} onChange={(e) => setMed({ ...med, strength: e.target.value })} />
                  <SelectField label="Form" value={med.form} onChange={(e) => setMed({ ...med, form: e.target.value })} options={FORMS.map((f) => ({ value: f, label: f }))} />
                  <SelectField label="Schedule" value={med.schedule} onChange={(e) => setMed({ ...med, schedule: e.target.value })} options={['OTC', 'H', 'H1', 'X'].map((s) => ({ value: s, label: s }))} />
                  <TextField label="Total quantity" inputMode="numeric" value={String(med.quantityTotal)} onChange={(e) => setMed({ ...med, quantityTotal: Number(e.target.value.replace(/\D/g, '')) })} error={errs.qty} />
                  <TextField label="Max per pharmacy visit" inputMode="numeric" value={String(med.maxPerFill)} onChange={(e) => setMed({ ...med, maxPerFill: Number(e.target.value.replace(/\D/g, '')) })} error={errs.max} />
                </div>
                <TextField label="Dosage" value={med.dosage} onChange={(e) => setMed({ ...med, dosage: e.target.value })} error={errs.dosage} />
              </>
            ) : (
              <>
                <fieldset className="mt-stack" style={{ border: 0, padding: 0, margin: 0 }}>
                  <legend className="mt-label">Tests</legend>
                  <div className="mt-grid-2">
                    {TESTS.map((t) => (
                      <label key={t} className="mt-row">
                        <input type="checkbox" checked={tests.includes(t)} onChange={(e) => setTests(e.target.checked ? [...tests, t] : tests.filter((x) => x !== t))} /> {t}
                      </label>
                    ))}
                  </div>
                  {errs.tests && <span className="mt-error" role="alert">{errs.tests}</span>}
                </fieldset>
                <TextAreaField label="Notes for the lab" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </>
            )}
            <Row><Button loading={busy} onClick={() => void review()}>Review</Button><Button variant="ghost" onClick={restart}>Cancel</Button></Row>
          </div>
        </Card>
      )}

      {step === 'review' && draft && (
        <Card title="3 · Review and approve">
          <div className="mt-stack">
            <KeyValue items={draft.summary} />
            <ResultBanner tone="info" title={`Signing order ${draft.contentHashShort}`} detail="Your passkey signs this exact content. If anything changes after you approve, the order is rejected." />
            <Row>
              <Button loading={busy} onClick={() => void approve()}>Approve with passkey</Button>
              <Button variant="secondary" disabled={busy} onClick={() => setStep('form')}>Edit</Button>
            </Row>
          </div>
        </Card>
      )}

      {step === 'done' && issued && (
        <>
          <ResultBanner status="verified" title="Order issued" detail={`Signed from your DID and sent to the patient’s vault. Order ${issued.contentHash.slice(0, 8)}.`} />
          <Card title="Order QR — print or let the patient show it from the vault">
            <div className="mt-stack" style={{ alignItems: 'center' }}>
              <QrCode value={issued.verifyUrl} caption="Pharmacy or lab scans this. Anyone can check it is genuine — it shows no medical details." />
              <Row><Button variant="secondary" className="mt-no-print" onClick={() => window.print()}>Print slip</Button></Row>
            </div>
          </Card>
          <Row>
            <Button onClick={another}>Another order for this patient</Button>
            <Button variant="secondary" onClick={restart}>Next patient</Button>
          </Row>
        </>
      )}
    </Page>
  );
}
