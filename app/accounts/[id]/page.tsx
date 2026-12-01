'use client';

import { useParams } from 'next/navigation';
import { AccountDetail } from './AccountDetail';

export default function AccountPage() {
  const { id } = useParams<{ id: string }>();
  return <AccountDetail id={id} />;
}
