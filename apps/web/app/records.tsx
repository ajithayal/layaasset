'use client';
import { DetailDrawer, Feedback } from './interaction';

import { useEffect, useState } from 'react';
import { Alert, Button, Chip, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { ModulePanel, nonempty, readForm, type Api } from './equipment';

type RecordRow = {
  _id: string; number?: string; supplier?: string; date?: string; company?: string; taxableMinor?: number;
  totalMinor?: number; taxMinor?: number; currency?: string; assetIds?: { tag: string; serial?: string; assignee?: string }[];
  employeeId?: string; name?: string; email?: string; manager?: string; status?: string; department?: string; site?: string;
};

const invoiceFields = [
  ['number', 'Invoice number'], ['date', 'Invoice date', 'date'], ['supplier', 'Supplier'], ['company', 'Company'],
  ['supplierGstin', 'Supplier GSTIN'], ['companyGstin', 'Company GSTIN'], ['category', 'Category'],
  ['description', 'Description'], ['quantity', 'Quantity', 'number'], ['unit', 'Unit price', 'number'],
  ['cgst', 'CGST', 'number'], ['sgst', 'SGST', 'number'], ['igst', 'IGST', 'number'], ['currency', 'Currency'],
  ['warranty', 'Warranty reference'], ['tags', 'Asset tags (comma-separated)'], ['remarks', 'Remarks'],
];
const employeeFields = [
  ['employeeId', 'Employee ID'], ['name', 'Employee name'], ['email', 'Official email', 'email'],
  ['manager', 'Reporting manager email', 'email'], ['company', 'Company'], ['department', 'Department'],
  ['designation', 'Designation'], ['phone', 'Contact number'], ['site', 'Site'], ['location', 'Location'],
  ['joiningDate', 'Joining date', 'date'], ['lastWorkingDate', 'Last working date', 'date'],
];
const required = ['number', 'date', 'supplier', 'quantity', 'unit', 'currency', 'employeeId', 'name', 'email', 'manager'];
const money = (value: number | undefined, currency?: string) => ((value ?? 0) / 100).toFixed(2) + ' ' + (currency ?? '');

export default function Records({ api, label, invoices }: { api: Api; label: string; invoices: boolean }) {
  const [rows, setRows] = useState<RecordRow[]>([]);
  const [query, setQuery] = useState(() => typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('q') ?? '');
  const [from, setFrom] = useState('');
  const [until, setUntil] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<RecordRow>();
  const [creating, setCreating] = useState(label === 'Add Invoice');
  const endpoint = invoices ? 'invoices' : 'employees';
  const fields = invoices ? invoiceFields : employeeFields;
  useEffect(() => {
    let active = true;
    api<RecordRow[]>(endpoint).then(value => { if (active) setRows(value); })
      .catch(cause => { if (active) setError(cause.message); }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [api, endpoint]);
  const searching = query.trim().toLowerCase();
  const shown = rows.filter(row => (!from || (row.date ?? '') >= from) && (!until || (row.date ?? '') <= until)
    && [row.number, row.supplier, row.name, row.email, row.employeeId, row.company, row.department,
      ...(row.assetIds ?? []).flatMap(asset => [asset.tag, asset.serial, asset.assignee])]
      .some(value => value?.toLowerCase().includes(searching)));
  const columns: GridColDef<RecordRow>[] = invoices ? [
    { field: 'number', headerName: 'Invoice', minWidth: 125 },
    { field: 'supplier', headerName: 'Supplier', minWidth: 145, flex: 1 },
    { field: 'date', headerName: 'Date', minWidth: 110 },
    { field: 'company', headerName: 'Company', minWidth: 130 },
    { field: 'taxable', headerName: 'Taxable amount', minWidth: 145, valueGetter: (_, row) => money(row.taxableMinor, row.currency) },
    { field: 'tax', headerName: 'Tax', minWidth: 115, valueGetter: (_, row) => money(row.taxMinor, row.currency) },
    { field: 'amount', headerName: 'Total', minWidth: 135, valueGetter: (_, row) => money(row.totalMinor, row.currency) },
    { field: 'assets', headerName: 'Linked assets', minWidth: 175, flex: 1, valueGetter: (_, row) => row.assetIds?.map(x => x.tag).join(', ') },
    { field: 'detail', headerName: 'Details', width: 95, sortable: false, renderCell: ({ row }) => <Button onClick={() => setSelected(row)}>View</Button> },
  ] : [
    { field: 'employeeId', headerName: 'Employee ID', minWidth: 130 },
    { field: 'name', headerName: 'Employee', minWidth: 145, flex: 1 },
    { field: 'email', headerName: 'Email', minWidth: 195, flex: 1 },
    { field: 'department', headerName: 'Department', minWidth: 135 },
    { field: 'status', headerName: 'Status', minWidth: 130, renderCell: ({ row }) => <Chip label={row.status} size="small" /> },
  ];
  return <ModulePanel title={label} description={invoices ? 'Register existing invoices and link inventory records.' : 'Maintain employee identity and reporting relationships.'}>
    <Stack spacing={2}>
      {error && <Alert severity="error">{error}</Alert>}{notice && <Feedback message={notice} />}
      {label === 'Invoice Dashboard' && <div className="cards">
        <div className="card"><span>Invoices</span><strong>{rows.length}</strong></div>
        <div className="card"><span>Linked asset references</span><strong>{rows.reduce((sum, row) => sum + (row.assetIds?.length ?? 0), 0)}</strong></div>
        {Array.from(new Set(rows.map(row => row.currency))).map(currency => <div key={currency} className="card"><span>Registered total</span>
          <strong>{money(rows.filter(row => row.currency === currency).reduce((sum, row) => sum + (row.totalMinor ?? 0), 0), currency)}</strong></div>)}
      </div>}
      {creating && <form className="panel audit-panel" onSubmit={async event => {
        const values = nonempty(readForm(event));
        setBusy(true); setError(''); setNotice('');
        try {
          const { quantity, unit, cgst, sgst, igst, tags, ...rest } = values;
          const minor = (value?: string) => Math.round(Number(value ?? '0') * 100);
          await api(endpoint, invoices ? { ...rest, quantity: Number(quantity), unitMinor: minor(unit),
            cgstMinor: minor(cgst), sgstMinor: minor(sgst), igstMinor: minor(igst), assetTags: tags?.split(',').map(x => x.trim()).filter(Boolean) ?? [] } : values);
          setRows(await api<RecordRow[]>(endpoint)); setCreating(false); setNotice(invoices ? 'Invoice registered.' : 'Employee registered.');
        } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save record'); }
        finally { setBusy(false); }
      }}><Stack spacing={2}><h2>{invoices ? 'Register invoice' : 'Add employee'}</h2>
        <div className="equipment-fields">{fields.map(([name, text, type]) => <TextField key={name} name={name} label={text} type={type}
          required={required.includes(name)} defaultValue={name === 'currency' ? 'INR' : name === 'quantity' ? 1 : undefined}
          slotProps={{ inputLabel: { shrink: true }, htmlInput: type === 'number' ? { min: 0, step: name === 'quantity' ? 1 : '0.01' } : undefined }} />)}
          {!invoices && <TextField name="status" label="Employment status" select defaultValue="active">
            {['active', 'inactive', 'resigned', 'terminated'].map(status => <MenuItem value={status} key={status}>{status}</MenuItem>)}
          </TextField>}</div>
        <Stack direction="row" spacing={1}><Button type="submit" variant="contained" disabled={busy}>Save record</Button>
          <Button onClick={() => setCreating(false)}>Cancel</Button></Stack>
      </Stack></form>}
      <section className="panel"><div className="panel-header">
        <TextField size="small" label={invoices ? 'Search invoices' : 'Search employees'} value={query} onChange={event => setQuery(event.target.value)} />
        {invoices && <><TextField size="small" type="date" label="From date" value={from} onChange={event => setFrom(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" type="date" label="Through date" value={until} onChange={event => setUntil(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} /></>}
        <Button onClick={() => setCreating(true)}>{invoices ? 'Add invoice' : 'Add employee'}</Button>
      </div><div style={{ height: 450 }}>
        <DataGrid rows={shown} columns={columns} loading={busy} getRowId={row => row._id} disableRowSelectionOnClick sx={{ border: 0 }} />
      </div></section>
    </Stack>
    <DetailDrawer open={Boolean(selected)} close={() => setSelected(undefined)} label="Invoice details">
      {selected && <><DialogTitle>Invoice {selected.number}</DialogTitle><DialogContent>
        <dl className="detail-facts">{Object.entries({
          Supplier: selected.supplier, Company: selected.company, Date: selected.date,
          Taxable: money(selected.taxableMinor, selected.currency), Tax: money(selected.taxMinor, selected.currency),
          Total: money(selected.totalMinor, selected.currency), Assets: selected.assetIds?.map(asset => asset.tag).join(', '),
        }).map(([name,value]) => <div key={name}><dt>{name}</dt><dd>{value || '—'}</dd></div>)}</dl>
        <p className="dashboard-empty">Document uploads are pending secure storage.</p>
      </DialogContent><DialogActions><Button onClick={() => setSelected(undefined)}>Close</Button></DialogActions></>}
    </DetailDrawer>  </ModulePanel>;
}
