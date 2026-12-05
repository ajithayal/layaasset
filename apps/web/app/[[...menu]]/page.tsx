import { notFound } from 'next/navigation';
import Workspace from '../workspace';
import { menuForPath, routes } from '../navigation';

export const dynamicParams = false;
export function generateStaticParams() {
  return [{ menu: [] }, { menu: ['overview'] }, ...routes.map(route => ({ menu: route.path.slice(1).split('/') }))];
}

export default async function Page({ params }: { params: Promise<{ menu?: string[] }> }) {
  const path = '/' + ((await params).menu ?? []).join('/');
  if (!menuForPath(path)) notFound();
  return <Workspace />;
}
