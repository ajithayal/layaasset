'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button, Chip, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Skeleton } from '@mui/material';
import { DataGrid, type GridColDef, type GridDensity } from '@mui/x-data-grid';
import { AppWindow, LayoutGrid, List, Monitor, SearchX, Barcode, MapPin, UserRound } from 'lucide-react';
import { usePreference } from './sidebar';

export type Asset = {
  assetId?: string; _id: string; tag: string; name: string; category: string; location?: string; company?: string; site?: string;
  status: string; assignee?: string; serial?: string; reservation?: string;
};
export function AssetStatus({ asset }: { asset: Asset }) {
  const label = asset.reservation ? 'Reserved' : asset.status;
  const color = asset.reservation ? 'warning' : asset.status === 'available' ? 'success' :
    asset.status === 'maintenance' ? 'warning' : asset.status === 'assigned' ? 'info' : 'default';
  return <Chip size="small" label={label} color={color} variant="outlined" sx={{ textTransform: 'capitalize' }} />;
}
export function assetMatches(asset: Asset, query: string) {
  const needle = query.trim().toLowerCase();
  return !needle || [asset.assetId, asset.tag, asset.name, asset.category, asset.location, asset.serial, asset.assignee]
    .some(value => value?.toLowerCase().includes(needle));
}
const pageSize = 12;

