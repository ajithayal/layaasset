'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import {
  Alert, Avatar, Button, Dialog, DialogContent, DialogTitle, IconButton, List, ListItemButton, ListItemText,
  Menu, MenuItem, TextField, Tooltip,
} from '@mui/material';
import Link from 'next/link';
import { Bell, ChartPie, Command, Maximize, Monitor, Moon, QrCode, Search, Sun, Users } from 'lucide-react';
import { type Asset } from './catalog';
import type { Api } from './equipment';
import { usePreference } from './sidebar';

const themeOptions = ['system', 'light', 'dark'] as const;
const animationQuery = '(prefers-color-scheme: dark)';
function watchSystemTheme(callback: () => void) {
  const media = window.matchMedia(animationQuery);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}
export function useWorkspaceTheme() {
  const [preference, setPreference] = usePreference('layaasset.theme', 'system', themeOptions);
  const systemDark = useSyncExternalStore(watchSystemTheme, () => window.matchMedia(animationQuery).matches, () => false);
  return { preference, setPreference, mode: preference === 'system' ? (systemDark ? 'dark' : 'light') : preference } as const;
}

export function WorkspaceControls({ email, role, permissions, authTheme, logout, api, openAsset }: {
  email: string; role: string; permissions: string[]; authTheme: ReturnType<typeof useWorkspaceTheme>;
  logout: () => Promise<void>; api: Api; openAsset: (asset: Asset) => void;
}) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement>();
  const [profile, setProfile] = useState<HTMLElement>();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [people,setPeople] = useState<{_id:string;name:string;email:string}[]>([]);
  const [assets, setAssets] = useState<Asset[]>();
  const [searchError, setSearchError] = useState('');
  const Icon = authTheme.preference === 'system' ? Monitor : authTheme.mode === 'dark' ? Moon : Sun;
  const showSearch = useCallback(async () => {
    setSearchOpen(true); setQuery(''); setAssets(undefined); setSearchError('');
    try {setPeople(permissions.includes('equipment.manage')?await api<typeof people>('employees'):[]);}
    catch (cause) { setSearchError(cause instanceof Error ? cause.message : 'Unable to search inventory'); }
  }, [api, permissions]);
  useEffect(()=>{
    if(!searchOpen || !query.trim())return;
    let active=true;const timer=setTimeout(()=>api<{rows:Asset[]}>('profile/assets?q='+encodeURIComponent(query.trim())).then(r=>{if(active){setAssets(r.rows);setSearchError('');}}).catch(e=>{if(active)setSearchError(e.message);}),180);
    return ()=>{active=false;clearTimeout(timer);};
  },[query,api,searchOpen]);
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && permissions.includes('assets.read')) {
        event.preventDefault();
        if (!searchOpen) void showSearch();
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [permissions, searchOpen, showSearch]);
  const results = query.trim() && assets ? assets.slice(0,10) : [];
  const matches = query.trim() ? people.filter(p => (p.name+' '+p.email).toLowerCase().includes(query.trim().toLowerCase())).slice(0,10) : [];
  return <div className="workspace-actions">
    {permissions.includes('assets.read') && <Button variant="outlined" aria-keyshortcuts="Control+k Meta+k" aria-label="Search all assets"
      className="global-search" onClick={showSearch}><Search size={16}/><span>Search assets</span><Command size={14}/></Button>}
    <div className="header-tools">
    {typeof document !== 'undefined' && document.fullscreenEnabled && <Tooltip title="Toggle fullscreen"><IconButton aria-label="Toggle fullscreen" onClick={() => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      else void document.documentElement.requestFullscreen().catch(() => undefined);
    }}><Maximize size={16}/></IconButton></Tooltip>}
    {permissions.includes('assets.read') && <Tooltip title="Scan asset"><IconButton component={Link} href="/qr-barcode" aria-label="Scan asset" className="shortcut scan"><QrCode size={17}/></IconButton></Tooltip>}
    {permissions.includes('equipment.manage') && <Tooltip title="Employees"><IconButton component={Link} href="/employees" aria-label="Employees" className="shortcut people"><Users size={17}/></IconButton></Tooltip>}
    {permissions.includes('features.read') && <Tooltip title="Reports"><IconButton component={Link} href="/reports" aria-label="Reports" className="shortcut reports"><ChartPie size={17}/></IconButton></Tooltip>}
    {permissions.includes('features.read') && <Tooltip title="Notifications · Planned"><IconButton component={Link} href="/notifications"
      aria-label="Notifications · Planned"><Bell size={18} /></IconButton></Tooltip>}
    <Tooltip title="Theme"><IconButton aria-label="Choose theme" aria-haspopup="menu" aria-expanded={Boolean(anchor)}
      onClick={event => setAnchor(event.currentTarget)}><Icon size={18} /></IconButton></Tooltip>
    <Menu open={Boolean(anchor)} anchorEl={anchor} onClose={() => setAnchor(undefined)}>
      {themeOptions.map(option => <MenuItem key={option} selected={option === authTheme.preference} onClick={() => {
        authTheme.setPreference(option); setAnchor(undefined);
      }}>{option[0].toUpperCase() + option.slice(1)}</MenuItem>)}
    </Menu>
    <Tooltip title="Account"><Button className="profile-trigger" aria-label="Account menu" aria-haspopup="menu" aria-expanded={Boolean(profile)}
      onClick={event => setProfile(event.currentTarget)}><Avatar sx={{ width: 31, height: 31, fontSize: 14 }}>{email[0].toUpperCase()}</Avatar>
      </Button></Tooltip></div>
    <Menu open={Boolean(profile)} anchorEl={profile} onClose={() => setProfile(undefined)}>
      <MenuItem onClick={() => { setProfile(undefined); setProfileOpen(true); }}>Profile</MenuItem>
      <MenuItem onClick={() => { setProfile(undefined); void logout(); }}>Sign out</MenuItem>
    </Menu>
    <Dialog open={profileOpen} onClose={() => setProfileOpen(false)}><DialogTitle>Account profile</DialogTitle><DialogContent><p>{email}</p><p>Role · {role}</p><Button onClick={() => setProfileOpen(false)}>Close</Button></DialogContent></Dialog>
    <Dialog open={searchOpen} onClose={() => setSearchOpen(false)} maxWidth="sm" fullWidth>
      <DialogTitle>Find an asset</DialogTitle><DialogContent>
        <TextField size="small" fullWidth autoFocus label="Asset name, tag, serial, or employee" value={query}
          onChange={event => setQuery(event.target.value)} />
        {searchError && <Alert severity="error">{searchError}</Alert>}
        {query.trim() && !searchError && !assets ? <p className="dashboard-empty">Loading inventory…</p> : null}
        {assets && query.trim() && !results.length && !matches.length && <p className="dashboard-empty">No matching assets.</p>}
        <List>{matches.map(p=><ListItemButton key={p._id} component={Link} href={'/employees?q='+encodeURIComponent(p.email)} onClick={()=>setSearchOpen(false)}><ListItemText primary={p.name} secondary={p.email}/></ListItemButton>)}{Array.from(results).map(asset => <ListItemButton key={asset._id} onClick={() => { setSearchOpen(false); openAsset(asset); }}>
          <ListItemText primary={asset.name} secondary={[asset.tag, asset.serial, asset.category].filter(Boolean).join(' · ')} />
        </ListItemButton>)}</List>
      </DialogContent>
    </Dialog>
  </div>;
}
