'use client';
import { useEffect, useState } from 'react';
import { Alert, Button, Dialog, DialogTitle, DialogContent, DialogActions, Skeleton, TextField } from '@mui/material';
import type { Api } from './equipment';
import type { Asset } from './catalog';
import Equipment, { EmbeddedPanel } from './equipment';
import ModuleWorkspace from './module-workspace';

type RecordRow = { _id: string; revision: number; values: Record<string,string> };
type RequestRow = { _id: string; stage: string; kind: string; employee: string; creator: string; manager: string; managerApprover?: string };
type Card = { id: string; label: string; stage: string; destinations: string[]; move: (dest: string, note: string) => Promise<unknown> };
type Board = { columns: string[]; cards: Card[] };
type Props = { entry: string; title: string; api: Api; email: string; permissions: string[] };
async function registerRows(api: Api, id: string) {
  const rows: RecordRow[] = [];
  for (let page = 0; ; page++) {
    const data = await api<{records: RecordRow[]; total: number}>('modules/' + id + '?page=' + page);
    rows.push(...data.records);
    if (!data.records.length || rows.length >= data.total) return rows;
  }
}
export function LicenseUsage({api}: {api: Api}) {
  const [records,setRecords] = useState<RecordRow[]>();
  const [error,setError] = useState('');
  useEffect(()=>{ let active=true; registerRows(api,'software-license-inventory').then(rows=>{if(active)setRecords(rows);}).catch(e=>{if(active)setError(e.message);}); return ()=>{active=false;}; },[api]);
  return <section className="panel audit-panel"><h2>License usage</h2>{error ? <Alert severity="error">{error}</Alert> : !records ? <Skeleton/> : records.length ? records.map(({_id,values:v})=><div key={_id}><strong>{v.product}</strong> · {v.used === undefined || v.used === '' ? 'Usage unrecorded' : v.used + ' used'} / {v.seats} seats {v.used && Number(v.seats)>0 && <progress aria-label={v.product+' seat usage'} value={v.used} max={v.seats}/>}</div>) : <p>No license entitlements recorded.</p>}</section>;
}
async function loadBoard({entry,api,email,permissions}: Props): Promise<Board> {
  if (entry === 'allocation') {
    const [assets,people] = await Promise.all([api<Asset[]>('assets'), api<string[]>('allocation/people')]);
    const columns = ['Available stock', ...people];
    return { columns, cards: assets.filter(a=>['assigned','available'].includes(a.status)).map(a=>({
      id:a._id,label:a.tag+' · '+a.name,stage:a.assignee || columns[0],
      destinations:a.reservation ? [] : a.status==='assigned' ? [columns[0]] : people,
      move:(dest,reason)=>api('assets/'+a._id+'/transition',{expected:a.status,status:dest===columns[0]?'available':'assigned',reason,...(dest!==columns[0] && {assignee:dest})})
    })) };
  }
  if (entry === 'maintenance') {
    const id='maintenance-work-orders';
    const columns=['Open','In progress','Resolved','Closed'];
    return { columns, cards:(await registerRows(api,id)).map(row=>({id:row._id,label:row.values.reference+' · '+row.values.assetTag,stage:row.values.status,
      destinations:columns.filter(c=>c!==row.values.status),move:dest=>api('modules/'+id,{action:'update',id:row._id,revision:row.revision,values:{...row.values,status:dest}})})) };
  }
  const columns=['Pending manager','Pending IT','Approved','Rejected'];
  const {requests}=await api<{requests: RequestRow[]}>('equipment/requests');
  return {columns,cards:requests.filter(r=>['manager','it','approved','rejected'].includes(r.stage)).map(r=>{
    const allowed=email!==r.creator && email!==r.employee && (r.stage==='manager' && r.manager===email || r.stage==='it' && permissions.includes('equipment.manage') && email!==r.managerApprover);
    const next=r.stage==='manager'?columns[1]:columns[2];
    return {id:r._id,label:r.employee+' · '+r.kind,stage:columns[['manager','it','approved','rejected'].indexOf(r.stage)],
      destinations:allowed?[next,'Rejected']:[],move:(dest,note)=>api('equipment/requests/'+r._id+'/action',{action:dest==='Rejected'?'reject':'approve',note})};
  })};
}

