'use client';
import { Feedback } from './interaction';

import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Alert, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Checkbox, MenuItem, Stack, TextField } from '@mui/material';

export type Api = <T>(path: string, data?: object) => Promise<T>;
type Request = {
  _id: string; kind: string; employee: string; manager: string; creator: string; stage: string; reason: string;
  previousTag?: string; reservedTag?: string; managerApprover?: string; requested: string[]; previousItems: string[];
  issued: string[]; returned: string[]; acknowledgedAt?: string; documentVersion?: number;
  events: { stage: string; actor: string; note?: string; at: string }[];
};
type Payload = { requests: Request[]; preparation: string[]; equipmentItems: string[] };
const stageLabel: Record<string, string> = {
  manager: 'Pending manager approval', it: 'Pending IT approval', approved: 'Approved',
  'awaiting-inventory': 'Awaiting inventory', reserved: 'Reserved', 'old-return': 'Old laptop inspection',
  acknowledgement: 'Awaiting employee acknowledgement', 'changes-requested': 'Changes requested',
  completed: 'Completed', rejected: 'Rejected', cancelled: 'Cancelled',
};
const closed = ['completed', 'rejected', 'cancelled', 'changes-requested'];
const kindLabel: Record<string, string> = { issue: 'Laptop issue', return: 'Laptop return', replacement: 'Laptop replacement' };

const stepByStage: Record<string, number> = {
  manager: 1, it: 2, approved: 3, 'awaiting-inventory': 3, reserved: 4, 'old-return': 5, acknowledgement: 6, completed: 7,
};

function WorkflowProgress({ record }: { record: Request }) {
  const steps = ['Request', 'Manager approval', 'IT approval', ...(record.kind === 'return' ? [] : ['Reservation']),
    record.kind === 'return' ? 'Return inspection' : 'Preparation', record.kind === 'issue' ? 'Handover' : 'Return',
    'Employee acknowledgement', 'Completed'];
  const stage = stepByStage[record.stage];
  const inspection = record.kind === 'return' && stage >= 3;
  const index = inspection ? Math.max(3, stage - 1) : stage;
  const responsible = record.stage === 'manager' ? record.manager : record.stage === 'acknowledgement' ? record.employee :
    stage >= 2 && stage < 7 ? 'IT administration' : null;
  return <>
    <ol className="workflow-stepper" aria-label="Equipment workflow progress">
      {steps.map((step, position) => <li key={step} aria-current={index === position ? 'step' : undefined}
        data-done={position < index || (record.stage === 'completed' && position === index)}>{step}</li>)}
    </ol>
    {responsible && <p className="muted">Next action · {responsible}</p>}
  </>;
}
export function readForm(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return new FormData(event.currentTarget);
}
export function nonempty(form: FormData): Record<string, string> {
  return Object.fromEntries(Array.from(form.entries(), ([key, value]) => [key, String(value).trim()]).filter(([, value]) => value));
}

