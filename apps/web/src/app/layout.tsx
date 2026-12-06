import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'BIGOLABS RANKR | Enterprise Coding Assessment & Examination Platform',
  description:
    'Multi-tenant enterprise online coding assessment, isolated sandbox evaluation, and privacy-first proctoring platform by BIG-O Labs.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
