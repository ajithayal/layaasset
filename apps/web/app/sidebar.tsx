'use client';

import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Collapse, Drawer, IconButton, TextField, Tooltip } from '@mui/material';
import { ArrowLeftRight, Bell, Boxes, ChartNoAxesCombined, ChevronDown, ClipboardCheck, FileKey,
  Headset, LayoutDashboard, Menu as MenuIcon, Monitor, Network, PanelLeftClose, PanelLeftOpen,
  ScanBarcode, Server, Settings, ShieldCheck, ShoppingCart, Users, Wrench } from 'lucide-react';
import type { Menu } from './navigation';
import { mainMenu, type Entry } from './main-menu';
import { usePathname } from 'next/navigation';
import { version } from '../package.json';

export const icons = { ArrowLeftRight, Bell, Boxes, ChartNoAxesCombined, ClipboardCheck, FileKey,
  Headset, LayoutDashboard, Monitor, Network, ScanBarcode, Server, Settings, ShieldCheck, ShoppingCart, Users, Wrench };

function subscribePreference(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener('layaasset-preferences', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('layaasset-preferences', callback);
  };
}

export function usePreference<T extends string>(key: string, initial: T, values: readonly T[]) {
  const value = useSyncExternalStore(subscribePreference, () => {
    const saved = localStorage.getItem(key);
    return values.includes(saved as T) ? saved as T : initial;
  }, () => initial);
  function update(next: T) {
    localStorage.setItem(key, next);
    window.dispatchEvent(new Event('layaasset-preferences'));
  }
  return [value, update] as const;
}
export function Brand({ compact = false, showVersion = false }: { compact?: boolean; showVersion?: boolean }) {
  return <div className="brand"><Image src="/branding/logo-icon.svg" alt={compact ? 'LayaAsset' : ''} width={35} height={35} />
    {!compact && <div>LayaAsset{showVersion && <small className="brand-version">v{version}</small>}</div>}
  </div>;
}

type Props = { current?: Menu; permissions: readonly string[]; compact?: boolean; toggleCompact?: () => void; close?: () => void };
export function Sidebar({ current, permissions, compact = false, toggleCompact, close }: Props) {
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const path = usePathname();
  const active = mainMenu.find(item => item.route === path) ?? mainMenu.find(item => item.target?.id === current?.id || item.target?.parentId === current?.parentId);
  const groups = mainMenu.filter(item => permissions.includes(item.permission) && item.label.toLowerCase().includes(query.trim().toLowerCase()));
  function renderEntry(item: Entry) {
    const Icon = icons[item.icon];
    const children = item.children.filter(child => permissions.includes(child.permission));
    const selected = item.route === path || (!mainMenu.some(link => link.route === path) && active?.key === item.key);
    return <div key={item.key}><Tooltip title={compact ? item.label : ''} placement="right">
      <Link href={item.route} onClick={close} className="group-toggle" aria-label={item.label} aria-current={selected ? 'page' : undefined} data-active={selected}>
        <Icon size={18} aria-hidden="true" />{!compact && <span>{item.label}</span>}</Link></Tooltip>
      {children.length > 0 && <><button aria-label={'Toggle ' + item.label} aria-expanded={!!expanded[item.key]}
        onClick={() => setExpanded(state => ({ ...state, [item.key]: !state[item.key] }))}><ChevronDown size={16}/></button>
        <Collapse in={!!expanded[item.key]} unmountOnExit>{children.map(renderEntry)}</Collapse></>}</div>;
  }
  return <div className={'enterprise-nav' + (compact ? ' enterprise-nav-compact' : '')}>
    <div className="sidebar-header"><Brand compact={compact} showVersion />
      {toggleCompact && <Tooltip title={compact ? 'Expand sidebar' : 'Collapse sidebar'}>
        <IconButton color="inherit" aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggleCompact}>
          {compact ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </IconButton></Tooltip>}</div>
    {!compact && <div className="sidebar-search"><TextField size="small" fullWidth label="Search menu" value={query}
      onChange={event => setQuery(event.target.value)} /></div>}
    <nav aria-label="Main navigation" className="sidebar-scroll">
      {groups.map((item, index) => <div key={item.key}>
        {!compact && groups[index - 1]?.group !== item.group && <div className="nav-section-title">{item.group}</div>}
        {renderEntry(item)}</div>)}
      {!groups.length && !compact && <p className="menu-empty">No menus match your access or search.</p>}
    </nav>
  </div>;
}

export function MobileSidebar({ current, permissions }: Pick<Props, 'current' | 'permissions'>) {
  const [open, setOpen] = useState(false);
  return <div className="mobile-navigation"><IconButton aria-label="Open navigation" onClick={() => setOpen(true)}><MenuIcon /></IconButton>
    <Drawer open={open} onClose={() => setOpen(false)}><Sidebar current={current} permissions={permissions} close={() => setOpen(false)} /></Drawer>
  </div>;
}
