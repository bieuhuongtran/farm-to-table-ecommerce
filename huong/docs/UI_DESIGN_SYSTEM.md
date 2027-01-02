# Mùa Lành UI design system

## Typography

- Headings use local Lora 400/500/600/700 WOFF2 files. Body, controls, tables and numbers use local Be Vietnam Pro 400/500/600/700 WOFF2 files.
- Both font families use `font-display: swap`, Vietnamese subsets, disabled synthetic weights, and system fallbacks. Only Lora 600 and Be Vietnam Pro 400 are preloaded.
- The repository includes the OFL license text for each family in `assets/fonts/`.
- Hero size is `clamp(2.125rem, 4.4vw, 3.75rem)`. Page and section headings use responsive clamps. Body line height is 1.65; descriptions use 1.75. Product names are two-line clamped in cards and untruncated on detail views.
- Numeric prices and management totals use tabular numerals.

## Color and spacing tokens

```css
--color-primary: #1f5138;
--color-primary-hover: #163d2a;
--color-primary-light: #eaf2ec;
--color-background: #fafaf7;
--color-surface: #fff;
--color-text: #202923;
--color-text-secondary: #536158;
--color-border: #e2e8e2;
--color-accent: #a86c2a;
--color-danger: #a33232;
--color-success: #246b48;
```

Spacing uses 4px/8px steps: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 and 80px. Content is capped at 1280px. The site uses compact radii: 8px for inputs, 8–10px for buttons, 12–16px for cards and 14–16px for larger panels. Borders are light and shadows are limited to existing product imagery and toast surfaces.

## Layout and responsive behavior

- Home hero pairs copy/search with a locally served produce photo. At mobile sizes it stacks copy and image.
- Product grid uses four columns on desktop, three on tablet, and two on mobile. Category navigation becomes a four-column icon grid on small screens.
- Catalog filters retain query, category, price range, stock and sort values in the URL. Filter controls stack into three columns at 1050px and two at 700px.
- Header actions, 44px minimum touch controls, account navigation, forms and management tables have small-screen layouts. Wide management tables use a horizontal scroll region.
- The QR scanner is not initialized on page load; camera access starts only after the scan button is pressed.

## Interaction and accessibility

- Existing semantic forms and labels are retained. Icon-only header and cart actions have accessible names; the trace video has a label and scan feedback uses a status region.
- `:focus-visible` uses a high-contrast outline. Navigation has a skip link and mobile menu button. Buttons are at least 44px high where they are primary touch targets.
- Loading, empty and API error states are distinct. Backend errors remain visible. No sale, stock, review, batch or payment success state is invented.
- Motion stays short and small; reduced-motion behavior follows the existing styles. The page layout was checked for horizontal overflow at all nine requested home viewport sizes.
- A formal WCAG contrast audit and Lighthouse score were not run; the recorded visual checks are not a conformance claim.
