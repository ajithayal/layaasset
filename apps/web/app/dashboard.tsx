'use client';

import { useEffect, useState } from 'react';
import { Skeleton, Tooltip } from '@mui/material';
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
  const [grouping, setGrouping] = useState<'category' | 'location' | 'site'>('category');
  const groups = new Map<string, { total: number; assigned: number }>();
  for (const asset of assets) {
    const label = asset[grouping] || 'Unspecified';
    const bucket = groups.get(label) ?? { total: 0, assigned: 0 };
    bucket.total++;
    if (asset.status === 'assigned') bucket.assigned++;
    groups.set(label, bucket);
  }
  const bars = [...groups.entries()].sort((a,b) => b[1].total - a[1].total).slice(0, 10);
  const maximum = bars[0]?.[1].total ?? 1;
  const intervals = Math.min(5, maximum);
  const step = Math.ceil(maximum / intervals);
  const scale = 100 / (intervals * step);
  const totalAssets = counts.reduce((sum, item) => sum + item.count, 0);
  const colors: Record<string, string> = {
    available: '#2eae64', assigned: '#407ffd', maintenance: '#ffb900', retired: '#920693', disposed: '#ef3450',
  };
  const slices = [];
  let offset = 0;
  for (const item of counts) {
    if (!item.count) continue;
    const start = offset;
    offset += 100 * item.count / totalAssets;
    slices.push({ ...item, start, end: offset, color: colors[item._id] ?? '#69788d' });
  }
  const openRequests = requests?.requests.filter(item => !done.has(item.stage));
  const metrics = [
    { label: 'Total assets', value: totalAssets, icon: Boxes },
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
    <div className="dashboard-panels">
      <section className="panel analytics">
        <header><h2>Assets by {grouping}</h2>
          <div className="chart-switch" role="group" aria-label="Group assets by">
            {(['category','location','site'] as const).map(key =>
              <button key={key} aria-pressed={key === grouping} onClick={() => setGrouping(key)}>{key}</button>)}
          </div>
        </header>
        <div className="chart-summary"><strong>{assets.length.toLocaleString()}</strong>
          <span>{groups.size > 10 ? 'Assets · top 10 groups' : 'Assets in inventory'}</span>
          <div className="chart-key"><span>Total</span><span>Assigned</span></div>
        </div>
        {bars.length ? <div className="plot">
          <div className="axis" aria-hidden="true">{Array.from({ length: intervals + 1 }, (_, i) => intervals - i).map(n => <span key={n}>{n * step}</span>)}</div>
          {bars.map(([label, bucket]) => {
            const description = label + ' · ' + bucket.total + ' total, ' + bucket.assigned + ' assigned';
            return <Tooltip key={label} title={description} arrow>
              <div className="bar-pair" role="img" tabIndex={0} aria-label={description}>
                <div className="bar" style={{height: (bucket.total * scale) + '%'}}/>
                {bucket.assigned > 0 && <div className="bar assigned" style={{height: (bucket.assigned * scale) + '%'}}/>}
                <span>{label}</span>
              </div>
            </Tooltip>;
          })}
        </div> : <div className="plot-empty">{pending ? <Skeleton height={200} /> : 'No assets in this view.'}</div>}
      </section>
      <section className="panel distribution">
        <h2>Asset status</h2>
        <div className="ring-area">
          <div className="status-ring" aria-hidden="true" style={{background: slices.length ?
            'conic-gradient(' + slices.map(s => s.color + ' ' + s.start + '% ' + s.end + '%').join(',') + ')' : 'var(--line)'}}>
            <div><strong>{totalAssets.toLocaleString()}</strong>Assets</div>
          </div>
        </div>
        {slices.map(s => <div key={s._id} className="ring-label">
          <i style={{background: s.color}}/>{s._id}<span>{Math.round(s.count / totalAssets * 100)}%</span><strong>{s.count}</strong>
        </div>)}
        {!slices.length && <p className="muted">{pending ? 'Loading inventory…' : 'No status data available.'}</p>}
      </section>
    </div>
    <section className="cards inventory-totals" aria-label="Inventory totals">{metrics.map(({ label, value, icon: Icon }) =>
      <article className="card metric-card" key={label}><div className="metric-icon"><Icon size={20} /></div><span>{label}</span>
        {pending ? <Skeleton width={53} height={39} /> : <AnimatedTotal value={value} key={value}/>}</article>)}</section>
    <section className="panel audit-panel"><h2>Recent equipment activity</h2>
        {activity?.length ? <ul className="timeline">{activity.map(event =>
          <li key={event._id}><strong>{event.kind} · {event.stage.replaceAll('-', ' ')}</strong>
            <time dateTime={event.at}>{new Date(event.at).toLocaleString()}</time></li>)}</ul> :
          <p className="dashboard-empty">{limited ? 'Some data sources could not be loaded.' : 'No recent equipment activity in your view.'}</p>}
    </section>
  </>;
}
