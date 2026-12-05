'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Alert, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  MenuItem, Stack, TextField, ThemeProvider, createTheme,
} from '@mui/material';
import Audits from './audits';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';

const theme = createTheme({ palette: { primary: { main: '#2563eb' }, secondary: { main: '#7c3aed' } },
  typography: { fontFamily: 'Inter, system-ui, sans-serif', button: { textTransform: 'none', fontWeight: 650 } },
  shape: { borderRadius: 8 } });
const transitions: Record<string, string[]> = {
  available: ['assigned', 'maintenance', 'retired'], assigned: ['available', 'maintenance'],
  maintenance: ['available', 'retired'], retired: ['disposed'], disposed: [],
};
type User = { email: string; role: string };
type Asset = { _id: string; tag: string; name: string; category: string; location?: string; status: string; assignee?: string };
type Count = { _id: string; count: number };
type History = { _id: string; previous?: string; status: string; reason: string; actor: string; createdAt: string };
class ApiError extends Error { constructor(readonly status: number, message: string) { super(message); } }

async function api<T>(path: string, data?: object): Promise<T> {
  const response = await fetch('/api/v1/' + path, data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  } : { cache: 'no-store' });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, result?.message ?? 'The service could not complete the request.');
  return result as T;
}

function Brand() {
  return <div className="brand"><img src="/branding/logo-icon.svg" alt="" width="35" height="35" />LayaAsset</div>;
}

