'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { getSession, homeFor } from '../lib/api';

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    const s = getSession();
    const home = s ? homeFor(s.staff.role) : '/login';
    if (home.startsWith('http')) window.location.assign(home);
    else router.replace(home);
  }, [router]);
  return null;
}
