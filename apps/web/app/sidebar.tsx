'use client';

import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Collapse, Drawer, IconButton, TextField, Tooltip } from '@mui/material';
import { ArrowLeftRight, Bell, Boxes, ChartNoAxesCombined, ChevronDown, ClipboardCheck, FileKey,
  Headset, LayoutDashboard, Menu as MenuIcon, Monitor, Network, PanelLeftClose, PanelLeftOpen,
  ScanBarcode, Server, Settings, ShieldCheck, ShoppingCart, Users, Wrench } from 'lucide-react';
import { visibleMenu, type Menu } from './navigation';
import { version } from '../package.json';

const icons = { ArrowLeftRight, Bell, Boxes, ChartNoAxesCombined, ClipboardCheck, FileKey,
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
  const active = current?.parentId ?? current?.id;
  const groups = visibleMenu(permissions, query);
  return <div className={'enterprise-nav' + (compact ? ' enterprise-nav-compact' : '')}>
    <div className="sidebar-header"><Brand compact={compact} showVersion />
      {toggleCompact && <Tooltip title={compact ? 'Expand sidebar' : 'Collapse sidebar'}>
        <IconButton color="inherit" aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggleCompact}>
          {compact ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </IconButton></Tooltip>}</div>
    {!compact && <div className="sidebar-search"><TextField size="small" fullWidth label="Search menu" value={query}
      onChange={event => setQuery(event.target.value)} /></div>}
    <nav aria-label="Main navigation" className="sidebar-scroll">
      {groups.map(group => {
        const Icon = icons[group.icon];
        const open = Boolean(query.trim()) || (expanded[group.id] ?? active === group.id);
        const content = <><Icon size={18} aria-hidden="true" />{!compact && <><span>{group.label}</span>
          <ChevronDown size={15} className={open ? 'chevron-open' : ''} aria-hidden="true" /></>}</>;
        return <div key={group.id} className="menu-group">
          {compact ? <Tooltip title={group.label} placement="right"><Link href={group.children[0].path} onClick={() => toggleCompact?.()}
            aria-label={group.label} className="group-toggle" data-active={active === group.id}>{content}</Link></Tooltip> :
            <button type="button" className="group-toggle" data-active={active === group.id} aria-expanded={open}
              aria-controls={'menu-' + group.id} onClick={() => setExpanded(state => ({ ...state, [group.id]: !open }))}>{content}</button>}
          {!compact && <Collapse in={open} timeout={160}><div className="submenu" id={'menu-' + group.id} hidden={!open}>
            {group.children.map(item => <Link className="submenu-link" key={item.id} href={item.path}
              aria-current={current?.id === item.id ? 'page' : undefined} onClick={close}>
              <span>{item.label}</span>{item.status === 'Planned' && <span className="menu-state">Planned</span>}</Link>)}
          </div></Collapse>}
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
