'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { clearSession, getUser } from '@/lib/api';

export function Nav() {
  const pathname = usePathname();
  const router = useRouter();
  const [email, setEmail] = useState('');

  useEffect(() => {
    setEmail(getUser()?.email || '');
  }, [pathname]);

  return (
    <div className="nav">
      <Link href="/dashboard" className={pathname === '/dashboard' ? 'active' : ''}>Inicio</Link>
      <Link href="/checkin" className={pathname === '/checkin' ? 'active' : ''}>Check-in</Link>
      <Link href="/consulta" className={pathname === '/consulta' ? 'active' : ''}>Resumen consulta</Link>
      <Link href="/chat" className={pathname === '/chat' ? 'active' : ''}>Modelo y CRM</Link>
      <span className="muted small" style={{ marginLeft: 'auto' }}>{email}</span>
      <button className="btn secondary" onClick={() => { clearSession(); router.push('/login'); }}>Salir</button>
    </div>
  );
}
