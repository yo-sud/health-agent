import './globals.css';
import type { Metadata } from 'next';
import { Auth0SessionProvider } from '@/components/Auth0SessionProvider';

export const metadata: Metadata = {
  title: 'Health Agent',
  description: 'Agente de apoyo en salud - MVP (no diagnóstico)',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <Auth0SessionProvider>
          <div className="container">{children}</div>
        </Auth0SessionProvider>
      </body>
    </html>
  );
}
