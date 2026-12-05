'use client';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Alert, Breadcrumbs, Button, Chip, CircularProgress, CssBaseline, Dialog, DialogActions, DialogContent, DialogTitle, Tab, Tabs,
  MenuItem, Stack, TextField, ThemeProvider,
} from '@mui/material';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Layers3, PackageOpen } from 'lucide-react';
import Catalog, { AssetStatus, type Asset } from './catalog';
import { DetailDrawer, Feedback } from './interaction';
import Dashboard, { type Count } from './dashboard';
import { createLayaTheme } from './design-system';
import { WorkspaceControls, useWorkspaceTheme } from './workspace-controls';
import Audits from './audits';
import Equipment from './equipment';
import Records from './records';
import { Brand, MobileSidebar, Sidebar, usePreference } from './sidebar';
import { canVisit, menuForPath, navigation } from './navigation';

const transitions: Record<string, string[]> = {
  available: ['assigned', 'maintenance', 'retired'], assigned: ['available', 'maintenance'],
  maintenance: ['available', 'retired'], retired: ['disposed'], disposed: [],
};
type User = { email: string; role: string; permissions: string[] };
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
  const authTheme = useWorkspaceTheme();
  const { mode } = authTheme;
  const [sidebar, setSidebar] = usePreference('layaasset.sidebar', 'expanded', ['expanded', 'compact'] as const);
  const theme = useMemo(() => createLayaTheme(mode), [mode]);
  const permission = (key: string) => user?.permissions.includes(key) ?? false;
  const writable = permission('assets.write');
  const allowed = Boolean(menu && user && canVisit(menu, user.permissions));
  const screen = allowed ? menu?.screen : undefined;
  const section = screen === 'dashboard' ? 'Overview' : menu?.label ?? 'Workspace';
  const [assets, setAssets] = useState<Asset[]>([]);
  const [counts, setCounts] = useState<Count[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<Asset | null>(null);
  const [history, setHistory] = useState<History[] | null>(null);
  const [target, setTarget] = useState('');
  const [search, setSearch] = useState('');
  const [inventoryLoaded, setInventoryLoaded] = useState(false);
  const [detailTab, setDetailTab] = useState('overview');

  function openAsset(asset: Asset) {
    setHistory(null); setTarget(''); setError(''); setDetailTab('overview'); setSelected(asset);
  }

  async function logout() {
    try {
      await api('auth/logout', {});
      setUser(null); setError(''); setAssets([]); setCounts([]); setInventoryLoaded(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign out failed.');
    }
  }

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
      if (active) { setAssets(nextAssets); setCounts(nextCounts); setInventoryLoaded(true); }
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
    setNotice('');
    setError('');
    setBusy(true);
    const fields = Object.fromEntries(Array.from(new FormData(event.currentTarget), ([key, value]) => [key, String(value)]));
    try { await action(fields); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'The operation failed.'); }
    finally { setBusy(false); }
  }

  const errorBanner = error && <Alert severity="error">{error}</Alert>;
  const visibleAssets = section === 'Retired Assets' ? assets.filter(asset => asset.status === 'retired') : assets;
  const pendingInventory = !inventoryLoaded && !error;
  return <ThemeProvider theme={theme}><CssBaseline />{user === undefined ?
    <div className="login-page" data-theme={mode}><Stack spacing={2} sx={{ alignItems: 'center' }}><Brand /><CircularProgress aria-label="Loading LayaAsset" /></Stack></div> : !user ?
    <main className="login-page" data-theme={mode}><div className="login-art" aria-hidden="true"><Layers3 size={100} /></div><form className="login panel" onSubmit={event => submit(event, async fields => {
      setUser(await api<User>('auth/login', fields));
    })}>
      <Brand /><h1>Sign in</h1><p>Access your organization’s asset inventory.</p>{errorBanner}
      <TextField autoComplete="username" label="Email address" name="email" type="email" required />
      <TextField autoComplete="current-password" label="Password" name="password" type="password" required />
      <Button variant="contained" type="submit" disabled={busy}>Sign in</Button>
    </form></main> :
    <div className={'workspace' + (sidebar === 'compact' ? ' workspace-compact' : '')} data-theme={mode}>
      <a className="skip-link" href="#main-content">Skip to content</a>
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
        <WorkspaceControls email={user.email} permissions={user.permissions} api={api}
          authTheme={authTheme} logout={logout} openAsset={openAsset} /></header>
        <div id="main-content" tabIndex={-1}>{error && !screen && errorBanner}
        {!allowed ? <main className="main"><Alert severity="warning">You do not have permission to open this page.</Alert></main>
          : screen === 'status' ? <main className="main"><section className="panel audit-panel readiness-panel"><PackageOpen size={32} className="readiness-icon" />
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
        {screen === 'dashboard' && <Dashboard assets={assets} counts={counts} pending={pendingInventory} permissions={user.permissions} api={api} />}
        <Catalog assets={visibleAssets} pending={pendingInventory} search={search} setSearch={setSearch} open={openAsset} /></main>}</div>
      </div>
      <Dialog open={creating} onClose={() => { if (!busy) setCreating(false); }} fullWidth maxWidth="sm">
        <form onSubmit={event => submit(event, async fields => {
          await api('assets', Object.fromEntries(Object.entries(fields).filter(([, value]) => value.trim())));
          setCreating(false); await refresh(); setNotice('Asset added.');
        })}><DialogTitle>Add asset</DialogTitle><DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
          {errorBanner}<TextField name="name" label="Asset name" required /><TextField name="category" label="Category" required />
          <TextField name="location" label="Location" /><TextField name="serial" label="Serial number" />
        </Stack></DialogContent><DialogActions><Button disabled={busy} onClick={() => setCreating(false)}>Cancel</Button>
          <Button variant="contained" type="submit" disabled={busy}>Save asset</Button></DialogActions></form>
      </Dialog>
      <DetailDrawer open={Boolean(selected)} close={() => { if (!busy) setSelected(null); }} label="Asset details">
        {selected && <form onSubmit={event => submit(event, async fields => {
          await api('assets/' + selected._id + '/transition', { ...fields, status: target, expected: selected.status });
          setSelected(null); await refresh(); setNotice('Asset status updated.');
        })}><DialogTitle>{selected.name}</DialogTitle><DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
          {errorBanner}
          <Tabs value={detailTab} variant="scrollable" onChange={(_, value: string) => setDetailTab(value)} aria-label="Asset details">
            <Tab label="Overview" value="overview" /><Tab label="Assignment" value="assignment" /><Tab label="History" value="history" />
          </Tabs>
          {detailTab === 'overview' && <dl className="detail-facts">
            <div><dt>Asset tag</dt><dd>{selected.tag}</dd></div><div><dt>Status</dt><dd><AssetStatus asset={selected} /></dd></div>
            <div><dt>Category</dt><dd>{selected.category}</dd></div><div><dt>Serial number</dt><dd>{selected.serial || '—'}</dd></div>
            <div><dt>Location</dt><dd>{selected.location || '—'}</dd></div>
          </dl>}
          {detailTab === 'assignment' && <p>{selected.assignee ? 'Assigned to ' + selected.assignee : 'No employee assigned.'}</p>}
          {detailTab === 'history' && (history === null ? <p>Loading history…</p> : history.length === 0 ? <p>No activity recorded.</p> :
            <ul className="timeline">{history.map((item, index) => <li key={index}>
              <strong>{item.status} · {item.reason}</strong><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()} · {item.actor}</time>
            </li>)}</ul>)}          {writable && transitions[selected.status]?.length > 0 && <>
            <TextField select label="New status" value={target} onChange={event => setTarget(event.target.value)}>
              {transitions[selected.status].map(status => <MenuItem key={status} value={status}>{status}</MenuItem>)}
            </TextField>
            {target === 'assigned' && <TextField name="assignee" label="Assignee email" type="email" required />}
            {target && <TextField name="reason" label="Reason" required />}
          </>}
        </Stack></DialogContent><DialogActions><Button disabled={busy} onClick={() => setSelected(null)}>Close</Button>
          {target && <Button variant="contained" type="submit" disabled={busy}>Update status</Button>}</DialogActions></form>}
      </DetailDrawer>
      {notice && <Feedback message={notice} />}
    </div>}</ThemeProvider>;
}
