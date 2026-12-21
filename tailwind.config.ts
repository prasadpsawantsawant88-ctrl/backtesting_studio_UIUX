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
        sans: ['"Nunito Sans"', 'Mulish', '"Segoe UI"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        page: ['28px', '36px'], section: ['16px', '22px'], big: ['36px', '44px'], nav: ['14.5px', '39px'],
        base13: ['13.5px', '20px'], chip: ['12.5px', '20px'], tip: ['11px', '17px'], btn: ['13px', '20px'], code: ['13px', '20px'],
      },
      borderRadius: { pill: '4px', btn: '3px', mark: '2px' },
      boxShadow: { float: '0 6px 20px rgba(34,34,34,0.12)' },
    },
  },
  plugins: [],
};
export default config;
