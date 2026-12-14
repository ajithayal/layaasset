'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Alert,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Skeleton,
  Tab,
  Tabs,
} from '@mui/material';
import AssetForm from './asset-form';
import { LabelStudio, Scanner } from './asset-labels';
import {
  assetUrl,
  endpoint,
  fileData,
  saveUrl,
  labels,
  labelFields,
  sizes,
  type Definitions,
  type EventRow,
  type Profile,
  type ProfileAsset,
} from './profile-shared';
import type { Api } from './equipment';

export function AssetTools({ api, writable }: { api: Api; writable: boolean }) {
  const [open, setOpen] = useState(false),
    [draft, setDraft] = useState(false),
    [q, setQ] = useState(''),
    [page, setPage] = useState(0),
    [total, setTotal] = useState(0);
  const [rows, setRows] = useState<ProfileAsset[]>([]),
    [picked, setPicked] = useState<ProfileAsset[]>([]),
    [defs, setDefs] = useState<Definitions>(),
    [error, setError] = useState(''),
    [report, setReport] = useState<{ row: number; id?: string; error?: string }[]>([]),
    [busy, setBusy] = useState(false),
    [generation, setGeneration] = useState(0);
  useEffect(() => {
    if (!open) return;
    let active = true;
    Promise.all([
      api<Definitions>('profile/asset-categories'),
      api<{ rows: ProfileAsset[]; total: number }>(
        'profile/assets?' + new URLSearchParams({ q, page: String(page), draft: draft ? '1' : '0' }),
      ),
    ])
      .then(([d, v]) => {
        if (active) {
          setDefs(d);
          setRows(v.rows);
          setTotal(v.total);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [api, open, draft, q, page, generation]);
  return (
    <section className="asset-tools">
      <Button variant="outlined" onClick={() => setOpen(!open)}>
        {open ? 'Close asset tools' : 'Drafts, bulk import & labels'}
      </Button>
      {open && (
        <div className="panel audit-panel">
          {error && <Alert severity="error">{error}</Alert>}
          <div className="asset-actions">
            <label>
              Search all records{' '}
              <input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(0);
                }}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={draft}
                onChange={(e) => {
                  setDraft(e.target.checked);
                  setPage(0);
                }}
              />
              Drafts only
            </label>
            {writable && (
              <label>
                Import CSV or Excel
                <input
                  type="file"
                  accept=".csv,.xlsx"
                  disabled={busy}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    setBusy(true);
                    setError('');
                    try {
                      if (f.size > 1400000) throw Error('Maximum import size is 1.4 MB');
                      const r = await api<{ report: typeof report }>('profile/assets/import', {
                        name: f.name,
                        data: await fileData(f),
                      });
                      setReport(r.report);
                      setGeneration((n) => n + 1);
                    } catch (ex) {
                      setError((ex as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
              </label>
            )}
          </div>
          {writable && (
            <p>
              Import columns include name, category, company and site. Prefix category fields with details.
            </p>
          )}
          {report.length > 0 && (
            <details open>
              <summary>Import results</summary>
              <ul>
                {report.map((r) => (
                  <li key={r.row}>
                    Row {r.row} · {r.error || r.id}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {rows.map((a) => (
            <div key={a._id} className="asset-actions">
              {!a.draft && a.qr?.value && (
                <input
                  type="checkbox"
                  aria-label={'Select ' + a.tag}
                  checked={picked.some((x) => x._id === a._id)}
                  onChange={(e) =>
                    setPicked((p) => (e.target.checked ? [...p, a] : p.filter((x) => x._id !== a._id)))
                  }
                />
              )}
              <Link href={assetUrl(a.assetId || a._id)}>
                {a.name} · {a.tag}
              </Link>
            </div>
          ))}
          <Button disabled={!page} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <Button disabled={(page + 1) * 50 >= total} onClick={() => setPage(page + 1)}>
            Next
          </Button>
          {picked.length > 0 && defs && (
            <LabelStudio items={picked} settings={defs.settings} company="" site="" />
          )}
        </div>
      )}
    </section>
  );
}
const tabs = [
  'Overview',
  'Specifications',
  'Network',
  'Assignment',
  'Location',
  'Purchase & Finance',
  'Warranty & AMC',
  'Maintenance',
  'Software & Licenses',
  'Documents',
  'QR Code',
  'History',
];
type Props = { path: string; api: Api; permissions: string[]; company: string; site: string; email: string };
export function ProfileArea(props: Props) {
  return props.path === '/qr-barcode' ? <Scanner api={props.api} /> : <ProfileContent {...props} />;
}
function ProfileContent({ path, api, permissions, company, site, email }: Props) {
  const router = useRouter(),
    params = useSearchParams(),
    id = decodeURIComponent(path.split('/').pop() || '');
  const editing = id === 'new' || params.get('edit') === '1',
    clone = params.get('clone'),
    scan = path.startsWith('/a/'),
    config = id === 'settings';
  const [defs, setDefs] = useState<Definitions>(),
    [profile, setProfile] = useState<Profile>(),
    [error, setError] = useState(''),
    [revision, setRevision] = useState(0),
    [tab, setTab] = useState(params.has('labels') ? 'QR Code' : 'Overview');
  const scanAttempt = useRef<Promise<{ id: string }> | null>(null);
  const write = permissions.includes('assets.write'),
    admin = permissions.includes('features.read');
  useEffect(() => {
    let current = true;
    if (scan) {
      scanAttempt.current ??= api<{ id: string }>('profile/assets/scan', { url: location.href });
      scanAttempt.current
        .then((r) => {
          if (current) router.replace(assetUrl(r.id));
        })
        .catch((e) => {
          if (current) setError(e.message);
        });
      return () => {
        current = false;
      };
    }
    const source = clone || (id !== 'new' && !config ? id : '');
    Promise.all([
      api<Definitions>('profile/asset-categories'),
      source ? api<Profile>(endpoint(source)) : Promise.resolve(undefined),
    ])
      .then(([d, p]) => {
        if (current) {
          setDefs(d);
          setProfile(p);
          setError('');
        }
      })
      .catch((e) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [api, id, clone, config, scan, router, revision]);
  const refresh = useCallback(() => setRevision((v) => v + 1), []);
  if (error)
    return (
      <main className="main">
        <Alert severity="error">{error}</Alert>
        <Link href="/asset-management">Asset inventory</Link>
      </main>
    );
  if (!defs || scan)
    return (
      <main className="main" aria-label="Loading asset workspace">
        <Skeleton height={80} />
        <Skeleton height={240} />
      </main>
    );
  if (config)
    return admin ? (
      <SettingsPanel defs={defs} api={api} reload={refresh} />
    ) : (
      <Alert severity="error">Administrator permission required.</Alert>
    );
  if (editing)
    return write ? (
      <AssetForm
        key={id + (clone || '')}
        defs={defs}
        api={api}
        initial={profile?.asset}
        clone={!!clone}
        company={company}
        site={site}
      />
    ) : (
      <Alert severity="error">Asset write permission required.</Alert>
    );
  if (!profile) return null;
  return (
    <Details
      key={profile.asset._id}
      {...{ profile, defs, api, write, admin, company, site, email, tab, setTab, refresh }}
    />
  );
}
function facts(entries: [string, string | undefined][], empty = 'No information recorded.') {
  const listed = entries.filter(([, v]) => v);
  return listed.length ? (
    <dl className="detail-facts">
      {listed.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  ) : (
    <p>{empty}</p>
  );
}
type DetailsProps = {
  profile: Profile;
  defs: Definitions;
  api: Api;
  write: boolean;
  admin: boolean;
  company: string;
  site: string;
  email: string;
  tab: string;
  setTab: (v: string) => void;
  refresh: () => void;
};
function Details({
  profile: p,
  defs,
  api,
  write,
  admin,
  company,
  site,
  email,
  tab,
  setTab,
  refresh,
}: DetailsProps) {
  const router = useRouter(),
    a = p.asset,
    d = a.details || {},
    id = a.assetId || a._id,
    base = endpoint(id),
    src = '/api/v1/' + base;
  const [action, setAction] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [large, setLarge] = useState(false);
  const display = (key: string, v: string) =>
    ['vendor', 'amcVendor', 'software', 'license'].includes(key)
      ? defs.links.find((l) => l.id === v)?.label || v
      : v;
  const group = (name: string) =>
    facts((defs.sections[name] || []).map((f) => [f.label, display(f.key, d[f.key])]));
  const image = p.documents.find((f) => f.mime.startsWith('image/'));
  const controls: Record<string, string> = {
    replace: 'Replace asset',
    assign: 'Assign',
    return: 'Return',
    transfer: 'Transfer',
    status: 'Change status',
    ticket: 'Create service ticket',
    dispose: 'Request disposal',
    'approve-disposal': 'Approve disposal',
    'reject-disposal': 'Reject disposal',
    delete: 'Delete asset',
  };
  const available = write
    ? [
        ...(!a.draft
          ? [
              ...(a.assignee
                ? /laptop|notebook/i.test(a.category)
                  ? ['return']
                  : ['return', 'replace']
                : a.status === 'available'
                  ? ['assign']
                  : []),
              'transfer',
              ...(!a.assignee && !['disposed', 'retired'].includes(a.status) ? ['status'] : []),
              ...(admin ? ['ticket'] : []),
              ...(a.status === 'retired'
                ? d.disposalRequestedBy
                  ? admin && email !== d.disposalRequestedBy
                    ? ['approve-disposal', 'reject-disposal']
                    : []
                  : ['dispose']
                : []),
            ]
          : []),
        ...(admin && !a.assignee ? ['delete'] : []),
      ]
    : [];
  const [asOf] = useState(() => Date.now());
  const serial = a.serial || '—';
  const warrantyDays = d.warrantyEnd ? Math.ceil((Date.parse(d.warrantyEnd) - asOf) / 86400000) : undefined;
  const useful = Number(d.usefulLife),
    cost = Number(d.purchaseCost),
    salvage = Number(d.salvageValue || 0),
    age = Math.max(0, (asOf - Date.parse(d.purchaseDate)) / 31557600000);
  const book =
    Number.isFinite(age) && useful > 0 && cost >= salvage && d.depreciation
      ? d.depreciation === 'SLM'
        ? Math.max(salvage, cost - ((cost - salvage) * age) / useful)
        : salvage > 0 && cost > 0
          ? Math.max(salvage, cost * Math.pow(salvage / cost, age / useful))
          : undefined
      : undefined;
  async function run(job: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await job();
      refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="main">
      <Link href="/asset-management">Asset Management</Link>
      <header className="asset-profile-header">
        {image && <Image unoptimized alt="Asset photograph" width={82} height={82} src={src + '/attachments/' + image._id} />}
        <div>
          <h1>{a.name}</h1>
          <p>
            {id} · {a.category} · {a.draft ? 'Draft' : labels[a.status] || a.status}
          </p>
          <p>{[d.condition, a.assignee, a.company, a.site, a.location].filter(Boolean).join(' · ')}</p>
        </div>
        {a.qr?.value && (
          <button aria-label="Enlarge asset QR" onClick={() => setLarge(true)}>
            <Image unoptimized alt="Asset QR" width={76} height={76} src={src + '/qr.svg?v=' + encodeURIComponent(a.qr.value)} />
          </button>
        )}
      </header>
      <div className="asset-actions">
        {write && (
          <>
            <Button component={Link} href={assetUrl(id) + '?edit=1'}>
              Edit
            </Button>
            <Button component={Link} href={'/asset-management/new?clone=' + encodeURIComponent(id)}>
              Clone asset
            </Button>
          </>
        )}
        {available.map((k) => (
          <Button key={k} disabled={busy} onClick={() => setAction(k)}>
            {controls[k]}
          </Button>
        ))}
        {write && /laptop|notebook/i.test(a.category) && (
          <Button component={Link} href="/assets/laptop-replacement">
            Replace laptop
          </Button>
        )}
        <Button component="a" href={src + '/export/pdf'} target="_blank">
          Export asset PDF
        </Button>
      </div>
      {error && <Alert severity="error">{error}</Alert>}
      <Tabs
        value={tab}
        onChange={(_, v) => setTab(v)}
        variant="scrollable"
        scrollButtons="auto"
        aria-label="Asset profile"
      >
        {tabs.map((t) => (
          <Tab key={t} label={t} value={t} />
        ))}
      </Tabs>
      <section className="panel audit-panel">
        <h2>{tab}</h2>
        {tab === 'Overview' && (
          <>
            {facts([
              ['Asset ID', id],
              ['Asset tag', a.tag],
              ['Serial number', serial],
              ['Current holder', a.assignee],
              [
                'Warranty',
                warrantyDays === undefined
                  ? undefined
                  : warrantyDays < 0
                    ? 'Expired'
                    : warrantyDays + ' days remaining',
              ],
            ])}
            {group('Basic')}
            {group('Identification')}
          </>
        )}
        {tab === 'Specifications' &&
          facts(
            (defs.categories.find((c) => c.name === a.category)?.fields || []).map((f) => [
              f.label,
              d[f.key],
            ]),
          )}
        {tab === 'Network' && group('Network')}
        {tab === 'Assignment' && (
          <>
            {group('Assignment')}
            {p.assignments.map((h) => (
              <p key={h._id}>
                {h.holder} · {h.type} · {h.from?.slice(0, 10)} – {h.returned?.slice(0, 10) || 'Current'}
              </p>
            ))}
            <Timeline api={api} id={id} actions="ASSIGNED,RETURNED,REPLACED" />
          </>
        )}
        {tab === 'Location' && (
          <>
            {facts([
              ['Company', a.company],
              ['Site', a.site],
              ['Location', a.location],
            ])}
            {group('Location')}
            <Timeline api={api} id={id} actions="TRANSFERRED" />
          </>
        )}
        {tab === 'Purchase & Finance' && (
          <>
            {group(tab)}
            {book !== undefined && (
              <p>
                Current book value · {book.toFixed(2)} {d.currency}
              </p>
            )}
          </>
        )}
        {tab === 'Warranty & AMC' && (
          <>
            {group(tab)}
            <Timeline api={api} id={id} search="warranty" />
          </>
        )}
        {tab === 'Maintenance' &&
          (p.service.length ? (
            p.service.map((r) => <p key={r._id}>{Object.values(r.values).filter(Boolean).join(' · ')}</p>)
          ) : (
            <p>No service records linked to this asset.</p>
          ))}
        {tab === 'Software & Licenses' && group('Software')}
        {tab === 'Documents' && (
          <>
            {p.documents.length === 0 && <p>No documents attached.</p>}
            {p.documents.map((f) => (
              <p key={f._id}>
                {f.name} ·{' '}
                <a href={src + '/attachments/' + f._id} target="_blank" rel="noreferrer">
                  Preview
                </a>{' '}
                ·{' '}
                <a href={src + '/attachments/' + f._id} download={f.name}>
                  Download
                </a>
              </p>
            ))}
            {write && (
              <label>
                Upload document
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf"
                  disabled={busy}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f)
                      void run(async () => {
                        await api(base + '/attachments', { name: f.name, data: await fileData(f) });
                      });
                  }}
                />
              </label>
            )}
          </>
        )}
        {tab === 'QR Code' && (
          <>
            {a.qr?.value && (
              <>
                <Image unoptimized
                  alt="Scannable QR"
                  width={190} height={190}
                  src={src + '/qr.svg?v=' + encodeURIComponent(a.qr.value)}
                />
                <p>Labels issued for printing · {a.qr.printedCount || 0}</p>
                <Button
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const r = await api<{ data: string }>(base + '/qr-download', {});
                      saveUrl(r.data, a.tag + '.png');
                    })
                  }
                >
                  Download QR
                </Button>
                <LabelStudio
                  autoPreview={
                    typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('labels')
                  }
                  items={[a]}
                  settings={defs.settings}
                  company={company}
                  site={site}
                  onPrinted={refresh}
                />
              </>
            )}
            {write && !a.draft && (
              <Button
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await api(base + '/qr', {});
                  })
                }
              >
                {a.qr?.value ? 'Regenerate QR' : 'Generate QR'}
              </Button>
            )}
            <Timeline
              api={api}
              id={id}
              actions="QR_GENERATED,QR_REGENERATED,QR_PRINTED,QR_SCANNED"
              key={p.history[0]?._id}
            />
          </>
        )}
        {tab === 'History' && <Timeline api={api} id={id} />}
      </section>
      <Dialog open={large} onClose={() => setLarge(false)}>
        <DialogTitle>{a.tag}</DialogTitle>
        <DialogContent>
          <Image unoptimized width={250} height={250} alt="Enlarged asset QR" src={src + '/qr.svg'} />
        </DialogContent>
        <Button onClick={() => setLarge(false)}>Close</Button>
      </Dialog>
      <Dialog open={!!action} onClose={() => setAction('')}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            void run(async () => {
              await api(base + '/' + action, {
                ...Object.fromEntries(Object.entries(data).filter(([, v]) => v)),
                version: a.version ?? 0,
              });
              setAction('');
              if (action === 'delete') router.replace('/asset-management');
            });
          }}
        >
          <DialogTitle>{controls[action]}</DialogTitle>
          <DialogContent className="asset-fields">
            {error && <Alert severity="error">{error}</Alert>}
            <label>
              Remarks
              <input name="remarks" required maxLength={180} />
            </label>
            {action === 'assign' && (
              <>
                <label>
                  Holder type
                  <select name="type">
                    {['Employee', 'Department', 'Location'].map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Holder
                  <input name="holder" required />
                </label>
                <label>
                  Expected return
                  <input type="date" name="expected" />
                </label>
              </>
            )}
            {action === 'replace' && (
              <label>
                Replacement asset ID
                <input required name="replacement" />
              </label>
            )}
            {action === 'return' && (
              <label>
                Return condition
                <select name="condition">
                  {['Good', 'New', 'Fair', 'Damaged'].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
            )}
            {action === 'transfer' &&
              ['company', 'site', 'location'].map((k) => (
                <label key={k}>
                  {k}
                  <input
                    name={k}
                    required={k !== 'location'}
                    defaultValue={a[k as 'company' | 'site' | 'location']}
                  />
                </label>
              ))}
            {action === 'status' && (
              <label>
                New status
                <select name="status">
                  {['available', 'reserved', 'maintenance', 'missing', 'retired']
                    .filter((s) => s !== a.status)
                    .map((s) => (
                      <option key={s} value={s}>
                        {labels[s]}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setAction('')}>Cancel</Button>
            <Button disabled={busy} type="submit">
              Confirm
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </main>
  );
}
function Timeline({
  api,
  id,
  actions = '',
  search = '',
}: {
  api: Api;
  id: string;
  actions?: string;
  search?: string;
}) {
  const [action, setAction] = useState(actions),
    [q, setQ] = useState(search),
    [from, setFrom] = useState(''),
    [to, setTo] = useState(''),
    [page, setPage] = useState(0),
    [rows, setRows] = useState<EventRow[]>([]),
    [total, setTotal] = useState(0),
    [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    const query = new URLSearchParams({
      page: String(page),
      ...(action && { action }),
      ...(from && { from }),
      ...(to && { to }),
      ...(q && { q }),
    });
    api<{ records: EventRow[]; total: number }>(endpoint(id) + '/history?' + query)
      .then((v) => {
        if (active) {
          setRows(v.records);
          setTotal(v.total);
          setError('');
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [api, id, action, q, from, to, page]);
  return (
    <div>
      <div className="asset-actions">
        {!actions && (
          <label>
            Action
            <input
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setPage(0);
              }}
            />
          </label>
        )}
        <label>
          Search history
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(0);
            }}
          />
        </label>
        {(['From', 'To'] as const).map((k) => (
          <label key={k}>
            {k}
            <input
              type="date"
              value={k === 'From' ? from : to}
              onChange={(e) => {
                (k === 'From' ? setFrom : setTo)(e.target.value);
                setPage(0);
              }}
            />
          </label>
        ))}
      </div>
      {error && <Alert severity="error">{error}</Alert>}
      {!rows.length && <p>No matching events.</p>}
      <ul className="timeline">
        {rows.map((r) => (
          <li key={r._id}>
            <details>
              <summary>
                {r.action || r.status} · {r.reason}
              </summary>
              <p>
                {new Date(r.createdAt).toLocaleString()} · {r.actor} {r.role}
              </p>
              {r.changes?.map((c) => (
                <p key={c.field}>
                  {c.field} · {c.oldValue || '—'} → {c.newValue || '—'}
                </p>
              ))}
            </details>
          </li>
        ))}
      </ul>
      <Button disabled={!page} onClick={() => setPage(page - 1)}>
        Previous
      </Button>
      <Button disabled={(page + 1) * 50 >= total} onClick={() => setPage(page + 1)}>
        Next
      </Button>
      <a href={'/api/v1/' + endpoint(id) + '/export/xlsx'}>Export history to Excel</a>
    </div>
  );
}
function SettingsPanel({ defs, api, reload }: { defs: Definitions; api: Api; reload: () => void }) {
  const [key, setKey] = useState(''),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const selected = defs.categories.find((c) => c._id === key);
  async function submit(e: React.FormEvent<HTMLFormElement>, type: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      if (type === 'settings') {
        await api('profile/settings', {
          format: f.get('format'),
          size: f.get('size'),
          fields: f.getAll('fields'),
          phone: f.get('phone'),
        });
      } else {
        await api('profile/asset-categories', {
          id: key || undefined,
          name: f.get('name'),
          code: f.get('code'),
          parent: f.get('parent'),
          fields: JSON.parse(String(f.get('definitions'))),
          archive: f.has('archive'),
        });
      }
      setNotice('Settings saved.');
      setError('');
      reload();
    } catch (ex) {
      setError((ex as Error).message);
    }
  }
  return (
    <main className="main">
      <h1>Asset configuration</h1>
      {error && <Alert severity="error">{error}</Alert>}
      {notice && <Alert severity="success">{notice}</Alert>}
      <form className="panel audit-panel asset-fields" onSubmit={(e) => void submit(e, 'settings')}>
        <h2>IDs and labels</h2>
        <label>
          ID format
          <input name="format" defaultValue={defs.settings.format} required />
        </label>
        <label>
          Default size
          <select name="size" defaultValue={defs.settings.size}>
            {sizes.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Support phone
          <input name="phone" defaultValue={defs.settings.phone} />
        </label>
        {labelFields.map((k) => (
          <label key={k}>
            <input
              type="checkbox"
              name="fields"
              value={k}
              defaultChecked={defs.settings.fields.includes(k)}
            />
            {k}
          </label>
        ))}
        <Button type="submit">Save label settings</Button>
      </form>
      <section className="panel audit-panel">
        <h2>Asset categories</h2>
        <label>
          Category to configure
          <select value={key} onChange={(e) => setKey(e.target.value)}>
            <option value="">New category</option>
            {defs.categories.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <form key={key} className="asset-fields" onSubmit={(e) => void submit(e, 'category')}>
          <label>
            Name
            <input name="name" required readOnly={!!key} defaultValue={selected?.name} />
          </label>
          <label>
            Code
            <input name="code" required defaultValue={selected?.code} />
          </label>
          <label>
            Parent category
            <input name="parent" defaultValue={selected?.parent} />
          </label>
          <label>
            Field definitions (JSON)
            <textarea
              rows={8}
              name="definitions"
              defaultValue={JSON.stringify(selected?.fields || [], null, 2)}
            />
          </label>
          <p>
            Use key, label, type, required and optional dropdown options. Keys starting with custom_ appear in
            Custom fields.
          </p>
          {key && (
            <label>
              <input type="checkbox" name="archive" />
              Archive category
            </label>
          )}
          <Button type="submit">Save category</Button>
        </form>
      </section>
    </main>
  );
}
