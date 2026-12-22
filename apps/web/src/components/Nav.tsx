'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { clearSession, getUser } from '@/lib/api';

export function Nav() {
  const pathname = usePathname();
  const router = useRouter();
  const user = getUser();
  return (
    <div className="nav">
      <Link href="/dashboard" className={pathname === '/dashboard' ? 'active' : ''}>Inicio</Link>
      <Link href="/checkin" className={pathname === '/checkin' ? 'active' : ''}>Check-in</Link>
      <Link href="/consulta" className={pathname === '/consulta' ? 'active' : ''}>Resumen consulta</Link>
      <Link href="/chat" className={pathname === '/chat' ? 'active' : ''}>Probar modelo</Link>
      <span className="muted small" style={{ marginLeft: 'auto' }}>{user?.email || ''}</span>
      <button className="btn secondary" onClick={() => { clearSession(); router.push('/login'); }}>Salir</button>
    </div>
  );
}
