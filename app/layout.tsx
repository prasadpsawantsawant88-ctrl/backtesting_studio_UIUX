import type { Metadata } from 'next';
import '@fontsource/nunito-sans/300.css';
import '@fontsource/nunito-sans/400.css';
import '@fontsource/nunito-sans/600.css';
import '@fontsource/jetbrains-mono/400.css';
import './globals.css';
import { AppProvider } from '@/lib/state';
import { Shell } from '@/components/Shell';

export const metadata: Metadata = { title: 'Backtesting Studio', description: 'Historical trading-strategy research. No live trading.' };

// Apply the stored or OS theme before first paint to avoid a flash.
const THEME_SCRIPT = `try{var t=localStorage.getItem('theme');var d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.dataset.theme=d?'dark':'light'}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} /></head>
      <body><AppProvider><Shell>{children}</Shell></AppProvider></body>
    </html>
  );
}