export const EmbeddedPanel = createContext(false);
export function ModulePanel({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  const embedded = useContext(EmbeddedPanel);
  const Container = embedded ? 'section' : 'main';
  const Heading = embedded ? 'h2' : 'h1';
  return <Container className="main"><div className="intro"><div><Heading>{title}</Heading><p>{description}</p></div></div>{children}</Container>;
}

export default function Equipment({ api, email, manage, label, onChange }: { api: Api; email: string; manage: boolean; label: string; onChange?: () => void }) {
  const [payload, setPayload] = useState<Payload>();
  const [selected, setSelected] = useState('');
  const [kind, setKind] = useState(label === 'Laptop Return' ? 'return' : label === 'Laptop Replacement' ? 'replacement' : 'issue');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmation, setConfirmation] = useState<'acknowledge' | 'cancel'>();
  useEffect(() => {
    let active = true;
    api<Payload>('equipment/requests').then(value => { if (active) setPayload(value); })
      .catch(cause => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [api]);
  async function run(action: () => Promise<void>, message: string) {
    setBusy(true); setError(''); setNotice('');
    try { await action(); setPayload(await api<Payload>('equipment/requests')); setNotice(message); onChange?.(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Request failed'); }
    finally { setBusy(false); }
  }
  const record = payload?.requests.find(request => request._id === selected);
  const showCreate = label === 'Create Request' || /^Laptop /.test(label);
  const inQueue = (request: Request) => !closed.includes(request.stage);
  const requests = payload?.requests.filter(request => {
    if (label === 'My Requests') return request.employee === email || request.creator === email;
    if (label === 'Pending Approvals') return (request.stage === 'manager' && request.manager === email) ||
      (manage && request.stage === 'it' && request.managerApprover !== email);
    if (label === 'Approval History') return request.events.some(event => ['it', 'approved', 'rejected', 'changes-requested'].includes(event.stage));
    if (label === 'Rejected Requests') return request.stage === 'rejected';
    return !/^Laptop /.test(label) || kindLabel[request.kind].toLowerCase() === label.toLowerCase();
  }) ?? [];
  const action = (values: object, message = 'Request updated.') => {
    if (record) void run(async () => { await api('equipment/requests/' + record._id + '/action', values); }, message);
  };
  const allowDecision = record && email !== record.employee && email !== record.creator &&
     ((record.stage === 'manager' && email === record.manager) || (record.stage === 'it' && manage && record.managerApprover !== email));
  const items = payload?.equipmentItems.filter(item => item !== 'Laptop') ?? [];
  return <ModulePanel title={label} description="Track requests, approvals, preparation, and employee acknowledgement.">
    <Stack spacing={2}>
      {error && <Alert severity="error">{error}</Alert>}
      {notice && <Feedback message={notice} />}
      {!payload && !error && <CircularProgress size={24} aria-label="Loading equipment requests" />}
      {showCreate && <form className="panel audit-panel" onSubmit={event => {
        const form = readForm(event);
        void run(async () => {
          const created = await api<{ _id: string }>('equipment/requests', {
            kind, reason: String(form.get('reason')).trim(),
            ...(form.get('employee') ? { employee: form.get('employee') } : {}),
            items: form.getAll('requested'),
          });
          setSelected(created._id);
        }, 'Request submitted for manager approval.');
      }}><Stack spacing={2}>
        <h2>Submit an equipment request</h2>
        {label === 'Create Request' && <TextField select label="Request type" value={kind} onChange={event => setKind(event.target.value)}>
          {Object.entries(kindLabel).map(([key, value]) => <MenuItem key={key} value={key}>{value}</MenuItem>)}
        </TextField>}
        {manage && <TextField label="Employee email" name="employee" type="email" defaultValue={email} required />}
        <TextField label="Request reason" name="reason" required />
        {kind !== 'return' && <div className="audit-rows">{items.map(item =>
          <FormControlLabel key={item} label={item} control={<Checkbox name="requested" value={item} />} />)}</div>}
        <Button variant="contained" type="submit" disabled={busy}>Submit for approval</Button>
      </Stack></form>}
      <section className="panel audit-panel"><Stack spacing={2}><h2>Equipment requests</h2>
        {payload && !requests.length && <p>No requests in this view.</p>}
        <div className="audit-rows">{requests.map(item =>
          <Button key={item._id} variant={item._id === selected ? 'contained' : 'outlined'} onClick={() => setSelected(item._id)}>
            {kindLabel[item.kind]} · {item.employee} · {stageLabel[item.stage]}
          </Button>)}</div>
      </Stack></section>
      {record && <section className="panel audit-panel"><Stack spacing={2} key={record._id + record.stage}>
        <h2>{kindLabel[record.kind]} · {record.employee}</h2>
        <div><Chip label={stageLabel[record.stage]} color={record.stage === 'completed' ? 'success' : record.stage === 'rejected' ? 'error' : 'info'} variant="outlined" /></div><p>{record.reason}</p><WorkflowProgress record={record} />
                <div className="workflow-comparison">
          <div className="comparison-card"><h3>Previous laptop</h3><p>{record.previousTag || 'No previous asset recorded'}</p>
            <p className="muted">Returned accessories · {record.returned.join(', ') || 'None recorded'}</p></div>
          <div className="comparison-card"><h3>{record.kind === 'replacement' ? 'Replacement laptop' : 'Reserved laptop'}</h3>
            <p>{record.reservedTag || 'No reservation recorded'}</p><p className="muted">Issued accessories · {record.issued.join(', ') || 'None recorded'}</p></div>
        </div>
        {allowDecision && <form onSubmit={event => {
          const form = readForm(event);
          action({ action: form.get('decision'), note: form.get('note') });
        }}><Stack spacing={1}><TextField name="decision" label="Decision" select defaultValue="approve">
          <MenuItem value="approve">Approve</MenuItem><MenuItem value="reject">Reject</MenuItem>
          <MenuItem value="changes">Request changes</MenuItem>
        </TextField><TextField name="note" label="Decision comment" required />
        <Button type="submit" variant="contained" disabled={busy}>Record decision</Button></Stack></form>}
        {manage && record.kind !== 'return' && ['approved', 'awaiting-inventory'].includes(record.stage) &&
          <form onSubmit={event => action({ action: 'reserve', ...nonempty(readForm(event)) })}>
            <Stack spacing={1}><TextField name="tag" label="Available laptop tag (leave blank if none)" />
              <Button variant="contained" type="submit" disabled={busy}>Confirm inventory</Button></Stack>
          </form>}
        {manage && record.stage === 'reserved' && <form onSubmit={event => {
          const form = readForm(event);
          action({ action: 'prepare', checklist: payload?.preparation.map(item => ({ item, disposition: form.get(item) })),
            items: form.getAll('issued'), migrationConfirmed: form.has('migration') }, 'Preparation recorded.');
        }}><Stack spacing={1}><h2>Preparation checklist</h2>
          <div className="equipment-fields">{payload?.preparation.map(item => <TextField key={item} name={item} select label={item} defaultValue="pending">
            <MenuItem value="pending">Pending</MenuItem><MenuItem value="completed">Completed</MenuItem><MenuItem value="not-applicable">Not applicable</MenuItem>
          </TextField>)}</div>
          <h2>Accessories physically prepared for issue</h2><div className="audit-rows">{items.map(item =>
            <FormControlLabel key={item} label={item} control={<Checkbox name="issued" value={item} />} />)}</div>
          {record.kind === 'replacement' && <FormControlLabel label="Approved backup and migration handling completed" control={<Checkbox name="migration" />} />}
          <Button variant="contained" type="submit" disabled={busy}>Confirm preparation</Button></Stack>
        </form>}
        {manage && (record.stage === 'old-return' || (record.stage === 'approved' && record.kind === 'return')) &&
          <form onSubmit={event => {
            const form = readForm(event);
            const fields = nonempty(form);
            delete fields.previousItems;
            action({ action: 'return-check', ...fields, previousItems: form.getAll('previousItems') }, 'Return inspection recorded.');
          }}><Stack spacing={1}><h2>Return inspection</h2>
            <TextField name="oldTag" label="Verified asset tag" required /><TextField name="serial" label="Verified serial number" />
            <TextField name="condition" label="Physical condition" required />
            <TextField name="destination" label="Destination" select defaultValue="available">
              <MenuItem value="available">Available</MenuItem><MenuItem value="maintenance">Under maintenance</MenuItem><MenuItem value="retired">Retired</MenuItem>
            </TextField>
            <TextField name="note" label="Data handling and inspection notes" required />
            <div className="audit-rows">{record.previousItems.map(item =>
              <FormControlLabel key={item} label={'Returned ' + item} control={<Checkbox name="previousItems" value={item} />} />)}</div>
            <Button variant="contained" type="submit" disabled={busy}>Record inspection</Button>
          </Stack></form>}
        {record.stage === 'acknowledgement' && record.employee === email && <Button variant="contained"
          onClick={() => setConfirmation('acknowledge')} disabled={busy}>Acknowledge equipment</Button>}
        {inQueue(record) && (manage || record.employee === email || record.creator === email) &&
          <Button onClick={() => setConfirmation('cancel')} disabled={busy}>Cancel request</Button>}
        <p>Requested: {record.requested.join(', ') || 'None'} · Issued: {record.issued.join(', ') || 'None'} · Returned: {record.returned.join(', ') || 'None'}</p>
        {record.acknowledgedAt && <><p>LayaAsset document {record._id} · Version {record.documentVersion} · {new Date(record.acknowledgedAt).toLocaleString()}</p>
          <Button onClick={() => window.print()}>Print equipment record</Button></>}
        <h2>Approval and activity history</h2><ul className="timeline">{record.events.map((event, index) =>
          <li key={index}><strong>{stageLabel[event.stage]}</strong><time dateTime={event.at}>{event.actor} · {new Date(event.at).toLocaleString()}</time>{event.note && <p>{event.note}</p>}</li>)}</ul>
      </Stack></section>}
    </Stack>
    <Dialog open={Boolean(confirmation)} onClose={() => setConfirmation(undefined)} fullWidth maxWidth="xs">
      <DialogTitle>{confirmation === 'acknowledge' ? 'Confirm equipment acknowledgement' : 'Cancel equipment request?'}</DialogTitle>
      <DialogContent>{confirmation === 'acknowledge'
        ? 'Confirm that the equipment issue or return was completed. Your acknowledgement updates inventory.'
        : 'The request will close and any reserved laptop will become available.'}</DialogContent>
      <DialogActions><Button onClick={() => setConfirmation(undefined)}>Go back</Button>
        <Button variant="contained" onClick={() => {
          if (confirmation) action({ action: confirmation }, confirmation === 'acknowledge' ? 'Acknowledged and inventory updated.' : 'Request cancelled.');
          setConfirmation(undefined);
        }}>Confirm</Button></DialogActions>
    </Dialog>  </ModulePanel>;
}
