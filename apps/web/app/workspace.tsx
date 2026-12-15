'use client';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Alert, Breadcrumbs, Button, IconButton, Tooltip, CircularProgress, CssBaseline, Dialog, DialogActions, DialogContent, DialogTitle, Tab, Tabs,
  MenuItem, Stack, TextField, ThemeProvider,
} from '@mui/material';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Eye, EyeOff, Mail, CirclePlus, ChevronRight, RefreshCw } from 'lucide-react';
import { mainEntry } from './main-menu';
import { icons } from './sidebar';
import PhaseTools, { LicenseUsage } from './phase-tools';
import { ProfileArea, AssetTools } from './profile-area';
import ModuleWorkspace from './module-workspace';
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
type User = { code?:string; email: string; role: string; permissions: string[] };
type History = { _id: string; previous?: string; status: string; reason: string; actor: string; createdAt: string };
class ApiError extends Error { constructor(readonly status: number, message: string) { super(message); } }

export async function request<T>(path: string, data?: object, company = '', site = ''): Promise<T> {
  const headers = { ...(company && { 'X-Laya-Company': encodeURIComponent(company) }), ...(site && { 'X-Laya-Site': encodeURIComponent(site) }) };
  const response = await fetch('/api/v1/' + path, data ? {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  } : { headers, cache: 'no-store' });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, result?.message ?? 'The service could not complete the request.');
  return result as T;
}

const loadInventory = (api: typeof request) => Promise.all([api<Asset[]>('assets'), api<Count[]>('dashboard')]);

