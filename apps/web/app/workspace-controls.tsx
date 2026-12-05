'use client';

import { useState, useSyncExternalStore } from 'react';
import {
  Alert, Avatar, Button, Dialog, DialogContent, DialogTitle, IconButton, List, ListItemButton, ListItemText,
  Menu, MenuItem, TextField, Tooltip,
} from '@mui/material';
import Link from 'next/link';
import { Bell, ChevronDown, Monitor, Moon, Search, Sun } from 'lucide-react';
import { assetMatches, type Asset } from './catalog';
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

export function WorkspaceControls({ email, permissions, authTheme, logout, api, openAsset }: {
  email: string; permissions: string[]; authTheme: ReturnType<typeof useWorkspaceTheme>;
  logout: () => Promise<void>; api: Api; openAsset: (asset: Asset) => void;
}) {
  const [anchor, setAnchor] = useState<HTMLElement>();
  const [profile, setProfile] = useState<HTMLElement>();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [assets, setAssets] = useState<Asset[]>();
  const [searchError, setSearchError] = useState('');
  const Icon = authTheme.preference === 'system' ? Monitor : authTheme.mode === 'dark' ? Moon : Sun;
  async function showSearch() {
    setSearchOpen(true); setQuery(''); setAssets(undefined); setSearchError('');
    try { setAssets(await api<Asset[]>('assets')); }
    catch (cause) { setSearchError(cause instanceof Error ? cause.message : 'Unable to search inventory'); }
  }
  const results = query.trim() && assets ? assets.filter(asset => assetMatches(asset, query)).slice(0, 10) : [];
  return <div className="workspace-actions">
    {permissions.includes('assets.read') && <Button variant="outlined" startIcon={<Search size={17} />} aria-label="Search all assets"
      className="global-search" onClick={showSearch}><span>Search assets</span></Button>}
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
      <ChevronDown size={15} /></Button></Tooltip>
    <Menu open={Boolean(profile)} anchorEl={profile} onClose={() => setProfile(undefined)}>
      <MenuItem disabled>{email}</MenuItem>
      <MenuItem onClick={() => { setProfile(undefined); void logout(); }}>Sign out</MenuItem>
    </Menu>
    <Dialog open={searchOpen} onClose={() => setSearchOpen(false)} maxWidth="sm" fullWidth>
      <DialogTitle>Find an asset</DialogTitle><DialogContent>
        <TextField size="small" fullWidth autoFocus label="Asset name, tag, serial, or employee" value={query}
          onChange={event => setQuery(event.target.value)} />
        {searchError && <Alert severity="error">{searchError}</Alert>}
        {!searchError && !assets ? <p className="dashboard-empty">Loading inventory…</p> : null}
        {assets && query.trim() && !results.length && <p className="dashboard-empty">No matching assets.</p>}
        <List>{Array.from(results).map(asset => <ListItemButton key={asset._id} onClick={() => { setSearchOpen(false); openAsset(asset); }}>
          <ListItemText primary={asset.name} secondary={[asset.tag, asset.serial, asset.category].filter(Boolean).join(' · ')} />
        </ListItemButton>)}</List>
      </DialogContent>
    </Dialog>
  </div>;
}
