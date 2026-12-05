import type { Metadata } from 'next';
import { AppRouterCacheProvider } from '@mui/material-nextjs/v16-appRouter';
import './globals.css';
export const metadata: Metadata = {
  icons: { icon: '/branding/favicon.svg', apple: '/branding/apple-touch-icon.png' },
  title: 'LayaAsset | IT Asset Management',
  description: 'Manage inventory, assignments and the asset lifecycle.',
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><AppRouterCacheProvider>{children}</AppRouterCacheProvider></body></html>;
}
