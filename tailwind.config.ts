import type { Config } from 'tailwindcss';

// Every colour is a CSS variable (see app/globals.css) so light and dark share component code.
const v = (name: string) => `var(--${name})`;
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        frame: v('frame'), surface: v('surface'), canvas: v('canvas'), line: v('border'), grid: v('grid'),
        ink: v('ink'), text: v('text'), body: v('text-body'), muted: v('muted'), icon: v('icon'),
        navy: v('navy'), 'nav-active': v('nav-active-bg'), 'tab-line': v('tab-underline'),
        primary: v('primary'), tooltip: v('tooltip'),
        coral: v('coral'), yellow: v('yellow'), plum: v('plum'), sage: v('sage'), blue: v('blue'),
        teal: v('teal-line'), redline: v('red-line'), gain: v('gain'), loss: v('loss'), warn: v('warn-text'), benchmark: v('benchmark'),
      },
      fontFamily: {
        sans: ['"Inter Variable"', '"Segoe UI"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        page: ['clamp(22px, 2.5vw, 32px)', '1.2'], section: ['18px', '25px'], big: ['clamp(24px, 2.35vw, 32px)', '1.2'], nav: ['14px', '20px'],
        base13: ['14px', '21px'], chip: ['13px', '19px'], tip: ['12px', '18px'], btn: ['13px', '20px'], code: ['13px', '20px'],
      },
      borderRadius: { pill: '4px', btn: '3px', mark: '2px' },
      boxShadow: { float: '0 6px 20px rgba(34,34,34,0.12)' },
    },
  },
  plugins: [],
};
export default config;
