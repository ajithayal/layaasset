import type { Asset } from './catalog';
export type Field = { key: string; label: string; type: string; required?: boolean; options?: string[] };
export type Category = { _id: string; name: string; code: string; parent?: string; fields: Field[] };
export type Settings = { format: string; size: string; fields: string[]; phone: string };
export type Definitions = {
  categories: Category[];
  sections: Record<string, Field[]>;
  settings: Settings;
  links: { id: string; register: string; label: string }[];
};
export type ProfileAsset = Asset & {
  version: number;
  draft?: boolean;
  details: Record<string, string>;
  qr?: {
    value?: string;
    printedCount?: number;
    generatedAt?: string;
    lastPrintedAt?: string;
    lastPrintedBy?: string;
  };
};
export type EventRow = {
  _id: string;
  createdAt: string;
  action?: string;
  actor: string;
  reason: string;
  status: string;
  previous?: string;
  role?: string;
  changes?: { field: string; oldValue: string; newValue: string }[];
};
export type Profile = {
  asset: ProfileAsset;
  history: EventRow[];
  documents: { _id: string; name: string; mime: string; field?: string }[];
  assignments: { _id: string; type: string; holder: string; from: string; returned?: string }[];
  service: { _id: string; register: string; values: Record<string, string> }[];
};
export const sizes = ['50×25', '38×25', '100×50', 'A4'];
export const labelFields = ['logo', 'assetId', 'name', 'serial', 'category', 'site', 'phone'];
export const labels: Record<string, string> = {
  available: 'In stock',
  assigned: 'Assigned',
  'in-use': 'In use',
  reserved: 'Reserved',
  missing: 'Missing',
  maintenance: 'Under maintenance',
  retired: 'Retired',
  disposed: 'Disposed',
};
export const endpoint = (id: string) => 'profile/assets/' + encodeURIComponent(id);
export const assetUrl = (id: string) => '/asset-management/' + encodeURIComponent(id);
export function fileData(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(Error('Cannot read ' + file.name));
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.readAsDataURL(file);
  });
}
export function saveUrl(url: string, name: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
}
