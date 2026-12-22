# Backtesting Studio · Daily Review

Design for a person checking strategies once after the close. The opening screen should answer three questions in order. What needs review? What changed? Which holdings or watched strategies does it affect?

The [Daily Review study](https://backtestingstudiouiux.vercel.app/directions/#A) illustrates the direction with fixed examples. The application keeps its own data and workflows. Apply these component rules incrementally as screens evolve.

## Information and actions

- Put pending exits first, then new entries. Keep the trigger date visible when a signal is several sessions old. Distinguish that date from the latest simulated close.
- Show the symbol, strategy and rule together. For a crossover, show both series with previous, latest and change columns. Use signed deltas. An indicator rising does not necessarily imply a gain.
- Save adds a library version. Track follows daily rules. Mark reviewed acknowledges a signal for one close. Only an explicitly confirmed demo fill changes quantities.
- Show the simulation label near financial data. Keep sample backtest metrics separate from the daily indicator calculation. Never imply a broker received an order.
- Preserve selections and filters when returning from comparisons. Provide a route back to the originating scan, library or results where available.

## Colour

Read the CSS variables in `app/globals.css`. Use the Tailwind aliases in `tailwind.config.ts` and chart tokens in `components/Plot.tsx`. Values below give the baseline for both themes.

| Role | Light | Dark | Use |
| --- | --- | --- | --- |
| Canvas | #F4F7F8 | #0B191C | Page background |
| Surface | #FFFFFF | #13282C | Panels and forms |
| Sidebar | #0E3437 | #081F23 | Persistent navigation |
| Text | #142D32 | #F1FAF9 | Headings and key figures |
| Muted | #53696F | #A1B9BC | Dates and supporting context |
| Primary | #096D60 | #77DFC9 | Main action, selection and focus |
| On primary | #FFFFFF | #082924 | Text on primary fills |
| Gain | #00745B | #67DFAD | Positive P&L or labelled entry |
| Loss | #B23C31 | #FF968D | Negative P&L or labelled exit |
| Warning | #855008 | #FFCD7A | Data quality and limitations |
| Border | #DBE5E6 | #30494D | Panel and row dividers |

Use labels and symbols alongside colour. Reserve the strongest accent for the next action. Check actual text against its background, including tinted badges. Aim for at least 4.5 to 1 for normal text and 3 to 1 for large text.

## Type and layout

Use the bundled Inter Variable family. Keep JetBrains Mono for code and JSON. Use tabular digits for amounts, dates and percentages. Format rupees with Indian grouping using `lib/format.ts`. Missing values must stay distinguishable from zero.

| Element | Size | Weight |
| --- | --- | --- |
| Page heading | 22–32 px | 700 |
| Section heading | 18 px | 600 |
| Main KPI | 24–32 px | 600–700 |
| Body and tables | 14 px | 400 |
| Supporting text and buttons | 13 px | 400–600 |

Use a 4 px spacing scale. Allow 8 px between related controls, 12–16 px between cards and 20–24 px around sections. On phones, stack panels, wrap actions and keep table overflow inside the table. Allow long company names and rule descriptions to wrap.

## Shared components

Start with `components/ui.tsx`. Use shared props and tokens before adding screen-specific CSS.

- **Card** uses a 12 px radius, a thin border and light shadow. Group related data inside a single surface. Avoid clipping menus and tooltips. Static cards stay still.
- **Button** uses an 8 px radius. Primary is filled, secondary is outlined, ghost is for low-priority actions and danger is reserved for destructive actions. Use a 36 px minimum height, 40 px for form actions and 44 px on small screens. Explain disabled actions near the control.
- **Input and Select** use persistent labels, visible units, 40 px desktop and 44 px mobile heights. Keep native keyboard selection. Group advanced costs and limits behind a disclosure.
- **Chip** is a compact filter. Expose selection with aria-pressed. Keep status badges noninteractive. In `components/Tracker.tsx`, Buy uses an upward arrow, Sell a downward arrow, Hold a pause mark and Waiting an eye. Pair every icon with text.
- **KPI tiles** filter the underlying list. Show the active filter using a tinted surface and inset border. Keep a reset action in reach.
- **Tables and charts** align numbers to the right. Use a sticky table header, local scrolling and explicit units. Distinguish comparison curves by dash pattern as well as hue. Offer the underlying data table.
- **Interaction** uses 150 ms colour and shadow changes. Keep visible keyboard focus. Honour reduced motion and forced-colour settings. Use accessible names for icon-only controls.

## Before publishing

1. Run `npm run build`. Check light and dark themes at 375 px and desktop widths.
2. Test keyboard focus, labels, disabled controls, empty states and long values. Check that the page itself does not scroll sideways.
3. Follow a scan match through saving, tracking, review and simulated fills. Confirm that reviewing alone never changes holdings.
4. Open the production URL on Vercel and verify the changed component. A successful build alone does not confirm routing.

## References

The VoltAgent analyses of [Linear](https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/linear.app/DESIGN.md), [Mercury](https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/mercury/DESIGN.md), [Ramp](https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/ramp/DESIGN.md) and [Wise](https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/wise/DESIGN.md) informed the borders, hierarchy, selective accent use and labelled controls. Daily Review keeps its own palette, typography and financial semantics.
