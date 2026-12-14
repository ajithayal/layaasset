'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Button, LinearProgress, Tab, Tabs } from '@mui/material';
import type { Api } from './equipment';
import {
  assetUrl,
  endpoint,
  fileData,
  labels,
  type Definitions,
  type Field,
  type ProfileAsset,
} from './profile-shared';

export default function AssetForm({
  api,
  defs,
  initial,
  clone,
  company,
  site,
}: {
  api: Api;
  defs: Definitions;
  initial?: ProfileAsset;
  clone?: boolean;
  company: string;
  site: string;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>(() => ({
    name: initial?.name ?? '',
    category: initial?.category ?? '',
    company: company || initial?.company || '',
    site: site || initial?.site || '',
    location: initial?.location ?? '',
    tag: clone ? '' : (initial?.tag ?? ''),
    serial: clone ? '' : (initial?.serial ?? ''),
    status: clone || initial?.draft ? 'available' : (initial?.status ?? 'available'),
  }));
  const [details, setDetails] = useState<Record<string, string>>(() => {
    const d = { currency: 'INR', ...initial?.details };
    if (clone) {
      for (const key of [
        'macAddresses',
        'imei',
        'osLicenseKey',
        'holder',
        'assignTo',
        'assignedDate',
        'expectedReturn',
        ...defs.categories.flatMap((c) =>
          c.fields.filter((f) => f.type === 'file' || f.type === 'secret').map((f) => f.key),
        ),
      ])
        delete (d as Record<string, string>)[key];
    }
    return d;
  });
  const [files, setFiles] = useState<Record<string, File>>({}),
    [step, setStep] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(
    !clone && initial ? { id: initial.assetId || initial._id, version: initial.version ?? 0 } : undefined,
  );
  const [duplicates, setDuplicates] = useState<Record<string, boolean>>({});
  const groups = [
    'Basic',
    'Identification',
    'Specifications',
    'Network',
    'Location',
    'Assignment',
    'Purchase & Finance',
    'Warranty & AMC',
    'Software',
    'Documents',
    'Custom fields',
  ];
  const group = groups[step],
    category = defs.categories.find((c) => c.name === values.category);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    const link = (e: MouseEvent) => {
      const a = (e.target as Element).closest('a[href]');
      if (a && !window.confirm('Leave without saving your changes?')) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', warn);
    document.addEventListener('click', link, true);
    return () => {
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('click', link, true);
    };
  }, [dirty]);
  useEffect(() => {
    let active = true;
    const t = setTimeout(() => {
      api<Record<string, boolean>>('profile/assets/check', {
        company: values.company,
        tag: values.tag,
        serial: values.serial,
        mac: details.macAddresses || '',
        id: clone ? undefined : initial?._id,
      })
        .then((v) => {
          if (active) setDuplicates(v);
        })
        .catch(() => {});
    }, 350);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [api, values.company, values.tag, values.serial, details.macAddresses, initial?._id, clone]);
  function change(key: string, value: string, core = false) {
    if (core && key === 'category') {
      const keep = new Set(
        Object.values(defs.sections)
          .flat()
          .map((f) => f.key),
      );
      setDetails((d) => Object.fromEntries(Object.entries(d).filter(([k]) => keep.has(k))));
    }
    setDirty(true);
    (core ? setValues : setDetails)((prev) => ({ ...prev, [key]: value }));
  }
  function input(f: Field, core = false) {
    const val = (core ? values : details)[f.key] ?? '';
    const ref = (
      { vendor: 'suppliers', amcVendor: 'suppliers', software: 'software', license: 'licenses' } as Record<
        string,
        string
      >
    )[f.key];
    const choices =
      f.options?.map((v) => ({ id: v, label: v })) ??
      (ref ? defs.links.filter((l) => l.register === ref) : undefined);
    return (
      <label key={f.key}>
        {f.label}
        {f.required ? ' *' : ''}
        {f.type === 'file' ? (
          <input
            type="file"
            accept="image/png,image/jpeg,application/pdf"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                setFiles((p) => ({ ...p, [f.key]: file }));
                setDirty(true);
              }
            }}
          />
        ) : choices ? (
          <select value={val} onChange={(e) => change(f.key, e.target.value, core)}>
            <option value="">Select…</option>
            {choices.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        ) : f.type === 'checkbox' ? (
          <input
            type="checkbox"
            checked={val === 'true'}
            onChange={(e) => change(f.key, String(e.target.checked), core)}
          />
        ) : (
          <input
            type={f.type === 'secret' ? 'password' : f.type}
            value={val}
            onChange={(e) => change(f.key, e.target.value, core)}
            min={f.type === 'number' ? 0 : undefined}
            step={f.type === 'number' ? 'any' : undefined}
          />
        )}
        {duplicates[f.key === 'macAddresses' ? 'mac' : f.key] && (
          <small role="alert">Already registered</small>
        )}
      </label>
    );
  }
  const core = (key: string, label: string, options?: string[]) =>
    input(
      { key, label, type: 'text', options, required: ['name', 'site', 'category', 'company'].includes(key) },
      true,
    );
  async function submit(draft: boolean, print = false) {
    setBusy(true);
    setError('');
    try {
      if (!draft) {
        for (const [key, index] of [
          ['name', 0],
          ['category', 0],
          ['company', 4],
          ['site', 4],
        ] as const) {
          if (!values[key]?.trim()) {
            setStep(index);
            throw Error('Enter ' + key + ' before saving.');
          }
        }
        for (const f of category?.fields ?? [])
          if (f.required && !details[f.key] && !files[f.key]) {
            setStep(2);
            throw Error('Enter ' + f.label + '.');
          }
      }
      const working = { ...details };
      let current = saved;
      async function write(isDraft: boolean) {
        const result = await api<{ id: string; version: number }>(
          current ? endpoint(current.id) + '/edit' : 'profile/assets',
          { ...values, details: working, version: current?.version, draft: isDraft },
        );
        current = result;
        setSaved(result);
      }
      if (Object.keys(files).length) {
        if (!current) await write(true);
        for (const [key, file] of Object.entries(files)) {
          const doc = await api<{ id: string }>(endpoint(current!.id) + '/attachments', {
            name: file.name,
            data: await fileData(file),
            field: key,
          });
          if (key.startsWith('attachment') === false) {
            working[key] = doc.id;
            setDetails((p) => ({ ...p, [key]: doc.id }));
          }
          setFiles((p) => {
            const next = { ...p };
            delete next[key];
            return next;
          });
        }
      }
      await write(draft);
      setDirty(false);
      router.push(assetUrl(current!.id) + (print ? '?labels=1' : ''));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const configured = category?.fields ?? [];
  return (
    <main className="main">
      <header className="intro">
        <div>
          <h1>{clone ? 'Clone asset' : initial ? 'Edit asset' : 'Add asset'}</h1>
          <p>{initial?.assetId && !clone ? initial.assetId : 'Asset ID is generated when published.'}</p>
        </div>
      </header>
      <LinearProgress variant="determinate" value={((step + 1) / groups.length) * 100} />
      <Tabs variant="scrollable" scrollButtons="auto" value={step} onChange={(_, v) => setStep(v)}>
        {groups.map((g) => (
          <Tab key={g} label={g} />
        ))}
      </Tabs>
      {error && <Alert severity="error">{error}</Alert>}
      <section className="panel audit-panel">
        <h2>{group}</h2>
        <div className="asset-fields">
          {group === 'Basic' && (
            <>
              {core('name', 'Asset name')}
              {core(
                'category',
                'Category',
                defs.categories.map((c) => c.name),
              )}
              {core(
                'status',
                'Status',
                Object.keys(labels).filter((k) => k !== 'disposed' || initial?.status === 'disposed'),
              )}
            </>
          )}
          {group === 'Identification' && (
            <>
              {core('tag', 'Asset tag')}
              {core('serial', 'Serial number')}
            </>
          )}
          {group === 'Location' && (
            <>
              {core('company', 'Company')}
              {core('site', 'Site')}
              {core('location', 'Location')}
            </>
          )}
          {(defs.sections[group] ?? []).map((f) => input(f))}
          {group === 'Specifications' &&
            configured.filter((f) => !f.key.startsWith('custom_')).map((f) => input(f))}
          {group === 'Custom fields' &&
            configured.filter((f) => f.key.startsWith('custom_')).map((f) => input(f))}
          {group === 'Documents' && (
            <label>
              Invoices, photos, manuals or warranty cards
              <input
                type="file"
                multiple
                accept="application/pdf,image/png,image/jpeg"
                onChange={(e) => {
                  setFiles((p) => ({
                    ...p,
                    ...Object.fromEntries(
                      Array.from(e.target.files ?? []).map((f) => ['attachment-' + f.name, f]),
                    ),
                  }));
                  setDirty(true);
                }}
              />
            </label>
          )}
        </div>
      </section>
      <div className="asset-actions">
        <Button disabled={!step} onClick={() => setStep(step - 1)}>
          Previous
        </Button>
        <Button disabled={step === groups.length - 1} onClick={() => setStep(step + 1)}>
          Next
        </Button>
        {(!initial || initial.draft || clone) && (
          <Button disabled={busy} onClick={() => void submit(true)}>
            Save draft
          </Button>
        )}
        <Button disabled={busy} variant="contained" onClick={() => void submit(false)}>
          Save
        </Button>
        <Button disabled={busy} onClick={() => void submit(false, true)}>
          Save &amp; print QR
        </Button>
      </div>
    </main>
  );
}
