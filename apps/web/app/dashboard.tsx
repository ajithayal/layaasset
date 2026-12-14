'use client';

import { useEffect, useState } from 'react';
import { Skeleton } from '@mui/material';
import { Archive, Boxes, CheckCircle2, ClipboardCheck, Laptop, Receipt, RotateCcw, Wrench } from 'lucide-react';
import type { Api } from './equipment';
import type { Asset } from './catalog';

export type Count = { _id: string; count: number };
type Requests = { requests: { _id: string; kind: string; stage: string; events: { _id: string; stage: string; at: string }[] }[] };
const done = new Set(['completed', 'rejected', 'cancelled']);
const laptop = /^(laptops?|notebooks?|laptop \/ desktop)$/i;
function AnimatedTotal({value}: {value: number}) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function draw(now) {
      const progress = Math.min(1, (now-start)/320);
      setShown(Math.round(value * progress));
      if (progress < 1) frame = requestAnimationFrame(draw);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <strong aria-label={String(value)}>{shown.toLocaleString()}</strong>;
}
export default function Dashboard({ assets, counts, pending, permissions, api }: {
  assets: Asset[]; counts: Count[]; pending: boolean; permissions: string[]; api: Api;
}) {
  const [requests, setRequests] = useState<Requests>();
  const [invoices, setInvoices] = useState<number>();
  const [limited, setLimited] = useState(false);
  useEffect(() => {
    let active = true;
    const unavailable = () => { if (active) setLimited(true); };
    if (permissions.includes('equipment.request')) api<Requests>('equipment/requests')
      .then(result => { if (active) setRequests(result); }).catch(unavailable);
    if (permissions.includes('invoices.manage')) api<unknown[]>('invoices')
      .then(result => { if (active) setInvoices(result.length); }).catch(unavailable);
    return () => { active = false; };
  }, [api, permissions]);
  const laptops = assets.filter(asset => laptop.test(asset.category));
  const byCategory = Object.entries(assets.reduce<Record<string, number>>((all, asset) => {
    all[asset.category] = (all[asset.category] ?? 0) + 1;
    return all;
  }, Object.create(null))).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const openRequests = requests?.requests.filter(item => !done.has(item.stage));
  const metrics = [
    { label: 'Total assets', value: counts.reduce((all, item) => all + item.count, 0), icon: Boxes },
    { label: 'Available laptops', value: laptops.filter(asset => asset.status === 'available' && !asset.reservation).length, icon: Laptop },
    { label: 'Assigned laptops', value: laptops.filter(asset => asset.status === 'assigned').length, icon: CheckCircle2 },
    { label: 'Laptops in maintenance', value: laptops.filter(asset => asset.status === 'maintenance').length, icon: Wrench },
    { label: 'Retired assets', value: counts.find(count => count._id === 'retired')?.count ?? 0, icon: Archive },
    ...(openRequests ? [
      { label: 'Pending approvals', value: openRequests.filter(item => ['manager', 'it'].includes(item.stage)).length, icon: ClipboardCheck },
      { label: 'Open replacements', value: openRequests.filter(item => item.kind === 'replacement').length, icon: RotateCcw },
      { label: 'Pending laptop returns', value: openRequests.filter(item => item.kind === 'return').length, icon: RotateCcw },
    ] : []),
    ...(invoices === undefined ? [] : [{ label: 'Invoices in register', value: invoices, icon: Receipt }]),
  ];
  const activity = requests?.requests.flatMap(request => request.events.map(event => ({ ...event, kind: request.kind })))
    .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
  return <>
    <section className="cards" aria-label="Inventory totals">{metrics.map(({ label, value, icon: Icon }) =>
      <article className="card metric-card" key={label}><div className="metric-icon"><Icon size={20} /></div><span>{label}</span>
        {pending ? <Skeleton width={53} height={39} /> : <AnimatedTotal value={value} key={value}/>}</article>)}</section>
    <div className="dashboard-panels">
      <section className="panel audit-panel"><h2>Assets by category</h2>
        <p className="muted">Based on the loaded inventory records.</p>
        {!byCategory.length && <p className="dashboard-empty">{pending ? 'Loading asset categories…' : 'No asset categories recorded.'}</p>}
        {byCategory.map(([category, total]) => <div className="category-bar" key={category}>
          <div><span>{category}</span><strong>{total}</strong></div>
          <meter min={0} max={byCategory[0][1]} value={total} aria-label={category + ': ' + total + ' assets'} />
        </div>)}
      </section>
      <section className="panel audit-panel"><h2>Recent equipment activity</h2>
        {activity?.length ? <ul className="timeline">{activity.map(event =>
          <li key={event._id}><strong>{event.kind} · {event.stage.replaceAll('-', ' ')}</strong>
            <time dateTime={event.at}>{new Date(event.at).toLocaleString()}</time></li>)}</ul> :
          <p className="dashboard-empty">{limited ? 'Some data sources could not be loaded.' : 'No recent equipment activity in your view.'}</p>}
      </section>
    </div>
  </>;
}
