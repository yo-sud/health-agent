'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getToken, getUser } from '@/lib/api';
import { AUTH0_ENABLED } from '@/lib/auth0-config';

export default function Home() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const checkSession = async () => {
      try {
        const token = getToken();
        if (token) {
          const user = await getUser();
          setIsLoading(false);
          router.replace('/dashboard');
        } else {
          setIsLoading(false);
          router.replace('/login');
        }
      } catch (error) {
        setIsLoading(false);
        router.replace('/login');
      }
    };
    checkSession();
  }, [router]);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#ffffff' }}>
      {isLoading && (
        <div className="ha-panel" style={{ textAlign: 'center', minWidth: 240, padding: '40px 20px' }}>
          <div className="ha-icon-box" style={{ width: '64px', height: '64px', margin: '0 auto 20px' }}>
            <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10" stroke-opacity="0.8"/>
              <path d="M8 12l4-8L8 8"></path>
            </svg>
          </div>
          <p className="muted" style={{ margin: '10px 0 0', color: '#6b7280' }}>Cargando sesión...</p>
        </div>
      )}
    </div>
  );
}