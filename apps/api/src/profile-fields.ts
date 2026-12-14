import { z } from 'zod';

export const fieldSchema = z.strictObject({
  key: z
    .string()
    .regex(/^[a-z][a-zA-Z0-9_]{0,50}$/)
    .refine((k) => !['constructor', 'prototype'].includes(k)),
  label: z.string().trim().min(1).max(80),
  type: z.enum(['text', 'number', 'date', 'dropdown', 'checkbox', 'file', 'secret']),
  required: z.boolean().default(false),
  options: z.array(z.string().min(1).max(100)).max(100).optional(),
});
export type Field = z.infer<typeof fieldSchema>;
function field(label: string, type: Field['type'] = 'text', options?: string[]): Field {
  const words = label.split(' ');
  return {
    key:
      words[0].toLowerCase() +
      words
        .slice(1)
        .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
        .join(''),
    label,
    type,
    required: false,
    options,
  };
}
const fields = (names: string) => names.split('|').map((n) => field(n));
export const sections: Record<string, Field[]> = {
  Basic: [
    ...fields('Subcategory|Manufacturer|Model|Description'),
    field('Asset type', 'dropdown', ['IT', 'Non-IT']),
    field('Condition', 'dropdown', ['New', 'Good', 'Fair', 'Damaged']),
  ],
  Identification: fields('Part number|Service tag|IMEI|Barcode'),
  Network: fields('IP address|Subnet|Gateway|Hostname|MAC addresses|Network zone'),
  Location: fields('Branch|Building|Floor|Room|Rack'),
  Assignment: [
    field('Assign to', 'dropdown', ['Employee', 'Department', 'Location']),
    field('Holder'),
    field('Assigned date', 'date'),
    field('Expected return', 'date'),
    field('Assignment remarks'),
  ],
  'Purchase & Finance': [
    ...fields('Vendor|PO number|Invoice number'),
    field('Invoice date', 'date'),
    field('Purchase date', 'date'),
    field('Purchase cost', 'number'),
    field('Currency'),
    field('Tax', 'number'),
    field('Depreciation', 'dropdown', ['SLM', 'WDV']),
    field('Useful life', 'number'),
    field('Salvage value', 'number'),
    field('Cost centre'),
  ],
  'Warranty & AMC': [
    field('Warranty start', 'date'),
    field('Warranty end', 'date'),
    field('Warranty type'),
    field('AMC vendor'),
    field('AMC start', 'date'),
    field('AMC end', 'date'),
    field('AMC cost', 'number'),
    field('Support contact'),
  ],
  Software: [field('Software'), field('License')],
};
const workstation = [
  ...fields('CPU|RAM|Storage type|Storage size|GPU|OS|OS version'),
  field('OS license key', 'secret'),
  field('Domain joined', 'checkbox'),
];
const network = fields('Ports|Firmware version|Management IP|VLANs');
export const defaults: [string, string, Field[]][] = [
  ['Laptop', 'LT', workstation],
  ['Desktop', 'DT', workstation],
  ['Workstation', 'WS', workstation],
  ['Server', 'SRV', fields('CPU sockets|CPU cores|RAM|Disks|RAID|NICs|Management IP|Rack position')],
  ['HPC', 'HPC', fields('CPU sockets|CPU cores|RAM|Disks|RAID|NICs|Management IP|Rack position')],
  ...(['Switch', 'Router', 'Firewall', 'Access Point'] as const).map((name, i): [string, string, Field[]] => [
    name,
    ['SW', 'RT', 'FW', 'AP'][i],
    network,
  ]),
  ['Printer', 'PR', fields('Print technology|Colour mode')],
  ['CCTV', 'CAM', fields('Resolution|Lens|Recorder')],
  ['UPS', 'UPS', fields('Power rating|Battery type')],
  ['Monitor', 'MON', fields('Screen size|Resolution')],
  ['Mobile', 'MOB', fields('OS|Storage size|Carrier')],
  ['Other', 'OTH', []],
];
