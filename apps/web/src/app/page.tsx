'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getToken } from '@/lib/api';

export default function Home() {
  const router = useRouter();
  useEffect(() => {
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
