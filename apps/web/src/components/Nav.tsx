'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth0 } from '@auth0/auth0-react';
import { clearSession, getAuthProvider, getUser } from '@/lib/api';
import { AUTH0_ENABLED } from '@/lib/auth0-config';
import { Icon, type IconName } from '@/components/Icon';

const LINKS: { href: string; label: string; icon: IconName }[] = [
  { href: '/dashboard', label: 'Inicio', icon: 'grid' },
  { href: '/checkin', label: 'Check-in', icon: 'clipboard' },
  { href: '/consulta', label: 'Resumen consulta', icon: 'fileText' },
  { href: '/chat', label: 'Modelo y CRM', icon: 'chat' },
];

function initialsFrom(user: { full_name?: string; email?: string } | null): string {
  if (!user) return '';
  const base = (user.full_name || user.email || '').trim();
  if (!base) return '';
  const parts = base.split(/\s+/).filter(Boolean);
  if (parts.length >= 2 && !base.includes('@')) return (parts[0][0] + parts[1][0]).toUpperCase();
  return base.slice(0, 2).toUpperCase();
}

export function Nav() {
  const pathname = usePathname();
  const router = useRouter();
  const { logout } = useAuth0();
  const [user, setUser] = useState<{ full_name?: string; email?: string; role?: string } | null>(null);

  useEffect(() => {
    try {
      setUser(getUser());
    } catch {
      setUser(null);
    }
  }, [pathname]);

  function handleLogout() {
    const provider = getAuthProvider();
    clearSession();
    if (provider === 'auth0' && AUTH0_ENABLED) {
      try {
        logout({ logoutParams: { returnTo: window.location.origin } });
        return;
      } catch {
        // Si el SDK de Auth0 no está montado, caer al logout local.
      }
    }
    router.push('/login');
  }

  return (
    <nav className="ha-nav" aria-label="Navegación principal">
      <Link href="/dashboard" className="ha-nav-brand">
        <span className="ha-nav-logo"><Icon name="heartPulse" size={20} /></span>
        <span className="ha-nav-brand-text">
          <strong>Health Agent</strong>
          <small>Apoyo en salud</small>
        </span>
      </Link>

      <div className="ha-nav-links">
        {LINKS.map((item) => {
          const active = pathname === item.href || pathname?.startsWith(item.href + '/');
          return (
            <Link key={item.href} href={item.href} className={`ha-nav-link${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}>
              <Icon name={item.icon} size={16} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>

      <div className="ha-nav-user">
        <div className="ha-nav-user-chip">
          <span className="ha-nav-avatar">
            {user ? (initialsFrom(user) || <Icon name="user" size={15} />) : <Icon name="user" size={15} />}
          </span>
          <span className="ha-nav-email" title={user?.email || ''}>{user?.email || ''}</span>
          {user?.role === 'admin' && <span className="ha-role-pill">Admin</span>}
        </div>
        <button
          type="button"
          className="ha-logout-btn"
          onClick={handleLogout}
        >
          <Icon name="logout" size={15} />
          <span>Salir</span>
        </button>
      </div>
    </nav>
  );
}
