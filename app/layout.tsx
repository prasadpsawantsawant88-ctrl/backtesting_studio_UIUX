import {LocalWorkspace} from "@/components/LocalWorkspace";
import type { Metadata } from 'next';
import '@fontsource-variable/inter/index.css';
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
      <body><LocalWorkspace><AppProvider><Shell>{children}</Shell></AppProvider></LocalWorkspace></body>
    </html>
  );
}