export default function Workspace() {
  const [user, setUser] = useState<User | null>();
  const [error, setError] = useState('');
  const [company, setCompany] = useState('');
  const [site, setSite] = useState('');
  const [options, setOptions] = useState<{ company?: string; site?: string }[]>([]);
  const api = useCallback(<T,>(path: string, data?: object) => request<T>(path, data, company, site), [company, site]);
  useEffect(() => {
    if (!user?.permissions.includes('assets.read')) return;
    let active = true;
    request<typeof options>('context').then(value => { if (active) setOptions(value); }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [user]);
  const path = usePathname();
  const router = useRouter();
  const profileRoute=path.startsWith('/asset-management/') || path.startsWith('/a/');
  const entry = mainEntry(profileRoute ? '/asset-management' : path);
  const menu = entry ? entry.target : menuForPath(path);
  const PageIcon = icons[entry?.icon ?? 'Monitor'];
  const group = navigation.find(item => item.id === (menu?.parentId ?? menu?.id));
  const authTheme = useWorkspaceTheme();
  const { mode } = authTheme;
  const [sidebar, setSidebar] = usePreference('layaasset.sidebar.' + (user?.email ?? 'guest'), 'expanded', ['expanded', 'compact'] as const);
  const theme = useMemo(() => createLayaTheme(mode), [mode]);
  const permission = (key: string) => user?.permissions.includes(key) ?? false;
  const writable = permission('assets.write');
  const allowed = Boolean(user && (entry ? permission(entry.permission) : menu && canVisit(menu, user.permissions)));
  const screen = allowed ? menu?.screen : undefined;
  const section = entry?.label ?? (screen === 'dashboard' ? 'Overview' : menu?.label ?? 'Workspace');
  const [assets, setAssets] = useState<Asset[]>([]);
  const [counts, setCounts] = useState<Count[]>([]);
  const [showPassword, setShowPassword] = useState(false);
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
      setCompany(''); setSite(''); setOptions([]); setUser(null); setError(''); setAssets([]); setCounts([]); setInventoryLoaded(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign out failed.');
    }
  }

  const refresh = useCallback(async () => {
    const [nextAssets, nextCounts] = await loadInventory(api);
    setAssets(nextAssets);
    setCounts(nextCounts);
  }, [api]);
  useEffect(() => {
    request<User>('auth/me').then(account => { if(account.role==='platform-admin'||(account.code&&account.permissions.length===1)){window.location.replace('/enterprise');return;} setCompany(sessionStorage.getItem(account.email+'.company') ?? ''); setSite(sessionStorage.getItem(account.email+'.site') ?? ''); setUser(account); }).catch(cause => {
      setUser(null);
      if (!(cause instanceof ApiError && cause.status === 401)) setError('Unable to connect to LayaAsset.');
    });
  }, []);
  useEffect(() => {
    if (!user?.permissions.includes('assets.read') || (screen !== 'assets' && screen !== 'dashboard')) return;
    let active = true;
    loadInventory(api).then(([nextAssets, nextCounts]) => {
      if (active) { setAssets(nextAssets); setCounts(nextCounts); setInventoryLoaded(true); }
    }).catch(cause => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [user, screen, api]);
  useEffect(() => {
    if (!selected) return;
    let active = true;
    api<History[]>('assets/' + selected._id + '/history')
      .then(value => { if (active) setHistory(value); })
      .catch(cause => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [selected, api]);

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
    <main className="login-page" data-theme={mode}><Brand showVersion /><div className="login-art" aria-hidden="true" /><form className="login" onSubmit={event => submit(event, async fields => {
      const account=await api<User>('auth/login', fields);
      if(account.code||account.role==='platform-admin'){router.push('/enterprise');return;}
      setUser(account);
      setShowPassword(false);
    })}>
      <h1>Sign in</h1><p>Access your organization’s asset inventory.</p>{errorBanner}
      <label htmlFor="login-code">Organization code (if issued)</label>
        <TextField id="login-code" size="small" name="code" autoComplete="organization" />
        <label htmlFor="login-user">Username or email</label>
      <TextField size="small" id="login-user" autoComplete="username" name="email" required
        slotProps={{input: { endAdornment: <Mail size={16} /> }}} />
      <label htmlFor="login-password">Password</label>
      <TextField size="small" id="login-password" autoComplete="current-password" name="password" type={showPassword ? 'text' : 'password'} required
        slotProps={{input: { endAdornment: <IconButton edge="end" aria-label={showPassword ? 'Hide password' : 'Show password'}
          onClick={() => setShowPassword(value => !value)}>{showPassword ? <Eye size={16}/> : <EyeOff size={16}/>}</IconButton> }}} />
      <Button variant="contained" type="submit" disabled={busy}>Sign in</Button>
    </form><small>© {new Date().getFullYear()} LayaAsset</small></main> :
    <div className={'workspace' + (sidebar === 'compact' ? ' workspace-compact' : '')} data-theme={mode}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <aside className="sidebar"><Sidebar current={menu} permissions={user.permissions} compact={sidebar === 'compact'}
        toggleCompact={() => setSidebar(sidebar === 'compact' ? 'expanded' : 'compact')} /></aside>
      <div className="content"><header className="topbar">
        <MobileSidebar current={menu} permissions={user.permissions} />
        {permission('assets.read') && <div className="scope-selectors"><label><span>Company</span><select value={company} onChange={e => { sessionStorage.setItem(user.email+'.company',e.target.value); sessionStorage.removeItem(user.email+'.site'); setCompany(e.target.value); setSite(''); }}>
          <option value="">All companies</option>{Array.from(new Set(options.map(o=>o.company).filter(Boolean))).sort().map(v=><option key={v}>{v}</option>)}</select></label>
          <label><span>Site</span><select value={site} onChange={e=>{sessionStorage.setItem(user.email+'.site',e.target.value);setSite(e.target.value);}}><option value="">All sites</option>
          {Array.from(new Set(options.filter(o=>!company || o.company===company).map(o=>o.site).filter(Boolean))).sort().map(v=><option key={v}>{v}</option>)}</select></label></div>}
        <WorkspaceControls email={user.email} role={user.role} permissions={user.permissions} api={api}
          authTheme={authTheme} logout={logout} openAsset={asset=>router.push('/asset-management/'+encodeURIComponent(asset.assetId||asset._id))} /></header>
        <div id="main-content" tabIndex={-1}>
        {allowed && screen !== 'dashboard' && <Breadcrumbs className="page-trail" aria-label="Breadcrumb" separator={<ChevronRight size={13} />}>
          {permission('dashboard.read') && <Link href="/dashboard">Home</Link>}
          {!entry && group && menu?.parentId && <Link href={group.path}>{group.label}</Link>}
          {profileRoute && <Link href="/asset-management">Asset Management</Link>}
          <span>{path === '/asset-management/new' ? 'Add asset' : path === '/asset-management/settings' ? 'Settings' : profileRoute ? 'Asset profile' : section}</span>
        </Breadcrumbs>}{error && !screen && errorBanner}
        {!allowed ? <main className="main"><Alert severity="warning">You do not have permission to open this page.</Alert></main>
          : profileRoute || entry?.key === 'qr-barcode' ? <ProfileArea key={path+company+site} path={path} api={api} permissions={user.permissions} company={company} site={site} email={user.email}/>
          : entry && !entry.target ? <main className="main"><PageIcon aria-hidden="true"/><h1>{entry.label}</h1><p>Module planned for next phase</p></main>
          : entry && ['allocation','maintenance','approvals','reports'].includes(entry.key) ? <PhaseTools key={entry.key} entry={entry.key} title={entry.label} api={api} email={user.email} permissions={user.permissions}/>
          : entry?.key==='admin' ? <><Button component={Link} href="/asset-management/settings">Asset categories and label settings</Button><ModuleWorkspace route="system-system-health" title={section} api={api}/></>
          : screen === 'status' ? <ModuleWorkspace key={menu?.id} route={menu?.parentId ? menu.id : navigation.find(item => item.id === menu?.id)!.children[0].id}
            title={section} api={api} />
          : screen === 'equipment' ? <Equipment key={menu?.id} api={api} email={user.email} manage={permission('equipment.manage')} label={menu?.parentId ? section : 'My Requests'} />
          : screen === 'employees' || screen === 'invoices' ? <Records key={menu?.id} api={api} label={section} invoices={screen === 'invoices'} />
          : screen === 'audit' ? <Audits api={api} email={user.email} activeLabel={entry ? undefined : menu?.parentId ? menu.label : undefined} /> : <main className="main"><div className="intro"><div><h1>{section}</h1>
          </div>
          <div className="page-actions">
          {screen === 'dashboard' && <Tooltip title="Refresh inventory"><IconButton aria-label="Refresh inventory"
            onClick={() => refresh().catch(cause => setError(cause.message))}><RefreshCw size={16}/></IconButton></Tooltip>}
          {writable && entry?.key === 'asset-management' ? <Button startIcon={<CirclePlus size={16}/>} variant="contained" component={Link} href="/asset-management/new">Add asset</Button> : writable && <Button startIcon={<CirclePlus size={16} />} variant="contained" onClick={() => { setError(''); setCreating(true); }}>Add asset</Button>}</div>
        </div>
        {!creating && !selected && errorBanner}
        {screen === 'dashboard' && <Dashboard assets={assets} counts={counts} pending={pendingInventory} permissions={user.permissions} api={api} />}
        {screen === 'dashboard' && permission('features.read') && <LicenseUsage api={api}/>}
        {entry?.key==='asset-management' && <AssetTools api={api} writable={writable}/>}
        <Catalog api={api} company={company} site={site} assets={visibleAssets} pending={pendingInventory} search={search} setSearch={setSearch} open={openAsset} /></main>}</div>
        <footer className="workspace-footer">© {new Date().getFullYear()} LayaAsset <span>Enterprise IT Asset Management</span></footer>
      </div>
      <Dialog open={creating} onClose={() => { if (!busy) setCreating(false); }} fullWidth maxWidth="sm">
        <form onSubmit={event => submit(event, async fields => {
          await api('assets', Object.fromEntries(Object.entries(fields).filter(([, value]) => value.trim())));
          setCreating(false); await refresh(); setNotice('Asset added.');
        })}><DialogTitle>Add asset</DialogTitle><DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
          {errorBanner}<TextField name="name" label="Asset name" required /><TextField name="category" label="Category" required />
          <TextField name="company" label="Company" defaultValue={company}/><TextField name="site" label="Site" defaultValue={site}/><TextField name="location" label="Location" /><TextField name="serial" label="Serial number" />
        </Stack></DialogContent><DialogActions><Button disabled={busy} onClick={() => setCreating(false)}>Cancel</Button>
          <Button variant="contained" type="submit" disabled={busy}>Save asset</Button></DialogActions></form>
      </Dialog>
      <DetailDrawer open={Boolean(selected)} close={() => { if (!busy) setSelected(null); }} label="Asset details">
        {selected && <form onSubmit={event => submit(event, async fields => {
          await api('assets/' + selected._id + '/transition', { ...fields, status: target, expected: selected.status });
          setSelected(null); await refresh(); setNotice('Asset status updated.');
        })}><DialogTitle>{selected.name}</DialogTitle><Button component={Link} href={'/asset-management/'+encodeURIComponent(selected.assetId||selected._id)}>Open full profile</Button><DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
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
