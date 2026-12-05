'use client';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Alert, Breadcrumbs, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Tooltip,
  MenuItem, Stack, TextField, ThemeProvider, createTheme,
} from '@mui/material';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, Moon, Sun } from 'lucide-react';
import Audits from './audits';
import Equipment from './equipment';
import Records from './records';
import { Brand, MobileSidebar, Sidebar, usePreference } from './sidebar';
import { canVisit, menuForPath, navigation } from './navigation';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';

const transitions: Record<string, string[]> = {
  available: ['assigned', 'maintenance', 'retired'], assigned: ['available', 'maintenance'],
  maintenance: ['available', 'retired'], retired: ['disposed'], disposed: [],
};
type User = { email: string; role: string; permissions: string[] };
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

const loadInventory = () => Promise.all([api<Asset[]>('assets'), api<Count[]>('dashboard')]);

export default function Workspace() {
  const [user, setUser] = useState<User | null>();
  const path = usePathname();
  const menu = menuForPath(path);
  const group = navigation.find(item => item.id === (menu?.parentId ?? menu?.id));
  const [mode, setMode] = usePreference('layaasset.theme', 'light', ['light', 'dark'] as const);
  const [sidebar, setSidebar] = usePreference('layaasset.sidebar', 'expanded', ['expanded', 'compact'] as const);
  const theme = useMemo(() => createTheme({
    palette: { mode, primary: { main: '#2563EB' }, secondary: { main: '#7C3AED' },
      info: { main: '#06B6D4' }, background: { default: mode === 'dark' ? '#0F172A' : '#F8FAFC' } },
    typography: { fontFamily: 'Inter, system-ui, sans-serif', button: { textTransform: 'none', fontWeight: 650 } },
    shape: { borderRadius: 8 },
  }), [mode]);
  const permission = (key: string) => user?.permissions.includes(key) ?? false;
  const writable = permission('assets.write');
  const allowed = Boolean(menu && user && canVisit(menu, user.permissions));
  const screen = allowed ? menu?.screen : undefined;
  const section = screen === 'dashboard' ? 'Overview' : menu?.label ?? 'Workspace';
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
    const [nextAssets, nextCounts] = await loadInventory();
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
    if (!user?.permissions.includes('assets.read') || (screen !== 'assets' && screen !== 'dashboard')) return;
    let active = true;
    loadInventory().then(([nextAssets, nextCounts]) => {
      if (active) { setAssets(nextAssets); setCounts(nextCounts); }
    }).catch(cause => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [user, screen]);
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
  const statusFilter: Record<string, string> = { 'Retired Assets': 'retired', 'Asset Check-in': 'assigned', 'Asset Check-out': 'available' };
  const visibleAssets = assets.filter(asset => (!statusFilter[section] || asset.status === statusFilter[section]) && [asset.tag, asset.name, asset.category, asset.location]
    .some(value => value?.toLowerCase().includes(search.trim().toLowerCase())));

  return <ThemeProvider theme={theme}>{user === undefined ?
    <div className="login-page" data-theme={mode}><CircularProgress aria-label="Loading LayaAsset" /></div> : !user ?
    <main className="login-page" data-theme={mode}><form className="login panel" onSubmit={event => submit(event, async fields => {
      setUser(await api<User>('auth/login', fields));
    })}>
      <Brand /><h1>Sign in</h1><p>Access your organization’s asset inventory.</p>{errorBanner}
      <TextField autoComplete="username" label="Email address" name="email" type="email" required />
      <TextField autoComplete="current-password" label="Password" name="password" type="password" required />
      <Button variant="contained" type="submit" disabled={busy}>Sign in</Button>
    </form></main> :
    <div className={'workspace' + (sidebar === 'compact' ? ' workspace-compact' : '')} data-theme={mode}>
      <aside className="sidebar"><Sidebar current={menu} permissions={user.permissions} compact={sidebar === 'compact'}
        toggleCompact={() => setSidebar(sidebar === 'compact' ? 'expanded' : 'compact')} /></aside>
      <div className="content"><header className="topbar">
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <MobileSidebar current={menu} permissions={user.permissions} />
          <Breadcrumbs aria-label="Breadcrumb">
            {allowed && group && <Link href={group.path}>{group.label}</Link>}
            <span>{allowed && menu?.parentId ? menu.label : allowed ? '' : 'Workspace'}</span>
          </Breadcrumbs>
        </Stack>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}><span className="profile-email">{user.email}</span>
          {permission('features.read') && <Tooltip title="Notifications · Planned">
            <IconButton component={Link} href="/notifications" aria-label="Notifications · Planned"><Bell size={19} /></IconButton>
          </Tooltip>}
          <Tooltip title={mode === 'dark' ? 'Use light theme' : 'Use dark theme'}>
            <IconButton aria-label={mode === 'dark' ? 'Use light theme' : 'Use dark theme'}
              onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')}>{mode === 'dark' ? <Sun size={19} /> : <Moon size={19} />}</IconButton>
          </Tooltip>
          <Button onClick={async () => {
            try { await api('auth/logout', {}); setUser(null); setError(''); setAssets([]); setCounts([]); }
            catch (cause) { setError(cause instanceof Error ? cause.message : 'Sign out failed.'); }
          }}>Sign out</Button></Stack></header>
        {error && !screen && errorBanner}
        {!allowed ? <main className="main"><Alert severity="warning">You do not have permission to open this page.</Alert></main>
          : screen === 'status' ? <main className="main"><section className="panel audit-panel">
            <Stack spacing={2}><h1>{menu?.label}</h1><div><Chip label={menu?.status} color="info" variant="outlined" /></div>
              <p>This workspace is scheduled for a future release.</p></Stack>
          </section></main>
          : screen === 'equipment' ? <Equipment key={menu?.id} api={api} email={user.email} manage={permission('equipment.manage')} label={menu?.parentId ? section : 'My Requests'} />
          : screen === 'employees' || screen === 'invoices' ? <Records key={menu?.id} api={api} label={section} invoices={screen === 'invoices'} />
          : screen === 'audit' ? <Audits api={api} email={user.email} activeLabel={menu?.parentId ? menu.label : undefined} /> : <main className="main"><div className="intro"><div><h1>{section}</h1>
          <p>{screen === 'dashboard' ? 'Track inventory and assignment status.' : 'Register assets and manage their lifecycle.'}</p></div>
          {writable && <Button variant="contained" onClick={() => { setError(''); setCreating(true); }}>Add asset</Button>}
        </div>
        {!creating && !selected && errorBanner}
        {screen === 'dashboard' && <section className="cards" aria-label="Inventory totals">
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
          {writable && transitions[selected.status]?.length > 0 && <>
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