export default function Page() {
  const [user, setUser] = useState<User | null>();
  const [section, setSection] = useState('Overview');
  const [assets, setAssets] = useState<Asset[]>([]);
  const [counts, setCounts] = useState<Count[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<Asset | null>(null);
  const [history, setHistory] = useState<History[] | null>(null);
  const [target, setTarget] = useState('');
  const [search, setSearch] = useState('');

  const refresh = useCallback(async () => {
    const [nextAssets, nextCounts] = await Promise.all([api<Asset[]>('assets'), api<Count[]>('dashboard')]);
    setAssets(nextAssets);
    setCounts(nextCounts);
  }, []);
  useEffect(() => {
    api<User>('auth/me').then(setUser).catch(cause => {
      setUser(null);
      if (!(cause instanceof ApiError && cause.status === 401)) setError('Unable to connect to LayaAsset.');
    });
  }, []);
  useEffect(() => {
    if (user) void refresh().catch(cause => setError(cause.message));
  }, [user, refresh]);
  useEffect(() => {
    if (!selected) return;
    let active = true;
    api<History[]>('assets/' + selected._id + '/history')
      .then(value => { if (active) setHistory(value); })
      .catch(cause => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [selected]);

  async function submit(event: FormEvent<HTMLFormElement>, action: (fields: Record<string, string>) => Promise<void>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    const fields = Object.fromEntries(Array.from(new FormData(event.currentTarget), ([key, value]) => [key, String(value)]));
    try { await action(fields); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'The operation failed.'); }
    finally { setBusy(false); }
  }

  const columns: GridColDef<Asset>[] = [
    { field: 'tag', headerName: 'Asset tag', minWidth: 120 },
    { field: 'name', headerName: 'Asset name', flex: 1, minWidth: 150 },
    { field: 'category', headerName: 'Category', flex: 1, minWidth: 125 },
    { field: 'location', headerName: 'Location', flex: 1, minWidth: 120 },
    { field: 'status', headerName: 'Status', minWidth: 130, renderCell: ({ row }) =>
      <Chip size="small" label={row.status} color={row.status === 'available' ? 'success' : 'default'} /> },
    { field: 'details', headerName: 'Details', sortable: false, filterable: false, renderCell: ({ row }) =>
      <Button size="small" onClick={() => { setHistory(null); setTarget(''); setError(''); setSelected(row); }}>View</Button> },
  ];
  const errorBanner = error && <Alert severity="error">{error}</Alert>;
  const visibleAssets = assets.filter(asset => [asset.tag, asset.name, asset.category, asset.location]
    .some(value => value?.toLowerCase().includes(search.trim().toLowerCase())));

  return <ThemeProvider theme={theme}>{user === undefined ?
    <div className="login-page"><CircularProgress aria-label="Loading LayaAsset" /></div> : !user ?
    <main className="login-page"><form className="login panel" onSubmit={event => submit(event, async fields => {
      setUser(await api<User>('auth/login', fields));
    })}>
      <Brand /><h1>Sign in</h1><p>Access your organization’s asset inventory.</p>{errorBanner}
      <TextField autoComplete="username" label="Email address" name="email" type="email" required />
      <TextField autoComplete="current-password" label="Password" name="password" type="password" required />
      <Button variant="contained" type="submit" disabled={busy}>Sign in</Button>
    </form></main> :
    <div className="workspace">
      <aside className="sidebar"><Brand /><p className="nav-title">Workspace</p>
        {['Overview', 'Assets', ...(user.role === 'admin' ? ['Asset Audit'] : [])].map(item => <button key={item} className="nav-item"
          aria-current={item === section ? 'page' : undefined} onClick={() => setSection(item)}>{item}</button>)}
      </aside>
      <div className="content"><header className="topbar"><span>IT asset management</span>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}><span>{user.email}</span>
          <Button onClick={async () => {
            try { await api('auth/logout', {}); setUser(null); setSection('Overview'); setError(''); setAssets([]); setCounts([]); }
            catch (cause) { setError(cause instanceof Error ? cause.message : 'Sign out failed.'); }
          }}>Sign out</Button></Stack></header>
        {section === 'Asset Audit' && user.role === 'admin' ? <Audits api={api} email={user.email} /> : <main className="main"><div className="intro"><div><h1>{section}</h1>
          <p>{section === 'Overview' ? 'Track inventory and assignment status.' : 'Register assets and manage their lifecycle.'}</p></div>
          {user.role === 'admin' && <Button variant="contained" onClick={() => { setError(''); setCreating(true); }}>Add asset</Button>}
        </div>
        {!creating && !selected && errorBanner}
        {section === 'Overview' && <section className="cards" aria-label="Inventory totals">
          {['Total', 'Available', 'Assigned', 'Maintenance', 'Retired'].map(label => <div className="card" key={label}>
            <span>{label}</span><strong>{label === 'Total' ? counts.reduce((sum, item) => sum + item.count, 0) :
              counts.find(item => item._id === label.toLowerCase())?.count ?? 0}</strong></div>)}
        </section>}
        <section className="panel"><div className="panel-header"><h2>Asset inventory</h2>
          <TextField size="small" label="Search assets" value={search} onChange={event => setSearch(event.target.value)} /></div>
          <div style={{ height: 480 }}><DataGrid rows={visibleAssets} columns={columns} getRowId={row => row._id}
            disableRowSelectionOnClick pageSizeOptions={[10, 25, 50]} initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
            localeText={{ noRowsLabel: 'No assets found' }} sx={{ border: 0 }} /></div>
        </section></main>}
      </div>
      <Dialog open={creating} onClose={() => { if (!busy) setCreating(false); }} fullWidth maxWidth="sm">
        <form onSubmit={event => submit(event, async fields => {
          await api('assets', Object.fromEntries(Object.entries(fields).filter(([, value]) => value.trim())));
          setCreating(false); await refresh();
        })}><DialogTitle>Add asset</DialogTitle><DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
          {errorBanner}<TextField name="name" label="Asset name" required /><TextField name="category" label="Category" required />
          <TextField name="location" label="Location" /><TextField name="serial" label="Serial number" />
        </Stack></DialogContent><DialogActions><Button disabled={busy} onClick={() => setCreating(false)}>Cancel</Button>
          <Button variant="contained" type="submit" disabled={busy}>Save asset</Button></DialogActions></form>
      </Dialog>
      <Dialog open={Boolean(selected)} onClose={() => { if (!busy) setSelected(null); }} fullWidth maxWidth="sm">
        {selected && <form onSubmit={event => submit(event, async fields => {
          await api('assets/' + selected._id + '/transition', { ...fields, status: target, expected: selected.status });
          setSelected(null); await refresh();
        })}><DialogTitle>{selected.name}</DialogTitle><DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
          {errorBanner}<p>{selected.tag} · {selected.status}{selected.assignee && ' · ' + selected.assignee}</p>
          <h2>History</h2>
          {history === null ? <p>Loading history…</p> : history.length === 0 ? <p>No activity recorded.</p> :
            history.map(item => <p key={item._id}>{item.status} · {item.reason} · {item.actor} · {new Date(item.createdAt).toLocaleString()}</p>)}
          {user.role === 'admin' && transitions[selected.status]?.length > 0 && <>
            <TextField select label="New status" value={target} onChange={event => setTarget(event.target.value)}>
              {transitions[selected.status].map(status => <MenuItem key={status} value={status}>{status}</MenuItem>)}
            </TextField>
            {target === 'assigned' && <TextField name="assignee" label="Assignee email" type="email" required />}
            {target && <TextField name="reason" label="Reason" required />}
          </>}
        </Stack></DialogContent><DialogActions><Button disabled={busy} onClick={() => setSelected(null)}>Close</Button>
          {target && <Button variant="contained" type="submit" disabled={busy}>Update status</Button>}</DialogActions></form>}
      </Dialog>
    </div>}</ThemeProvider>;
}
