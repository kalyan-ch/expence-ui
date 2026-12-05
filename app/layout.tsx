import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { Suspense } from 'react';
import { Nav } from '../components/Nav';
import './globals.css';
import { Providers } from './providers';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });

export const metadata: Metadata = {
  title: 'Expence',
  description: 'Personal finance tracker',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans antialiased">
        <Providers>
          {/* Pages read the shared ?month= from the URL; Next needs a Suspense boundary around that. */}
          <Suspense>
            <div className="min-h-screen md:flex">
              <Nav />
              <main className="min-w-0 flex-1">
                <div className="mx-auto max-w-6xl px-5 py-8 md:px-8 md:py-9">{children}</div>
              </main>
            </div>
          </Suspense>
        </Providers>
      </body>
    </html>
  );
}