export default function PhaseTools(props:Props) {
  return props.entry==='reports' ? <Reports api={props.api}/> : <WorkflowBoard {...props}/>;
}
function WorkflowBoard({entry,title,api,email,permissions}:Props) {
  const [board,setBoard]=useState<Board>();
  const [error,setError]=useState('');
  const [move,setMove]=useState<{card:Card; dest:string}>();
  const [busy,setBusy]=useState(false);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{let active=true; loadBoard({entry,title,api,email,permissions}).then(data=>{if(active)setBoard(data);}).catch(e=>{if(active)setError(e.message);});return ()=>{active=false;};},[entry,title,api,email,permissions,revision]);
  return <EmbeddedPanel.Provider value><main className="main"><h1>{title}</h1>{error && <Alert severity="error">{error}</Alert>}
    {!board && !error && <Skeleton height={180}/>}<div className="phase-board">{board?.columns.map(stage=><section key={stage} className="panel audit-panel"
      onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault(); const card=board.cards.find(c=>c.id===e.dataTransfer.getData('text/plain')); if(card?.destinations.includes(stage))setMove({card,dest:stage});}}>
      <h2>{stage}</h2>{!board.cards.some(c=>c.stage===stage) && <p>No items</p>}
      {board.cards.filter(c=>c.stage===stage).map(card=><article key={card.id} draggable={!!card.destinations.length} onDragStart={e=>e.dataTransfer.setData('text/plain',card.id)}>
        <strong>{card.label}</strong>{!!card.destinations.length && <select aria-label={'Move '+card.label} value="" onChange={e=>setMove({card,dest:e.target.value})}><option value="">Move to…</option>{card.destinations.map(d=><option key={d}>{d}</option>)}</select>}</article>)}</section>)}</div></main>
    {entry==='approvals' && <Equipment api={api} email={email} manage={permissions.includes('equipment.manage')} label="Create Request" onChange={()=>setRevision(n=>n+1)}/>}
    {entry==='maintenance' && <ModuleWorkspace route="maintenance-work-orders" title="Work orders" api={api} onChange={()=>setRevision(n=>n+1)} key={revision}/>}
    <Dialog open={!!move} onClose={()=>!busy && setMove(undefined)}><form onSubmit={async e=>{e.preventDefault();if(!move)return;const note=String(new FormData(e.currentTarget).get('note'));setBusy(true);
      try{await move.card.move(move.dest,note);setError('');}catch(ex){setError((ex as Error).message);}finally{setMove(undefined);setBusy(false);setRevision(n=>n+1);}}}>
      <DialogTitle>Move to {move?.dest}</DialogTitle><DialogContent><p>{move?.card.label}</p><TextField required name="note" label="Reason" slotProps={{htmlInput:{maxLength:120}}}/></DialogContent>
      <DialogActions><Button disabled={busy} onClick={()=>setMove(undefined)}>Cancel</Button><Button type="submit" disabled={busy}>Confirm</Button></DialogActions></form></Dialog></EmbeddedPanel.Provider>;
}
type Snapshot = {assets: Asset[]; licenses: Record<string,string>[]; history: unknown[]};
function csv(rows: string[][]) {
  return rows.map(row=>row.map(value=>'"'+(/^[=+@\-\t\r]/.test(value)?"'":'')+value.replaceAll('"','""')+'"').join(',')).join('\r\n');
}
function readCsv(input:string) {
  const rows:string[][]=[];let row:string[]=[],field='',quoted=false;
  const text=input.replace(/^\uFEFF/,'');
  for(let i=0;i<text.length;i++){const ch=text[i];
    if(ch==='"'){if(quoted && text[i+1]==='"'){field+='"';i++;}else quoted=!quoted;}
    else if(ch===',' && !quoted){row.push(field);field='';}
    else if(ch==='\n' && !quoted){row.push(field.replace(/\r$/,''));rows.push(row);row=[];field='';}else field+=ch;
  }
  if(quoted)throw Error('Unclosed CSV quote');
  if(field || row.length)rows.push([...row,field.replace(/\r$/,'')]);
  const header=rows.shift()?.join(',');
  if(header!=='tag,name,type,user,status')throw Error('Expected tag,name,type,user,status');
  return rows.filter(r=>r.some(Boolean)).map(r=>{if(r.length!==5)throw Error('Expected five columns per asset');
    const [tag,name,type,user,status]=r;return {tag,name,type,user,status:({'In use':'assigned',Repair:'maintenance'} as Record<string,string>)[status]??status.toLowerCase()};});
}
function Reports({api}:{api:Api}) {
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  async function run(job:()=>Promise<void>){setError('');setNotice('');setBusy(true);try{await job();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
  async function download(kind:string){const data=await api<Snapshot>('reports/snapshot');
    const content=kind==='json'?JSON.stringify(data,null,2):kind==='assets'?csv([['tag','name','type','user','status'],...data.assets.map(a=>[a.tag,a.name,a.category,a.assignee??'',a.status])]):csv([['software','seats','used','expires'],...data.licenses.map(l=>[l.product,l.seats,l.used??'',l.due??''])]);
    const url=URL.createObjectURL(new Blob([content],{type:kind==='json'?'application/json':'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=kind==='json'?'layaasset-inventory.json':kind+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  return <main className="main"><h1>Reports &amp; Analytics</h1>{error && <Alert severity="error">{error}</Alert>}{notice && <Alert severity="success">{notice}</Alert>}
    <section className="panel audit-panel"><h2>Export inventory</h2>{['assets','licenses','json'].map((k,i)=><Button disabled={busy} key={k} onClick={()=>void run(()=>download(k))}>{['Assets CSV','Licenses CSV','Inventory snapshot JSON'][i]}</Button>)}</section>
    <section className="panel audit-panel"><h2>Import assets</h2><p>CSV columns in order: tag, name, type, user, status. Up to 1,000 new assets per file.</p><label>Asset CSV <input disabled={busy} type="file" accept=".csv" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void run(async()=>{if(file.size>1000000)throw Error('File exceeds 1 MB');const rows=readCsv(await file.text());const r=await api<{count:number}>('reports/import',rows);setNotice(r.count+' assets imported.');});}}/></label></section></main>;
}
