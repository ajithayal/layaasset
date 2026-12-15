'use client';

import { useState, type ReactNode } from 'react';
import { Alert, Drawer, IconButton, Snackbar, useMediaQuery } from '@mui/material';
import { X } from 'lucide-react';
import { motion } from './design-system';

export function DetailDrawer({ open, close, label, children }: {
  open: boolean; close: () => void; label: string; children: ReactNode;
}) {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)', { noSsr: true });
  return <Drawer anchor="right" open={open} onClose={close} transitionDuration={reduced ? 0 : motion + 65}
    slotProps={{ paper: { role: 'dialog', 'aria-modal': true, 'aria-label': label, className: 'detail-drawer' } }}>
    <div className="detail-drawer-toolbar"><IconButton aria-label="Dismiss details" onClick={close}><X size={20} /></IconButton></div>
    {children}
  </Drawer>;
}

export function Feedback({ message, severity = 'success' }: { message: string; severity?: 'success' | 'info' }) {
  const [dismissed, setDismissed] = useState(false);
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)', { noSsr: true });
  return <Snackbar open={Boolean(message && !dismissed)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    autoHideDuration={6500} transitionDuration={reduced ? 0 : motion}
    onClose={(_, reason) => { if (reason !== 'clickaway') setDismissed(true); }}>
    <Alert severity={severity} variant="filled" onClose={() => setDismissed(true)}>{message}</Alert>
  </Snackbar>;
}
