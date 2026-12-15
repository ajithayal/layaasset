'use client';

import { useCallback, useEffect, useState, type ReactNode, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { ThemeProvider, CssBaseline } from '@mui/material';
import {
  LayoutDashboard,
  BriefcaseBusiness,
  Building2,
  ClipboardList,
  Clock3,
  FileCheck2,
  Headset,
  Layers,
  LogOut,
  Mail,
  Menu,
  Monitor,
  Package,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
  Users,
  Wallet,
  ChevronRight,
  UserRound,
  CalendarDays,
} from 'lucide-react';
import { Brand } from './sidebar';
import { request } from './workspace';
import { createLayaTheme } from './design-system';
import './enterprise.css';

type Account = { role: string; email: string; permissions: string[]; code?: string };
type License = {
  name: string;
  code: string;
  admin: string;
  contact: string;
  plan: string;
  seats: number;
  used: number;
  state: string;
  expired: boolean;
  expires: string;
  license: string;
  revision: number;
  modules: string[];
};
type Person = {
  name: string;
  email: string;
  role: string;
  employeeId: string;
  designation: string;
  department: string;
  site: string;
  access: string;
  status: string;
};
type Job = { _id: string; to: string; subject: string; status: string; attempts: number; created: string };
type EventRow = { actor: string; at: string; event: string; target: string };
type Platform = {
  organizations: License[];
  modules: string[];
  jobs: Job[];
  audit: EventRow[];
  sandbox: boolean;
  enabled: boolean;
  configured: boolean;
};
type Rule = {
  kind: string;
  module: string;
  parent?: string;
  partner?: string;
  amount?: boolean;
  quantity?: boolean;
  personal?: boolean;
  approval?: boolean;
  wide: boolean;
  write: boolean;
  approve: boolean;
};
type Row = {
  ref: string;
  title: string;
  notes?: string;
  kind: string;
  status: string;
  amount?: number;
  cost?: number;
  quantity?: number;
  stock?: number;
  person?: string;
  actor: string;
  parent?: string;
  at: string;
  date?: string;
  decision?: string;
  hours?: number;
};
type Shift = {
  day: string;
  email: string;
  open: boolean;
  start: string;
  end?: string;
  rest: number;
  paused?: string;
  duration?: number;
};
type Overview = {
  fence?: { latitude: number; longitude: number; radius: number };
  org: string;
  code: string;
  plan: string;
  expires: string;
  seats: number;
  used: number;
  admin: boolean;
  profile?: Person;
  mobile: boolean;
  day: string;
  modules: string[];
  rules: Rule[];
  records: { kind: string; rows: Row[]; count: number }[];
  attendance: Shift[];
  audit: EventRow[];
};
type Staff = { roles: string[]; people: Person[] };
type Action = (path: string, body: object, message?: string) => Promise<boolean>;
const theme = createLayaTheme('light');
const time = (date?: string) =>
  date ? new Date(date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—';
const stamp = (date: string) => new Date(date).toLocaleString('en-IN');
const money = (amount?: number) =>
  amount == null ? '—' : (amount / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR' });
const fields = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return new FormData(e.currentTarget);
};
function Input({
  name,
  title,
  type = 'text',
  value,
  optional = false,
  options,
}: {
  name: string;
  title: string;
  type?: string;
  value?: string | number;
  optional?: boolean;
  options?: string[];
}) {
  return (
    <label>
      {title}
      {options ? (
        <select name={name} defaultValue={value} required={!optional}>
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      ) : (
        <input
          step={name === 'amount' ? '0.01' : undefined}
          name={name}
          type={type}
          defaultValue={value}
          required={!optional}
          min={type === 'number' ? (name === 'amount' ? 0.01 : 1) : undefined}
          maxLength={type === 'password' ? 128 : 254}
        />
      )}
    </label>
  );
}
function Grid({ columns, rows }: { columns: string[]; rows: ReactNode[][] }) {
  return (
    <div className="ent-scroll">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c ?? '—'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="ent-empty">No matching records</p>}
    </div>
  );
}
function Stats({ items, go }: { items: [string, number | string][]; go?: (s: string) => void }) {
  const icons = [Users, FileCheck2, BriefcaseBusiness, Headset, Clock3, Package, Wallet, Layers];
  return (
    <div className="ent-stats">
      {items.map(([name, n], i) => {
        const Icon = icons[i % 8];
        return (
          <button key={name} disabled={!go} onClick={() => go?.(name)}>
            <i>
              <Icon size={18} />
            </i>
            <span>
              {name}
              <b>{n}</b>
            </span>
            {go && <ChevronRight size={14} />}
          </button>
        );
      })}
    </div>
  );
}
function Audit({ rows }: { rows: EventRow[] }) {
  return (
    <Grid
      columns={['When', 'Account', 'Activity', 'Reference']}
      rows={rows.map((r) => [stamp(r.at), r.actor, r.event, r.target])}
    />
  );
}
function Gate({ activate, code }: { activate: boolean; code?: string }) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    const data = fields(e),
      password = data.get('password');
    setBusy(true);
    setError('');
    try {
      if (activate) {
        if (password !== data.get('confirm')) throw Error('Passwords must match');
        const result = await request<{ code: string }>('enterprise/activate', {
          token: location.hash.slice(1),
          password,
          accept: data.has('accept'),
        });
        location.replace('/org/' + result.code + '/login');
      } else {
        await request('auth/login', { code: code || data.get('code'), email: data.get('email'), password });
        location.replace('/enterprise');
      }
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  return (
    <div className="ent-gate">
      <form className="ent-panel" onSubmit={submit}>
        <Brand />
        <h1>{activate ? 'Activate your account' : 'Organization sign in'}</h1>
        {activate ? (
          <p>Use at least 12 characters, including uppercase, lowercase, a number and a symbol.</p>
        ) : (
          <>
            {code ? <strong>{code}</strong> : <Input name="code" title="Organization code" />}
            <Input name="email" type="email" title="Email" />
          </>
        )}
        <Input name="password" title="Password" type="password" />
        {activate && (
          <>
            <Input name="confirm" title="Confirm password" type="password" />
            <label>
              <input type="checkbox" name="accept" required /> I accept responsibility for protecting this
              account and following my organization’s access policy.
            </label>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {activate ? 'Activate account' : 'Sign in'}
        </button>
        <Link href="/">Back to LayaAsset</Link>
      </form>
    </div>
  );
}
function Terms({ modules, t }: { modules: string[]; t?: License }) {
  return (
    <>
      <div className="ent-fields">
        <Input
          title="Subscription"
          name="plan"
          value={t?.plan}
          options={['Trial', 'Basic', 'Professional', 'Enterprise', 'Custom']}
        />
        <Input title="User limit" type="number" name="seats" value={t?.seats || 10} />
        <Input name="expires" type="date" title="Valid through" value={t?.expires} />
      </div>
      <div className="ent-modules">
        {modules.map((m) => (
          <label key={m}>
            <input type="checkbox" name="modules" value={m} defaultChecked={!t || t.modules.includes(m)} />{' '}
            {m}
          </label>
        ))}
      </div>
    </>
  );
}
function terms(d: FormData) {
  return {
    modules: d.getAll('modules'),
    seats: Number(d.get('seats')),
    plan: d.get('plan'),
    expires: d.get('expires'),
  };
}
function PlatformView({
  p,
  page,
  go,
  act,
  q,
}: {
  p: Platform;
  page: string;
  go: (s: string) => void;
  act: Action;
  q: string;
}) {
  const [code, select] = useState('');
  const t = p.organizations.find((o) => o.code === code);
  const jobs = p.jobs.filter((j) => (j.to + ' ' + j.subject).toLowerCase().includes(q));
  if (page === 'Audit log') return <Audit rows={p.audit} />;
  if (page === 'Mail delivery')
    return (
      <>
        <form
          className="ent-panel"
          onSubmit={async (e) => {
            const el = e.currentTarget,
              d = fields(e);
            if (await act('mail', { action: 'Save', password: d.get('password') })) el.reset();
          }}
        >
          <h2>Mail settings</h2>
          <p>
            {p.sandbox
              ? 'Sandbox • Messages stay local'
              : p.configured
                ? p.enabled
                  ? 'Enabled'
                  : 'Disabled'
                : 'Not configured'}
          </p>
          <Input name="password" title="Mail Password" type="password" />
          <div className="ent-actions">
            <button className="primary">Save</button>
            {['Verify', 'Test', ...(p.configured ? [p.enabled ? 'Disable' : 'Enable'] : [])].map((action) => (
              <button
                key={action}
                type="button"
                onClick={() =>
                  act(
                    'mail',
                    { action },
                    action === 'Test'
                      ? 'Test queued'
                      : action === 'Verify'
                        ? (p.sandbox ? 'Sandbox rendering verified' : 'Transport verified')
                        : 'Updated',
                  )
                }
              >
                {action}
              </button>
            ))}
          </div>
        </form>
        <Grid
          columns={['Created', 'Recipient', 'Subject', 'Status', 'Attempts', 'Retry']}
          rows={jobs.map((j) => [
            stamp(j.created),
            j.to,
            j.subject,
            j.status,
            j.attempts,
            j.status === 'Failed' && (
              <button onClick={() => act('mail', { action: 'Retry', id: j._id })}>Retry</button>
            ),
          ])}
        />
      </>
    );
  if (page === 'New organization')
    return (
      <form
        className="ent-panel"
        onSubmit={async (e) => {
          const d = fields(e);
          if (
            await act(
              'organizations',
              { ...Object.fromEntries(d), ...terms(d) },
              'Organization created • Invitation queued',
            )
          )
            go('Organizations');
        }}
      >
        <h2>Company profile</h2>
        <div className="ent-fields">
          {[
            ['name', 'Company name'],
            ['code', 'Organization code'],
            ['industry', 'Industry'],
            ['address', 'Street address'],
            ['city', 'City'],
            ['country', 'Country'],
            ['contact', 'Administrator name'],
            ['admin', 'Administrator email'],
            ['phone', 'Phone'],
          ].map(([k, v]) => (
            <Input key={k} name={k} title={v} type={k === 'admin' ? 'email' : 'text'} />
          ))}
        </div>
        <h2>License and access</h2>
        <Terms modules={p.modules} />
        <button className="primary">Create and invite</button>
      </form>
    );
  const orgs = p.organizations;
  return (
    <>
      {page === 'Dashboard' && (
        <Stats
          items={[
            ['Organizations', orgs.length],
            ['Active', orgs.filter((o) => o.state === 'Active' && !o.expired).length],
            ['Pending', orgs.filter((o) => o.state === 'Pending').length],
            ['Users', orgs.reduce((n, o) => o.used + n, 0)],
          ]}
        />
      )}
      <div className="ent-actions">
        <h2>Organization directory</h2>
        <button className="primary" onClick={() => go('New organization')}>
          <Plus size={16} /> New organization
        </button>
      </div>
      <Grid
        columns={['Company', 'Code', 'Plan', 'Seats', 'Valid through', 'Status', 'License']}
        rows={orgs
          .filter((o) => (o.name + ' ' + o.code).toLowerCase().includes(q))
          .map((o) => [
            o.name,
            o.code,
            o.plan,
            o.used + ' / ' + o.seats,
            o.expires,
            o.expired ? 'Expired' : o.state,
            <button key={o.code} onClick={() => select(o.code)}>
              Manage
            </button>,
          ])}
      />
      {t && (
        <form
          key={code + t.revision}
          className="ent-panel"
          onSubmit={(e) => {
            const d = fields(e);
            void act('license', { code, revision: t.revision, action: 'Update', terms: terms(d) });
          }}
        >
          <h2>
            {t.name} • {t.license}
          </h2>
          <p>
            {t.contact} · {t.admin} · <a href={'/org/' + code + '/login'}>Sign-in page</a>
          </p>
          <Terms modules={p.modules} t={t} />
          <div className="ent-actions">
            {t.state !== 'Revoked' && (
              <>
                <button className="primary">Update license</button>
                {[
                  t.state === 'Active' ? 'Suspend' : t.state === 'Pending' ? 'Resend' : 'Resume',
                  'Revoke',
                ].map((action) => (
                  <button
                    type="button"
                    key={action}
                    onClick={() => {
                      if (action !== 'Revoke' || confirm('Permanently revoke this organization?'))
                        void act('license', { code, revision: t.revision, action });
                    }}
                  >
                    {action}
                  </button>
                ))}
              </>
            )}
            <button type="button" onClick={() => select('')}>
              Close
            </button>
          </div>
        </form>
      )}
    </>
  );
}

function Employees({ staff, act, q }: { staff: Staff; act: Action; q: string }) {
  const [selected, set] = useState<string[]>([]);
  const [add, toggle] = useState(false);
  const rows = staff.people.filter((p) =>
    [p.name, p.email, p.department, p.employeeId, p.site].join(' ').toLowerCase().includes(q),
  );
  const pool = rows.filter((p) => p.status === 'active' && p.role === 'employee');
  const released = pool.filter((p) => ['Active', 'Invited'].includes(p.access));
  const emails = pool.filter((p) => selected.includes(p.email)).map((p) => p.email);
  return (
    <>
      <Stats
        items={[
          ['Employees', rows.length],
          ['Released', released.length],
          ['Not released', pool.length - released.length],
          ['Activated', released.filter((p) => p.access === 'Active').length],
        ]}
      />
      <div className="ent-actions">
        <h2>Employee app management</h2>
        <button onClick={() => toggle(!add)}>{add ? 'Cancel' : '+ Add account'}</button>
      </div>
      {add && (
        <form
          className="ent-panel"
          onSubmit={async (e) => {
            const d = fields(e);
            if (!d.get('manager')) d.delete('manager');
            if (await act('people', Object.fromEntries(d), 'Account added')) toggle(false);
          }}
        >
          <div className="ent-fields">
            <Input name="name" title="Full name" />
            <Input name="email" title="Email" type="email" />
            <Input name="employeeId" title="Employee or partner ID" />
            <Input name="role" title="Role" options={staff.roles} />
            <Input name="designation" title="Designation" />
            <Input name="site" title="Site" />
            <Input name="department" title="Department" />
            <Input name="manager" title="Manager email (optional)" type="email" optional />
          </div>
          <p>Employee accounts wait for release. Other roles receive invitations immediately.</p>
          <button className="primary">Create account</button>
        </form>
      )}
      <div className="ent-actions">
        <label>
          <input
            type="checkbox"
            checked={!!pool.length && emails.length === pool.length}
            onChange={(e) => set(e.target.checked ? pool.map((p) => p.email) : [])}
          />{' '}
          Select all eligible employees
        </label>
        {['Release', 'Resend', 'Force logout', 'Revoke'].map((action) => (
          <button
            className={action === 'Release' ? 'primary' : ''}
            key={action}
            disabled={!emails.length}
            onClick={async () => {
              if (action === 'Revoke' && !confirm('Revoke selected accounts?')) return;
              if (await act('release', { action, emails }, 'Employee access updated')) set([]);
            }}
          >
            {action} ({emails.length})
          </button>
        ))}
      </div>
      <Grid
        columns={['Select', 'Employee', 'ID', 'Department', 'Role', 'Site', 'Employment', 'Access']}
        rows={rows.map((p) => [
          <input
            key={p.email}
            aria-label={p.name}
            type="checkbox"
            disabled={!pool.includes(p)}
            checked={emails.includes(p.email)}
            onChange={(e) =>
              set(e.target.checked ? [...emails, p.email] : emails.filter((v) => v !== p.email))
            }
          />,
          p.name,
          p.employeeId,
          p.department,
          p.role,
          p.site,
          p.status,
          p.access,
        ])}
      />
    </>
  );
}

function Register({
  data,
  page,
  q,
  act,
  account,
}: {
  data: Overview;
  page: string;
  q: string;
  act: Action;
  account: Account;
}) {
  const [add, toggle] = useState(false);
  const [detail, open] = useState('');
  const rule = data.rules.find((r) => r.kind === page);
  const source = (kind?: string) => data.records.find((g) => g.kind === kind)?.rows || [];
  const rows = (
    page === 'Approvals'
      ? data.records
          .flatMap((g) => g.rows)
          .filter(
            (row) => row.status === 'Pending' && data.rules.some((r) => r.kind === row.kind && r.approve),
          )
      : source(page)
  ).filter((row) =>
    [row.ref, row.title, row.notes, row.person, row.status].join(' ').toLowerCase().includes(q),
  );
  const current = rows.find((r) => r.ref === detail);
  const decisions = (row: Row) => {
    const r = data.rules.find((v) => v.kind === row.kind);
    const actions =
      row.status === 'Pending' && r?.approve && row.actor !== account.email
        ? ['Approve', 'Reject']
        : ['Visits', 'Tasks', 'Tickets'].includes(row.kind) &&
            !['customer', 'vendor'].includes(account.role) &&
            (r?.wide || row.kind !== 'Tickets')
          ? row.status === 'Ready'
            ? ['Start']
            : row.status === 'In progress'
              ? ['Complete']
              : []
          : [];
    return (
      <div className="ent-actions">
        {actions.map((action) => (
          <button
            key={action}
            onClick={() => {
              const reason = prompt(action + ' • Add a note');
              if (reason) void act('decision', { action, reason, kind: row.kind, ref: row.ref });
            }}
          >
            {action}
          </button>
        ))}
      </div>
    );
  };
  return (
    <>
      <div className="ent-actions">
        <h2>
          {page} · {rows.length}
        </h2>
        {rule?.write && (
          <button className="primary" onClick={() => toggle(!add)}>
            {add ? 'Cancel' : '+ New record'}
          </button>
        )}
      </div>
      {add && rule && (
        <form
          className="ent-panel"
          onSubmit={async (e) => {
            const d = fields(e);
            const body: Record<string, unknown> = { kind: page };
            for (const [k, v] of d)
              if (v)
                body[k] = k === 'amount' ? Math.round(Number(v) * 100) : k === 'quantity' ? Number(v) : v;
            if (await act('records', body, 'Record saved')) toggle(false);
          }}
        >
          <div className="ent-fields">
            <Input name="title" title="Name or subject" />
            {rule.parent && (
              <label>
                Source • {rule.parent}
                <input name="parent" list="source-refs" required placeholder="Select or enter reference" />
                <datalist id="source-refs">
                  {source(rule.parent)
                    .filter((r) => r.status === 'Ready' || (page === 'Visits' && r.status === 'In progress'))
                    .map((r) => (
                      <option key={r.ref} value={r.ref}>
                        {r.title} · {r.ref}
                      </option>
                    ))}
                </datalist>
              </label>
            )}
            {page === 'BOM' && (
              <label>
                Product
                <input name="product" list="product-list" required />
                <datalist id="product-list">
                  {source('Products').map((r) => (
                    <option key={r.ref} value={r.ref}>
                      {r.title}
                    </option>
                  ))}
                </datalist>
              </label>
            )}
            {rule.partner && (
              <Input name="partner" title={rule.partner + ' portal email (optional)'} type="email" optional />
            )}
            {rule.wide && (
              <Input
                name="person"
                type="email"
                title={page === 'Payroll' ? 'Employee email' : 'Employee email (optional)'}
                optional={page !== 'Payroll'}
              />
            )}
            {rule.amount && (
              <Input
                name="amount"
                type="number"
                title={page === 'Payroll' ? 'Hourly rate (₹)' : 'Amount (₹)'}
              />
            )}
            {rule.quantity && (
              <Input
                name="quantity"
                type="number"
                title={page === 'Leave' ? 'Days' : page === 'Daily reports' ? 'Hours' : 'Units'}
              />
            )}
            <Input
              name="date"
              title={page === 'Payroll' ? 'Date in pay month' : 'Effective date'}
              type="date"
              optional={page !== 'Payroll'}
            />
            <Input name="notes" title="Notes (optional)" optional />
          </div>
          <button className="primary">{rule.approval ? 'Submit for approval' : 'Save record'}</button>
        </form>
      )}
      <Grid
        columns={['Subject', 'Reference', 'Status', 'Employee', 'Value', 'Actions']}
        rows={rows.map((r) => [
          <button key={r.ref} onClick={() => open(r.ref)}>
            {r.title}
          </button>,
          r.ref,
          r.status,
          r.person,
          money(page === 'Purchase orders' ? r.cost : r.amount),
          decisions(r),
        ])}
      />
      {current && (
        <div className="ent-panel">
          <div className="ent-actions">
            <h2>{current.title}</h2>
            <button onClick={() => open('')}>Close</button>
          </div>
          <dl>
            {Object.entries(current)
              .filter(([, v]) => v != null)
              .map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{['amount', 'cost'].includes(k) ? money(Number(v)) : String(v)}</dd>
                </div>
              ))}
          </dl>
        </div>
      )}
    </>
  );
}

function Timer({ shift, act, required }: { shift?: Shift; act: Action; required: boolean }) {
  const [now, set] = useState(0);
  const [gps, locate] = useState(false);
  const [error, warn] = useState('');
  useEffect(() => {
    const id = setInterval(() => set(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const minutes = Math.max(
    0,
    Math.floor(
      (shift?.duration ??
        (shift
          ? (shift.paused ? Date.parse(shift.paused) : now) - Date.parse(shift.start) - shift.rest
          : 0)) / 60000,
    ),
  );
  const pad = (n: number) => String(n).padStart(2, '0');
  function punch(action: string) {
    warn('');
    if (!gps && !required) return void act('punch', { action });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => void act('punch', { action, latitude: coords.latitude, longitude: coords.longitude }),
      () => warn('Location unavailable. Check device permissions.'),
      { timeout: 10000 },
    );
  }
  return (
    <div className="ent-panel ent-clock">
      <div className="ent-actions">
        <strong>Today’s attendance</strong>
        <small>
          {!shift ? 'Not punched in' : shift.end ? 'Finished' : shift.paused ? 'On break' : 'Working'}
        </small>
      </div>
      <div
        className="ent-ring"
        style={{ background: 'conic-gradient(#287aff ' + Math.min(100, minutes / 4.8) + '%,#e9eef6 0)' }}
      >
        <span>
          {pad(Math.floor(minutes / 60))}:{pad(minutes % 60)}
          <small>Working hours</small>
        </span>
      </div>
      <div className="ent-actions">
        <span>Punch in · {time(shift?.start)}</span>
        <span>Punch out · {time(shift?.end)}</span>
      </div>
      {!shift?.end && (
        <>
          <div className="ent-actions">
            {(!shift ? ['In'] : shift.paused ? ['Resume'] : ['Out', 'Break']).map((a) => (
              <button key={a} className="primary" onClick={() => punch(a)}>
                {['In', 'Out'].includes(a) ? 'Punch ' + a : a}
              </button>
            ))}
          </div>
          <label>
            <input
              type="checkbox"
              disabled={required}
              checked={required || gps}
              onChange={(e) => locate(e.target.checked)}
            />{' '}
            Include current location
          </label>
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </div>
  );
}

function Business({
  account,
  data,
  page,
  go,
  act,
  q,
  staff,
}: {
  account: Account;
  data: Overview;
  page: string;
  go: (s: string) => void;
  act: Action;
  q: string;
  staff?: Staff;
}) {
  const shift = data.attendance.find((s) => s.email === account.email && (s.open || s.day === data.day));
  const counts = data.records;
  const p = data.profile;
  if (page === 'Employee access' && staff) return <Employees staff={staff} act={act} q={q} />;
  if (page === 'Audit log') return <Audit rows={data.audit} />;
  if (page === 'Attendance')
    return (
      <>
        {data.admin && data.modules.includes('HR') && (
          <details className="ent-panel">
            <summary>Office geofence · {data.fence ? data.fence.radius + ' m' : 'Optional location'}</summary>
            <form
              onSubmit={(e) => {
                const d = fields(e);
                void act('attendance-policy', {
                  fence: {
                    latitude: Number(d.get('latitude')),
                    longitude: Number(d.get('longitude')),
                    radius: Number(d.get('radius')),
                  },
                });
              }}
            >
              <div className="ent-fields">
                {(['latitude', 'longitude', 'radius'] as const).map((k) => (
                  <label key={k}>
                    {k === 'radius' ? 'Radius in metres' : k}
                    <input
                      required
                      name={k}
                      type="number"
                      step={k === 'radius' ? 1 : 'any'}
                      defaultValue={data.fence?.[k]}
                    />
                  </label>
                ))}
              </div>
              <div className="ent-actions">
                <button className="primary">Require location</button>
                <button type="button" onClick={() => act('attendance-policy', { fence: null })}>
                  Make optional
                </button>
              </div>
            </form>
          </details>
        )}
        {data.mobile && <Timer required={!!data.fence} shift={shift} act={act} />}
        <Grid
          columns={['Day', 'Employee', 'In', 'Out', 'Minutes']}
          rows={data.attendance
            .filter((s) => s.email.includes(q))
            .map((s) => [
              s.day,
              s.email,
              time(s.start),
              time(s.end),
              s.duration == null ? '—' : Math.floor(s.duration / 60000),
            ])}
        />
      </>
    );
  if (page === 'Profile')
    return (
      <div className="ent-panel">
        <h2>{p?.name || account.email}</h2>
        <p>
          {account.role} · {account.email}
        </p>
        <p>
          {data.org} · {data.code}
        </p>
        <p>
          {p?.department} {p?.site}
        </p>
        <p>
          {data.plan} · Valid through {data.expires}
        </p>
      </div>
    );
  if (page === 'Reports')
    return (
      <>
        <button onClick={() => window.print()}>Print / Save PDF</button>
        <Grid
          columns={['Register', 'Total records', 'Pending in view', 'Completed in view']}
          rows={counts.map((g) => [
            g.kind,
            g.count,
            g.rows.filter((r) => r.status === 'Pending').length,
            g.rows.filter((r) => ['Completed', 'Processed'].includes(r.status)).length,
          ])}
        />
      </>
    );
  if (['Work', 'Requests'].includes(page))
    return (
      <Stats
        go={go}
        items={counts
          .filter((g) =>
            (page === 'Work'
              ? ['Tasks', 'Tickets', 'Visits', 'Daily reports']
              : ['Leave', 'Expenses', 'On duty', 'Payroll']
            ).includes(g.kind),
          )
          .map((g) => [g.kind, g.count])}
      />
    );
  if (page !== 'Dashboard')
    return <Register key={page} data={data} page={page} act={act} account={account} q={q} />;
  const employee = data.mobile && account.role === 'employee';
  const which = employee
    ? ['Tickets', 'Tasks', 'Leave', 'Visits']
    : [
        'Leads',
        'Customers',
        'Quotations',
        'Sales orders',
        'Purchase orders',
        'Projects',
        'Tickets',
        'Payments',
      ];
  const chosen = counts.filter((g) => which.includes(g.kind));
  const stats = chosen.length ? chosen : counts.slice(0, 8);
  const shortcuts = ['Leave', 'Tickets', 'Expenses', 'Payroll', 'Daily reports', 'On duty', 'Profile'].filter(
    (k) => k === 'Profile' || counts.some((g) => g.kind === k),
  );
  const recent = counts
    .flatMap((g) => g.rows)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 8);
  return (
    <>
      <div className={'ent-panel ent-welcome' + (employee ? ' blue' : '')}>
        <i>
          <UserRound />
        </i>
        <div>
          <small>Welcome back</small>
          <h2>{p?.name || account.email.split('@')[0]}</h2>
          <p>{p ? p.designation + ' · ' + p.employeeId : data.org + ' · ' + account.role}</p>
        </div>
        {data.admin && (
          <button className="primary" onClick={() => go('Employee access')}>
            <Plus size={16} /> Manage accounts
          </button>
        )}{' '}
        {employee && <span>{data.day}</span>}
      </div>
      {employee && <Timer required={!!data.fence} shift={shift} act={act} />}
      <Stats go={go} items={stats.map((g) => [g.kind, g.count])} />
      {employee ? (
        <>
          <h2>Quick actions</h2>
          <div className="ent-short">
            {shortcuts.map((k, i) => {
              const Icon = [CalendarDays, Headset, Wallet, FileCheck2, ClipboardList, Clock3, UserRound][i];
              return (
                <button key={k} onClick={() => go(k)}>
                  <Icon size={18} />
                  {k}
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <div className="ent-two">
          <div className="ent-panel">
            <h2>Activity by register</h2>
            {stats.map((g) => (
              <div className="ent-bar" key={g.kind}>
                {g.kind}
                <progress value={g.count} max={Math.max(1, ...stats.map((r) => r.count))} />
                {g.count}
              </div>
            ))}
          </div>
          <div className="ent-panel">
            <h2>Subscription</h2>
            <strong>{data.plan}</strong>
            <p>
              {data.used} of {data.seats} accounts allocated
            </p>
            <progress value={data.used} max={data.seats} />
            <p>Valid through {data.expires}</p>
          </div>
        </div>
      )}
      <h2>Recent records</h2>
      <Grid
        columns={['Register', 'Subject', 'Status', 'Created']}
        rows={recent.map((r) => [
          <button key={r.ref} onClick={() => go(r.kind)}>
            {r.kind}
          </button>,
          r.title,
          r.status,
          stamp(r.at),
        ])}
      />
    </>
  );
}

export default function Enterprise() {
  const path = usePathname(),
    params = useParams<{ code?: string }>();
  const gate = path.endsWith('/activate') || path.endsWith('/login');
  const [account, setAccount] = useState<Account>(),
    [platform, setPlatform] = useState<Platform>(),
    [data, setData] = useState<Overview>(),
    [staff, setStaff] = useState<Staff>();
  const [page, select] = useState('Dashboard'),
    [busy, setBusy] = useState(false),
    [drawer, toggle] = useState(false);
  const [message, notify] = useState(''),
    [error, warn] = useState(''),
    [query, search] = useState('');
  const load = useCallback(async () => {
    const u = await request<Account>('auth/me');
    if (!u.code && u.role !== 'platform-admin') {
      location.replace('/');
      return;
    }
    if (u.role === 'platform-admin') setPlatform(await request<Platform>('enterprise/platform'));
    else {
      const d = await request<Overview>('enterprise/overview');
      if (d.admin) setStaff(await request<Staff>('enterprise/people'));
      setData(d);
    }
    setAccount(u);
  }, []);
  useEffect(() => {
    if (!gate)
      void Promise.resolve()
        .then(load)
        .catch((e) => {
          if (e.status === 401 || e.status === 403) location.replace('/');
          else warn(e.message);
        });
  }, [load, gate]);
  const act: Action = async (route, body, success = 'Saved') => {
    if (busy) return false;
    setBusy(true);
    notify('');
    warn('');
    try {
      await request('enterprise/' + route, body);
      await load();
      notify(success);
      return true;
    } catch (e) {
      warn((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  function go(next: string) {
    select(next);
    toggle(false);
    search('');
    warn('');
    window.scrollTo(0, 0);
  }
  const groups: Record<string, string[]> = { Workspace: ['Dashboard'] };
  if (platform) groups.Platform = ['Organizations', 'New organization', 'Mail delivery', 'Audit log'];
  if (data) {
    if (data.admin) groups.Workspace.push('Employee access');
    if (data.mobile || data.admin || account?.role.startsWith('hr-')) groups.Workspace.push('Attendance');
    if (data.rules.some((r) => r.approve)) groups.Workspace.push('Approvals');
    for (const rule of data.rules) (groups[rule.module] ??= []).push(rule.kind);
    groups.Account = ['Reports', 'Profile'];
    if (data.admin || account?.role === 'auditor') groups.Account.push('Audit log');
  }
  const mobile = data?.mobile && account?.role === 'employee';
  const q = query.trim().toLowerCase();
  const title =
    page === 'Dashboard'
      ? platform
        ? 'Platform overview'
        : account?.role === 'vendor'
          ? 'Vendor portal'
          : account?.role === 'customer'
            ? 'Customer portal'
            : 'Dashboard'
      : page;
  const navIcons: Record<string, typeof Users> = {
    Dashboard: LayoutDashboard,
    Organizations: Building2,
    'Employee access': Users,
    'Mail delivery': Mail,
    'Audit log': ShieldCheck,
    Attendance: Clock3,
    Approvals: FileCheck2,
    Profile: UserRound,
  };
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <main className={'ent' + (mobile ? ' ent-mobile' : '')} data-theme="light">
        {gate ? (
          <Gate activate={path.endsWith('/activate')} code={params.code} />
        ) : !account ? (
          <div className="ent-gate">
            <Brand />
            {error || 'Opening workspace…'}
          </div>
        ) : (
          <>
            {drawer && <button aria-label="Close menu" className="ent-scrim" onClick={() => toggle(false)} />}
            <aside className={drawer ? 'open' : ''}>
              <Brand />
              {Object.entries(groups).map(([group, links]) => (
                <section key={group}>
                  <small>{group}</small>
                  {links.map((link) => {
                    const Icon = navIcons[link] || BriefcaseBusiness;
                    return (
                      <button className={link === page ? 'selected' : ''} key={link} onClick={() => go(link)}>
                        <Icon size={16} />
                        {link}
                      </button>
                    );
                  })}
                </section>
              ))}
              {account.permissions.some((p) => p === 'dashboard.read' || p === 'equipment.request') && (
                <Link href="/">
                  <Monitor size={16} /> IT assets
                </Link>
              )}
            </aside>
            <div className="ent-main">
              <header>
                <button aria-label="Open menu" className="ent-menu" onClick={() => toggle(true)}>
                  <Menu size={19} />
                </button>
                <label>
                  <Search size={16} />
                  <input
                    placeholder="Search current list"
                    aria-label="Search current list"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                <span>{account.email}</span>
                <button
                  aria-label="Sign out"
                  onClick={async () => {
                    await request('auth/logout', {});
                    location.replace('/');
                  }}
                >
                  <LogOut size={16} />
                </button>
              </header>
              <article aria-busy={busy}>
                <h1>{title}</h1>
                {(message || error) && (
                  <div className="ent-notice" role={error ? 'alert' : 'status'}>
                    {error || message}
                    <button
                      onClick={() => {
                        notify('');
                        warn('');
                      }}
                    >
                      Dismiss
                    </button>
                  </div>
                )}
                {platform && <PlatformView p={platform} page={page} go={go} act={act} q={q} />}
                {data && (
                  <Business account={account} data={data} page={page} go={go} act={act} q={q} staff={staff} />
                )}
              </article>
              {mobile && (
                <footer>
                  {['Dashboard', 'Attendance', 'Work', 'Requests', 'Profile'].map((v, i) => {
                    const Icon = [LayoutDashboard, Clock3, BriefcaseBusiness, Smartphone, UserRound][i];
                    return (
                      <button key={v} className={page === v ? 'selected' : ''} onClick={() => go(v)}>
                        <Icon size={18} />
                        {i === 0 ? 'Home' : v}
                      </button>
                    );
                  })}
                </footer>
              )}
            </div>
          </>
        )}
      </main>
    </ThemeProvider>
  );
}
