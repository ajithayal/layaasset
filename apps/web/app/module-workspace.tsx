'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  Alert, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  MenuItem, Pagination, Stack, TextField,
} from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { ClipboardList, Layers3 } from 'lucide-react';
import { ModulePanel, type Api } from './equipment';
import { DetailDrawer, Feedback } from './interaction';

type Row = { _id: string; values: Record<string, string>; revision?: number; archived?: boolean; updatedBy?: string; updatedAt?: string };
type Field = { key: string; label: string; kind: string; required?: boolean; options?: string[] };
type View =
  | { kind: 'register'; definition: { title: string; fields: Field[]; draft?: boolean }; records: Row[]; total: number; filter?: Record<string, string>; partial?: boolean }
  | { kind: 'live'; description: string; records: Row[]; fields: string[] }
  | { kind: 'pending'; description: string; dependency: string; facts: string[] };

function fieldLabel(key: string) {
  return (key[0].toUpperCase() + key.slice(1)).replace(/([a-z])([A-Z])/g, '$1 $2');
}
export default function ModuleWorkspace({ route, title, api, onChange }: { route: string; title: string; api: Api; onChange?: () => void }) {
  const [view, setView] = useState<View>();
  const [selected, setSelected] = useState<Row>();
  const [edit, setEdit] = useState<Row | 'new'>();
  const [confirm, setConfirm] = useState<'archive' | 'restore'>();
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState('');
  const requested = page + ':' + archived + ':' + refresh;
  const path = 'modules/' + route;
  useEffect(() => {
    let current = true;
    api<View>(path + '?page=' + page + '&archived=' + (archived ? 1 : 0)).then(data => {
      if (current) { setView(data); setError(''); }
    }).catch(cause => { if (current) setError(cause.message); })
      .finally(() => { if (current) setLoaded(requested); });
    return () => { current = false; };
  }, [api, path, page, archived, requested]);

  async function mutate(action: string, record?: Row, values?: Record<string, string>) {
    setSaving(true); setError(''); setNotice('');
    try {
      await api(path, { action, id: record?._id, revision: record?.revision, values });
      setEdit(undefined); setSelected(undefined); setConfirm(undefined); setRefresh(value => value + 1);
      if (action === 'archive') setPage(0);
      onChange?.();
      setNotice(action === 'archive' ? 'Record archived.' : action === 'restore' ? 'Record restored.' : 'Record saved.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save the record'); }
    finally { setSaving(false); }
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(Array.from(new FormData(event.currentTarget), ([key, value]) => [key, String(value)]));
    void mutate(edit === 'new' ? 'create' : 'update', edit === 'new' ? undefined : edit, values);
  }
  if (!view) return <ModulePanel title={title} description="Workspace records and activity.">
    {error ? <Alert severity="error">{error}</Alert> : <CircularProgress aria-label="Loading workspace" />}
  </ModulePanel>;
  if (view.kind === 'pending') return <ModulePanel title={title} description={view.description}>
    <section className="panel audit-panel"><Stack spacing={2}>
      <div><Chip label="Planned" color="info" variant="outlined" /></div>
      <h2>Workspace requirements</h2><p>{view.dependency}</p><p className="muted">This workspace is scheduled for a future release.</p>
      <dl className="detail-facts">{view.facts.map(fact => <div key={fact}><dt>{fact}</dt><dd>Pending integration</dd></div>)}</dl>
    </Stack></section>
  </ModulePanel>;
  const definition = view.kind === 'register' ? view.definition : undefined;
  const fields = view.kind === 'register' ? view.definition.fields : view.fields.map(key => ({ key, label: fieldLabel(key) }));
  const term = search.trim().toLowerCase();
  const rows = view.records.filter(record => !term || Object.values(record.values).some(value => value.toLowerCase().includes(term)));
  const columns: GridColDef<Row>[] = fields.map(({ key, label }) => ({
    field: key, headerName: label, minWidth: 135, flex: 1,
    valueGetter: (_, row) => row.values[key] ?? '',
  }));
  columns.push({ field: 'view', headerName: 'Details', width: 105, sortable: false, disableExport: true,
    renderCell: ({ row }) => <Button onClick={() => { setError(''); setSelected(row); }}>View</Button> });
  const description = view.kind === 'live' ? view.description : definition?.draft ?
    'Save configuration drafts for review. Drafts are inactive.' : 'Manage scoped records, with change history and reversible archiving.';
  return <ModulePanel title={title} description={description}>
    <Stack spacing={2}>
      {error && !edit && !confirm && <Alert severity="error">{error}</Alert>}
      {notice && <Feedback message={notice} />}
      {definition?.draft && <Alert severity="info">Draft workspace. Do not enter passwords, keys, or tokens.</Alert>}
      {view.kind === 'register' && view.partial && !definition?.draft &&
        <Alert severity="info">Records are available. Related automation and operational workflows are still in development.</Alert>}
      <section className="panel">
        <div className="panel-header"><Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}><Layers3 size={19} />
          <div><h2>{definition?.title ?? 'Records'}</h2><p className="muted">
            {view.kind === 'register' ? view.total + (archived ? ' archived' : ' active') + ' records' : view.records.length + ' displayed records'}
          </p></div></Stack>
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <Button onClick={() => setRefresh(value => value + 1)}>Refresh</Button>
            {definition && <><Button onClick={() => { setArchived(value => !value); setPage(0); }}>
              {archived ? 'Show active' : 'Show archived'}</Button>
              {!archived && <Button variant="contained" onClick={() => { setError(''); setEdit('new'); }}>Add record</Button>}</>}
          </Stack>
        </div>
        <div className="catalog-filters"><TextField size="small" label={definition ? 'Search this page of records' : 'Search records'}
          value={search} onChange={event => setSearch(event.target.value)} /></div>
        <div className="data-grid-frame"><DataGrid rows={rows} columns={columns} getRowId={row => row._id} loading={loaded !== requested}
          showToolbar disableRowSelectionOnClick
          localeText={{ noRowsLabel: archived ? 'No archived records in this view' : 'No records in this view' }}
          hideFooterPagination={Boolean(definition)} /></div>
        {view.kind === 'register' && view.total > 25 && <div className="panel-header">
          <Pagination count={Math.ceil(view.total / 25)} page={page + 1} onChange={(_, next) => setPage(next - 1)}
            aria-label="Workspace record pages" /></div>}
      </section>
    </Stack>
    <DetailDrawer open={Boolean(selected)} close={() => { if (!saving) setSelected(undefined); }} label="Record details">
      {selected && <><DialogTitle>{Object.values(selected.values).find(Boolean) ?? 'Record details'}</DialogTitle>
        <DialogContent><dl className="detail-facts">{fields.map(({ key, label }) => <div key={key}>
          <dt>{label}</dt><dd>{selected.values[key] || '—'}</dd></div>)}</dl>
          {selected.updatedBy && <p className="dashboard-empty">Updated by {selected.updatedBy}</p>}</DialogContent>
        {definition && <DialogActions>
          {!selected.archived && <Button onClick={() => setEdit(selected)}>Edit record</Button>}
          <Button onClick={() => setConfirm(selected.archived ? 'restore' : 'archive')}>{selected.archived ? 'Restore' : 'Archive'}</Button>
        </DialogActions>}</>}
    </DetailDrawer>
    <Dialog open={Boolean(edit)} onClose={() => { if (!saving) setEdit(undefined); }} fullWidth maxWidth="sm">
      {edit && definition && <form onSubmit={save}><DialogTitle>{edit === 'new' ? 'Add record' : 'Edit record'}</DialogTitle>
        <DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          {definition.fields.map(field => {
            const locked = view.kind === 'register' ? view.filter?.[field.key] : undefined;
            const value = locked ?? (edit === 'new' ? '' : edit.values[field.key] ?? '');
            return <TextField key={field.key} name={field.key} label={field.label} required={field.required} disabled={Boolean(locked)}
              defaultValue={value} select={field.kind === 'enum'} multiline={field.key === 'notes'}
              type={['number', 'email', 'date'].includes(field.kind) ? field.kind : undefined}
              slotProps={{ inputLabel: field.kind === 'date' ? { shrink: true } : undefined }}>
              {field.options?.map(option => <MenuItem key={option} value={option}>{option}</MenuItem>)}
            </TextField>;
          })}
        </Stack></DialogContent>
        <DialogActions><Button disabled={saving} onClick={() => setEdit(undefined)}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={saving}>Save record</Button></DialogActions>
      </form>}
    </Dialog>
    <Dialog open={Boolean(confirm)} onClose={() => { if (!saving) setConfirm(undefined); }}>
      <DialogTitle>{confirm === 'restore' ? 'Restore record?' : 'Archive record?'}</DialogTitle>
      <DialogContent><Stack direction="row" spacing={1}><ClipboardList size={22} /><span>Record history will be preserved.</span></Stack>
        {error && <Alert severity="error">{error}</Alert>}</DialogContent>
      <DialogActions><Button disabled={saving} onClick={() => setConfirm(undefined)}>Cancel</Button>
        <Button variant="contained" disabled={saving} onClick={() => { if (confirm && selected) void mutate(confirm, selected); }}>Confirm</Button>
      </DialogActions>
    </Dialog>
  </ModulePanel>;
}