import {LabelStudio} from './asset-labels';
import type {Api} from './equipment';
import type {Definitions,ProfileAsset} from './profile-shared';
export default function Catalog({ assets, pending, search, setSearch, open,api,company='',site='' }: {
  api?:Api;company?:string;site?:string;
  assets: Asset[]; pending: boolean; search: string; setSearch: (value: string) => void; open: (asset: Asset) => void;
}) {
  const [picked,setPicked]=useState<Set<string>>(new Set());
  const [defs,setDefs]=useState<Definitions>();
  const [labelError,setLabelError]=useState('');
  const [expanded,setExpanded]=useState('');
  useEffect(()=>{if(!api || !picked.size)return;let active=true;api<Definitions>('profile/asset-categories').then(v=>{if(active)setDefs(v);}).catch(e=>{if(active)setLabelError(e.message);});return ()=>{active=false;};},[api,picked]);
  const [view, setView] = usePreference('layaasset.catalog', 'cards', ['cards', 'list'] as const);
  const [density, setDensity] = useState<GridDensity>('standard');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [employee, setEmployee] = useState('');
  const [location, setLocation] = useState('');
  const [sort, setSort] = useState('tag');
  const [cardPage, setCardPage] = useState(0);
  const values = (key: 'category' | 'location' | 'assignee') =>
    Array.from(new Set(assets.map(asset => asset[key]).filter((value): value is string => Boolean(value)))).sort();
  const shown = assets.filter(asset => assetMatches(asset, search) && (!category || category === asset.category)
    && (!status || status === (asset.reservation ? 'reserved' : asset.status)) && (!employee || employee === asset.assignee)
    && (!location || location === asset.location))
    .sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : a.tag.localeCompare(b.tag, undefined, { numeric: true }));
  const page = Math.min(cardPage, Math.max(0, Math.ceil(shown.length / pageSize) - 1));
  const columns: GridColDef<Asset>[] = [
    {field:'expand',headerName:'',sortable:false,disableExport:true,width:65,renderCell:({row})=><Button aria-label={'Expand '+row.tag} aria-expanded={expanded===row._id} onClick={()=>setExpanded(expanded===row._id?'':row._id)}>{expanded===row._id?'−':'+'}</Button>},
    { field: 'tag', headerName: 'Asset tag', minWidth: 115 },
    { field: 'name', headerName: 'Asset name', flex: 1, minWidth: 160, renderCell: ({row})=><Link href={'/asset-management/'+encodeURIComponent(row.assetId||row._id)}>{row.name}</Link> },
    { field: 'category', headerName: 'Category', minWidth: 130 },
    { field: 'serial', headerName: 'Serial number', minWidth: 145 },
    { field: 'assignee', headerName: 'Assigned to', minWidth: 175 },
    { field: 'location', headerName: 'Location', minWidth: 130 },
    { field: 'status', headerName: 'Status', minWidth: 125, renderCell: ({ row }) => <AssetStatus asset={row} /> },
    { field: 'actions', headerName: 'Details', sortable: false, filterable: false, disableExport: true, width: 94,
      renderCell: ({ row }) => <Button size="small" onClick={() => open(row)}>View</Button> },
  ];
  return <section className="catalog">
    <header className="panel-header"><div><h2>Asset inventory</h2><p className="muted">{pending ? 'Loading inventory' : shown.length + ' matching assets'}</p></div>
      <ToggleButtonGroup value={view} exclusive size="small" aria-label="Inventory view"
        onChange={(_, value: 'cards' | 'list' | null) => { if (value) setView(value); }}>
        <ToggleButton value="cards" aria-label="Card view"><LayoutGrid size={17} /></ToggleButton>
        <ToggleButton value="list" aria-label="List view"><List size={17} /></ToggleButton>
      </ToggleButtonGroup></header>
    <div className="catalog-filters">
      <TextField size="small" label="Search assets" value={search} onChange={event => { setSearch(event.target.value); setCardPage(0); }} />
      {([
        ['Category', category, setCategory, values('category')], ['Status', status, setStatus, ['available', 'reserved', 'assigned', 'maintenance', 'retired', 'disposed']],
        ['Location', location, setLocation, values('location')], ['Employee', employee, setEmployee, values('assignee')],
      ] as const).map(([label, selected, set, options]) =>
        <TextField key={label} select size="small" label={label} value={selected} onChange={event => { set(event.target.value); setCardPage(0); }}>
          <MenuItem value="">All</MenuItem>{options.map(value => <MenuItem value={value} key={value}>{value}</MenuItem>)}
        </TextField>)}
      {view === 'cards' ? <TextField select size="small" label="Sort assets" value={sort} onChange={event => setSort(event.target.value)}>
        <MenuItem value="tag">Asset tag</MenuItem><MenuItem value="name">Asset name</MenuItem>
      </TextField> : <TextField select size="small" label="Table density" value={density} onChange={event => setDensity(event.target.value as GridDensity)}>
        <MenuItem value="compact">Compact</MenuItem><MenuItem value="standard">Standard</MenuItem><MenuItem value="comfortable">Comfortable</MenuItem>
      </TextField>}
    </div>
    {view === 'list' ? <div className="data-grid-frame"><DataGrid rows={shown} columns={columns} getRowId={row => row._id}
      density={density} loading={pending} showToolbar checkboxSelection disableRowSelectionExcludeModel onRowSelectionModelChange={m=>setPicked(new Set(Array.from(m.ids,String)))} disableRowSelectionOnClick
      pageSizeOptions={[10, 25, 50]} initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
      localeText={{ noRowsLabel: 'No assets match this view' }} /></div> : pending ?
      <div className="catalog-cards">{[0, 1, 2].map(key => <Skeleton key={key} variant="rounded" height={140} />)}</div> : shown.length ?
      <><div className="catalog-cards">
        {shown.slice(page * pageSize, (page + 1) * pageSize).map(asset => <article className="asset-card" key={asset._id}>
          <header>
            <div className="asset-icon">{/laptop|desktop|monitor/i.test(asset.category) ? <Monitor size={20} /> : <AppWindow size={20} />}</div>
            <div><h3><Link href={'/asset-management/'+encodeURIComponent(asset.assetId||asset._id)}>{asset.name}</Link></h3>
              <p className="muted">{asset.tag} · {asset.category}</p></div>
          </header>
          <p><Barcode size={15}/>{asset.serial || 'No serial number'}</p>
          <p><MapPin size={15}/>{asset.location || asset.site || 'No location'}</p>
          <p><UserRound size={15}/>{asset.assignee || 'Unassigned'}</p>
          <footer><AssetStatus asset={asset} /><Button size="small" onClick={() => open(asset)}>View details</Button></footer>
        </article>)}
      </div>{shown.length > pageSize && <div className="panel-header"><span>Page {page + 1} of {Math.ceil(shown.length / pageSize)}</span>
        <Stack direction="row" spacing={1}><Button disabled={page === 0} onClick={() => setCardPage(page - 1)}>Previous</Button>
          <Button disabled={(page + 1) * pageSize >= shown.length} onClick={() => setCardPage(page + 1)}>Next</Button></Stack></div>}</> :
      <div className="empty-state"><SearchX size={27} /><h3>No assets found</h3><p>Try another search or clear the inventory filters.</p></div>}
    {view==='list'&&expanded&&shown.filter(a=>a._id===expanded).map(a=><section key={a._id} className="audit-panel"><h3>{a.name}</h3><p>{[a.tag,a.serial,a.location,a.assignee].filter(Boolean).join(' · ')}</p><Link href={'/asset-management/'+encodeURIComponent(a.assetId||a._id)}>Open asset profile</Link></section>)}
    {view==='list'&&picked.size>0&&defs&&<LabelStudio items={assets.filter(a=>picked.has(a._id)) as ProfileAsset[]} settings={defs.settings} company={company} site={site}/>}
    {labelError&&<p role="alert">{labelError}</p>}
  </section>;
}
