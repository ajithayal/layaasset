'use client';
import { Feedback } from './interaction';

import { navigation } from './navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert, Button, Chip, CircularProgress, MenuItem, Stack, Tab, Tabs, TextField } from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';

const views = ['Audit Schedules', 'My Audits', 'Scan & Verify', 'Audit Discrepancies',
  'Corrective Actions', 'Audit History', 'Audit Reports'] as const;
type View = typeof views[number];
type Summary = { _id: string; name: string; location?: string; scheduledFor: string; auditor: string; completedAt?: string };
type Row = {
  tag: string; name: string; serial?: string; location?: string; assignee?: string;
  result: string; condition?: string; observedSerial?: string; observedLocation?: string;
  observedAssignee?: string; note?: string; checkedBy?: string; checkedAt?: string;
  correction?: string; approvedBy?: string; approvedAt?: string;
};
type Audit = Summary & { rows: Row[] };
type Api = <T>(path: string, data?: object) => Promise<T>;
function fields(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return Object.fromEntries(Array.from(new FormData(event.currentTarget), ([key, value]) => [key, String(value).trim()])
    .filter(([, value]) => value));
}

function exportAudit(audit: Audit) {
  const columns = ['tag', 'name', 'serial', 'location', 'assignee', 'result', 'condition', 'observedSerial',
    'observedLocation', 'observedAssignee', 'note', 'checkedBy', 'checkedAt', 'correction', 'approvedBy', 'approvedAt'] as const;
  const quote = (value: string) => {
    const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const csv = [columns.join(','), ...audit.rows.map(row => columns.map(key => quote(row[key] ?? '')).join(','))].join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'LayaAsset-audit-' + audit._id + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Audits({ api, email, activeLabel }: { api: Api; email: string; activeLabel?: string }) {
  const [items, setItems] = useState<Summary[]>([]);
  const view = views.find(item => item === activeLabel) ?? 'Audit Schedules';
  function setView(next: View) {
    const menu = navigation.find(group => group.id === 'audits')?.children.find(item => item.label === next);
    if (menu) window.history.replaceState(null, '', menu.path);
  }
  const [audit, setAudit] = useState<Audit>();
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [selected, setSelected] = useState('');
  const [result, setResult] = useState('verified');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(true);
  const refresh = async () => setItems(await api<Summary[]>('audits'));
  useEffect(() => {
    let active = true;
    api<Summary[]>('audits').then(data => { if (active) setItems(data); })
      .catch(cause => { if (active) setError(cause.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [api]);

  async function run(action: () => Promise<void>, message?: string) {
    setBusy(true); setError(''); setNotice('');
    try { await action(); if (message) setNotice(message); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Audit action failed.'); }
    finally { setBusy(false); }
  }
  async function open(id: string) {
    setAudit(await api<Audit>('audits/' + id));
    setTag(''); setSelected(''); setResult('verified');
  }
  function submit(event: FormEvent<HTMLFormElement>, action: (data: Record<string, string>) => Promise<void>, message: string) {
    const data = fields(event);
    void run(() => action(data), message);
  }
  const shown = items.filter(item => (view !== 'My Audits' || item.auditor === email)
    && (!['Audit History', 'Audit Reports'].includes(view) || Boolean(item.completedAt))
    && [item.name, item.location, item.auditor].some(value => value?.toLowerCase().includes(query.trim().toLowerCase())));
  const rows = audit?.rows.filter(row => !['Audit Discrepancies', 'Corrective Actions'].includes(view)
    || (row.result === 'missing' || row.result === 'mismatch')) ?? [];
  const asset = audit?.rows.find(row => row.tag === selected);
  const auditColumns: GridColDef<Summary>[] = [
    { field: 'name', headerName: 'Audit', minWidth: 175, flex: 1 },
    { field: 'location', headerName: 'Location', minWidth: 130 },
    { field: 'scheduledFor', headerName: 'Scheduled date', minWidth: 145 },
    { field: 'auditor', headerName: 'Auditor', minWidth: 190, flex: 1 },
    { field: 'state', headerName: 'Status', width: 120, renderCell: ({ row }) =>
      <Chip size="small" label={row.completedAt ? 'Completed' : 'Open'} /> },
    { field: 'detail', headerName: 'Details', width: 100, sortable: false, renderCell: ({ row }) =>
      <Button disabled={busy} onClick={() => void run(() => open(row._id))}>Open</Button> },
  ];

  return <main className="main"><div className="intro"><div><h1>Asset Audit</h1>
    <p>Schedule physical checks, record findings, and review discrepancies.</p></div>
    <Button variant="contained" onClick={() => { setCreating(true); setAudit(undefined); setView('Audit Schedules'); }}>Schedule audit</Button>
  </div>
  <Stack spacing={2}>
    <Tabs value={view} variant="scrollable" scrollButtons="auto" aria-label="Asset Audit sections"
      onChange={(_, next: View) => { setView(next); setError(''); setNotice(''); setCreating(false);
        if (['Audit Schedules', 'My Audits', 'Audit History', 'Audit Reports'].includes(next)) setAudit(undefined);
      }}>
      {views.map(name => <Tab key={name} value={name} label={name} />)}
    </Tabs>
    {error && <Alert severity="error">{error}</Alert>}
    {notice && <Feedback message={notice} />}
    {busy && <CircularProgress size={24} aria-label="Loading audit" />}
    {creating ? <form className="panel audit-panel" onSubmit={event => submit(event, async data => {
      const created = await api<{ _id: string }>('audits', data); await refresh(); await open(created._id); setCreating(false);
    }, 'Audit scheduled.')}>
      <Stack spacing={2}><h2>Schedule physical audit</h2>
        <TextField name="name" label="Audit name" required />
        <TextField name="location" label="Exact inventory location (optional)" />
        <TextField name="scheduledFor" label="Scheduled date" type="date" required slotProps={{ inputLabel: { shrink: true } }} />
        <TextField name="auditor" label="Auditor email" type="email" defaultValue={email} required />
        <Stack direction="row" spacing={1}><Button variant="contained" type="submit" disabled={busy}>Save schedule</Button>
          <Button onClick={() => setCreating(false)}>Cancel</Button></Stack>
      </Stack>
    </form> : !audit ? <section className="panel"><div className="panel-header"><h2>{view}</h2>
      <TextField size="small" label="Search audits" value={query} onChange={event => setQuery(event.target.value)} />
      <Button disabled={busy} onClick={() => void run(refresh)}>Refresh</Button></div>
      <div style={{ height: 420 }}><DataGrid rows={shown} columns={auditColumns} getRowId={row => row._id}
        disableRowSelectionOnClick localeText={{ noRowsLabel: 'No audits match this view' }} sx={{ border: 0 }} /></div>
    </section> : <section className="panel audit-panel"><Stack spacing={2}>
      <div className="audit-actions"><Button onClick={() => setAudit(undefined)}>Back to audit list</Button>
        <Button onClick={() => exportAudit(audit)}>Export CSV</Button></div>
      <h2>{audit.name}</h2>
      <p>{audit.scheduledFor} · {audit.location || 'All locations'} · {audit.auditor}</p>
      <p>{audit.rows.filter(row => row.checkedAt).length} of {audit.rows.length} checked{audit.completedAt ? ' · Completed' : ''}</p>
      {!audit.completedAt && email === audit.auditor && !['Audit Discrepancies', 'Corrective Actions'].includes(view) &&
        <form onSubmit={event => {
          event.preventDefault();
          const scanned = audit.rows.find(row => row.tag.toLowerCase() === tag.trim().toLowerCase());
          if (!scanned) { setError('Asset tag is outside this audit.'); return; }
          setError(''); setSelected(scanned.tag); setResult('verified');
        }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <TextField label="Scan or enter asset tag" size="small" value={tag} onChange={event => setTag(event.target.value)} required />
            <Button type="submit" variant="outlined">Find asset</Button>
          </Stack>
        </form>}
      {asset && <Stack key={asset.tag} spacing={1}>
        <h2>{asset.tag} · {asset.name}</h2>
        <p>Expected serial {asset.serial || '—'} · location {asset.location || '—'} · assignee {asset.assignee || '—'}</p>
        <p>Finding: {asset.result}{asset.note ? ' · ' + asset.note : ''}</p>
        {asset.correction && <p>Correction: {asset.correction} · Approved by {asset.approvedBy}</p>}
        {!audit.completedAt && asset.result === 'pending' && email === audit.auditor &&
          <form onSubmit={event => submit(event, async data => {
            await api('audits/' + audit._id + '/finding', { ...data, tag: asset.tag, result }); await open(audit._id);
          }, 'Finding saved.')}>
            <Stack spacing={1}><TextField select label="Result" value={result} onChange={event => setResult(event.target.value)}>
              {['verified', 'missing', 'mismatch'].map(value => <MenuItem key={value} value={value}>{value}</MenuItem>)}
            </TextField>
            {result !== 'missing' && <>
              <TextField name="condition" label="Condition" required />
              <TextField name="observedSerial" label="Observed serial" defaultValue={asset.serial} />
              <TextField name="observedLocation" label="Observed location" defaultValue={asset.location} />
              <TextField name="observedAssignee" label="Observed assignee email" type="email" defaultValue={asset.assignee} />
            </>}
            <TextField name="note" label="Finding note" required={result !== 'verified'} />
            <Button type="submit" variant="contained" disabled={busy}>Record finding</Button></Stack>
          </form>}
        {!audit.completedAt && ['missing', 'mismatch'].includes(asset.result) && !asset.approvedAt &&
          (asset.checkedBy === email ? <p>A different administrator must approve the corrective action.</p> :
            <form onSubmit={event => submit(event, async data => {
              await api('audits/' + audit._id + '/correction', { ...data, tag: asset.tag }); await open(audit._id);
            }, 'Corrective action approved.')}>
              <Stack spacing={1}><TextField name="correction" label="Corrective action" required />
                <Button type="submit" variant="contained" disabled={busy}>Approve corrective action</Button></Stack>
            </form>)}
      </Stack>}
      <div className="audit-rows">{rows.length === 0 && <p>No discrepancies in this audit.</p>}
        {rows.map(row => <Button key={row.tag} onClick={() => { setSelected(row.tag); setResult('verified'); }}
          variant={row.tag === selected ? 'contained' : 'outlined'}>{row.tag} · {row.name} · {row.result}</Button>)}</div>
      {!audit.completedAt && <Button variant="contained" disabled={busy || audit.rows.some(row =>
        row.result === 'pending' || (row.result !== 'verified' && !row.approvedAt))}
        onClick={() => void run(async () => { await api('audits/' + audit._id + '/complete', {}); await open(audit._id); await refresh(); },
          'Audit completed.')}>Complete audit</Button>}
    </Stack></section>}
  </Stack></main>;
}
