'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getToken } from '@/lib/api';
import { AUTH0_ENABLED } from '@/lib/auth0-config';

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // Si venimos del callback de Auth0 (?code=...&state=...), dejamos que el SDK termine el canje del token.
    if (AUTH0_ENABLED && params.has('code') && params.has('state')) return;
    router.replace(getToken() ? '/dashboard' : '/login');
  }, [router]);
  return (
    <div style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="ha-panel" style={{ textAlign: 'center', minWidth: 240 }}>
        <div className="ha-icon-box" style={{ margin: '0 auto 10px' }}>HA</div>
        <p className="muted" style={{ margin: 0 }}>Cargando...</p>
      </div>
    </div>
  );
}
