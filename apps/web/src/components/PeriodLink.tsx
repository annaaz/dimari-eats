'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { ComponentProps } from 'react';

type Props = Omit<ComponentProps<typeof Link>, 'href'> & { href: string };

export default function PeriodLink({ href, ...props }: Props) {
  const searchParams = useSearchParams();
  const period = new URLSearchParams();
  const from = searchParams.get('from');
  const to = searchParams.get('to');
  if (from) period.set('from', from);
  if (to) period.set('to', to);
  const query = period.toString();
  return <Link href={`${href}${query ? `?${query}` : ''}`} {...props} />;
}
