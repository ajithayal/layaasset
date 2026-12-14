export const statuses = ['available', 'assigned', 'maintenance', 'retired', 'disposed','reserved','in-use','missing'] as const;
export type Status = typeof statuses[number];

const transitions: Record<Status, readonly Status[]> = {
  available: ['assigned', 'maintenance', 'retired'],
  assigned: ['available', 'maintenance'],
  maintenance: ['available', 'retired'],
  retired: ['disposed'],
  disposed: [], reserved:['available'], 'in-use':['available'], missing:['available','retired'],
};

export function canTransition(from: Status, to: Status) {
  return transitions[from].includes(to);
}
