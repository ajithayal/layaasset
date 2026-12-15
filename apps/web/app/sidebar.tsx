'use client';

import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Collapse, Drawer, IconButton, TextField, Tooltip } from '@mui/material';
import { ArrowLeftRight, Bell, Boxes, ChartNoAxesCombined, ChevronDown, Search, ClipboardCheck, FileKey,
  Headset, LayoutDashboard, Menu as MenuIcon, Monitor, Network, PanelLeftClose, PanelLeftOpen,
  ScanBarcode, Server, Settings, ShieldCheck, ShoppingCart, Users, Wrench } from 'lucide-react';
import { visibleMenu, type Menu } from './navigation';
import { mainMenu } from './main-menu';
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
  const [searching, setSearching] = useState(false);
  const owners: Record<string, string> = {
    dashboard: 'dashboard', assets: permissions.includes('assets.read') ? 'asset-management' : 'approvals', infrastructure: 'cloud', network: 'network',
    software: 'software-licenses', inventory: 'inventory', invoices: 'invoices', organization: permissions.includes('features.read') ? 'organization' : 'employees',
    maintenance: 'maintenance', 'service-desk': 'service-desk', approvals: 'approvals', audits: 'audit',
    reports: 'reports', 'import-export': 'reports', notifications: 'notifications',
    administration: 'security', system: 'admin',
  };
  const visible = visibleMenu(permissions);
  const term = compact ? '' : query.trim().toLowerCase();
  const groups = mainMenu.filter(item => permissions.includes(item.permission)).map(item => {
    const matches = item.label.toLowerCase().includes(term);
    const children = visible.filter(group => owners[group.id] === item.key)
      .flatMap(group => group.children).filter(child => matches || child.label.toLowerCase().includes(term));
    return { ...item, matches, children };
  }).filter(item => item.matches || item.children.length);
  const highlightedPath = path === '/asset-management/new' ? '/assets/add-asset' : path;
  const activeKey = mainMenu.find(item => item.route === path)?.key ??
    (current && owners[current.parentId ?? current.id]);
  return <div className={'enterprise-nav' + (compact ? ' enterprise-nav-compact' : '')}>
    <div className="sidebar-header"><Brand compact={compact} />
      {!compact && <Tooltip title="Search menu"><IconButton className="menu-search-toggle" aria-label="Search menu" aria-expanded={searching}
        onClick={() => { setSearching(!searching); setQuery(''); }}><Search size={15}/></IconButton></Tooltip>}
      {toggleCompact && <Tooltip title={compact ? 'Expand sidebar' : 'Collapse sidebar'}>
        <IconButton color="inherit" aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggleCompact}>
          {compact ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </IconButton></Tooltip>}</div>
    {!compact && searching && <div className="sidebar-search"><TextField autoFocus size="small" fullWidth label="Search menu" value={query}
      onChange={event => setQuery(event.target.value)} /></div>}
    <nav aria-label="Main navigation" className="sidebar-scroll">
      {permissions.includes('enterprise') && <Link href="/enterprise" className="group-toggle" title="Business workspace"><Boxes size={17}/>{!compact && 'Business workspace'}</Link>}
      {groups.map((item, index) => {
        const Icon = icons[item.icon];
        const selected = activeKey === item.key;
        const open = Boolean(term) || (expanded[item.key] ?? (selected && (item.key === 'dashboard' || path !== item.route)));
        return <div className="menu-group" key={item.key}>
          {!compact && groups[index - 1]?.group !== item.group && <div className="nav-section-title">{item.group}</div>}
          <div className="nav-row" data-active={selected}>
            <Tooltip title={compact ? item.label : ''} placement="right">
              <Link prefetch={false} href={item.route} onClick={close} className="group-toggle" aria-label={item.label}
                aria-current={selected && !item.children.some(child => child.path === path) ? 'page' : undefined}>
                <Icon size={16} aria-hidden="true" />{!compact && <span>{item.label}</span>}
              </Link>
            </Tooltip>
            {!compact && item.children.length > 0 && <button aria-label={'Toggle ' + item.label} aria-expanded={open}
              onClick={() => { setQuery(''); setExpanded(state => ({ ...state, [item.key]: !open })); }}><ChevronDown size={14}/></button>}
          </div>
          {!compact && item.children.length > 0 && <Collapse in={open} unmountOnExit>
            <div className="submenu">{item.children.map(child =>
              <Link prefetch={false} key={child.id} className="submenu-link" href={child.path} onClick={close}
                aria-current={child.path === path ? 'page' : undefined}
                data-current={child.path === highlightedPath || (selected && path === item.route && item.target?.id === child.id)}>
                {child.label}
              </Link>)}</div>
          </Collapse>}
        </div>;
      })}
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
