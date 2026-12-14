import { notFound } from 'next/navigation';
import Workspace from '../workspace';
import { menuForPath, routes } from '../navigation';

import { mainMenu, mainEntry } from '../main-menu';

export const dynamicParams = false;
export function generateStaticParams() {
  return [{ menu: [] }, { menu: ['overview'] }, ...mainMenu.filter(item => !routes.some(route => route.path === item.route)).map(item => ({menu:[item.key]})), ...routes.map(route => ({ menu: route.path.slice(1).split('/') }))];
}

export default async function Page({ params }: { params: Promise<{ menu?: string[] }> }) {
  const path = '/' + ((await params).menu ?? []).join('/');
  if (!mainEntry(path) && !menuForPath(path)) notFound();
  return <Workspace />;
}
