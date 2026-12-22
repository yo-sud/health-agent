import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Health Agent',
  description: 'Agente de apoyo en salud - MVP (no diagn?stico)',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <div className="container">{children}</div>
      </body>
    </html>
  );
}
