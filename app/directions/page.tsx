import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const metadata = { title: 'Design concepts · Backtesting Studio' };

export default function Directions() {
  // Embed the bundled study at build time so no separate HTML request is needed.
  const study = readFileSync(join(process.cwd(), 'public/design.html'), 'utf8')
    .replace('<head>', '<head><base target="_top">')
    .replaceAll('location.hash', 'parent.location.hash')
    .replace('window.onhashchange=render;', "parent.addEventListener('hashchange',render);");
  return <main><h1 className="sr-only">Design comparison</h1><iframe title="Backtesting Studio design comparison" srcDoc={study}
    style={{display:'block',width:'100%',height:'100dvh',border:0}} /></main>;
}
