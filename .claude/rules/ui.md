---
paths:
  - "src/app/**/*"
  - "src/components/**/*"
  - "src/emails/**/*"
  - "src/i18n/**/*"
  - "src/styles/**/*"
---

# Interface rules

Page layouts and the full component list are in `docs/UI.md`; these are the rules that apply everywhere.

- **Feel:** calm, clear, technical. Trust over flash. Closer to a bank than a bazaar.
- **Tokens:** every color, size, radius, layer and duration is a CSS variable in `src/styles/globals.css`, the one global stylesheet (Tailwind v4 has no JavaScript config by default; D-024). Use the semantic utilities it defines (`bg-canvas`, `bg-surface`, `text-fg`, `text-fg-muted`, `border-border`, `border-border-strong`, `text-link`, `bg-accent`, `text-success-fg`, `bg-risk-high-bg` and so on), never a `--palette-*` variable and never a hex value: hex appears only in the palette, and the unit tests fail on a hex color anywhere else in `src/`. React Email templates (P0-15) can't read CSS variables or `light-dark()`; that task decides how they get the palette's values and adjusts the test for `src/emails`. `accent`, `focus` and `border-strong` are non-text colors (fills, focus rings, control edges), checked at 3:1 only: text uses `fg`, `fg-muted`, `link`, a `-fg` color, or `accent-fg` on `accent`, never `text-accent`. Status colors are `info`, `success`, `warning` and `danger`. Tailwind's own palette is switched off, so `bg-red-500` doesn't compile. A new color token gets a `light-dark(var(--palette-…), var(--palette-…))` value in the `:root, [data-theme]` rule, its utility name in the `@theme inline reference` block, and its contrast pairs in `CONTRAST_REQUIREMENTS` in `src/lib/design-tokens.ts` (4.5:1 for text, 3:1 for focus rings, control edges and fills). The dev-only gallery at `/dev/ui` (`npm run dev`) shows every token and its contrast in both themes.
- **Risk colors are fixed everywhere:** low green, medium amber, high orange, blocked red. Always paired with a text label, never color alone.
- **Light and dark mode** from day one. The operating system's preference applies by default; `data-theme="light"` or `"dark"` on `<html>` overrides it, set by the server so there is no flash, and on any element it flips that subtree. Color tokens switch on their own, so components need no `dark:` classes for color; the custom `dark:` variant follows the same rule for anything else. Flip a theme only with `data-theme`, never with `scheme-*` utilities or a `color-scheme` of your own (native controls would turn dark while the tokens stayed light). `not-dark:` compiles to nothing: style the light case as the default and override it with `dark:`. The dark background is near-black, never `#000`.
- **Type:** Inter for text and JetBrains Mono for code (`font-mono`), self-hosted through `src/styles/fonts.ts`. Scale: 12, 14, 16, 20, 24, 32 as `text-xs`, `text-sm`, `text-base`, `text-lg`, `text-xl`, `text-2xl` (so `text-lg` is 20 px), each with its line height. Weights 400, 500 and 600 only (`font-normal`, `font-medium`, `font-semibold`).
- **Spacing:** 4 px grid: whole steps only (`p-1` is 4 px, `p-4` 16 px), never fractional steps such as `p-0.5`. Corner radius 8 px (`rounded`; `rounded-full` only for avatars and dots). 1 px borders (`border`); the one exception is the selected tab's 2 px underline, as wide as the focus ring (D-030). No heavy shadows or gradients: `shadow-sm` and `shadow-md` are the only shadows. Shadows barely show on the dark canvas, so an elevated layer (dropdown, popover, dialog, toast) also gets a `border` and its own background, never the shadow alone.
- **Links** in running text are always underlined, and the base style does it (with `--color-link`), so a link never relies on color alone (WCAG 1.4.1); link and body text differ by only about 2:1. A navigation or standalone link may drop the underline (`no-underline`) only where its position or an icon marks it as a link. Placeholders use `fg-muted`, also through the base style.
- **Logical properties only,** so right-to-left languages work without new styles: `ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `border-s`, `rounded-s` in classes and `margin-inline-start`, `inset-inline-end`, `text-align: start` in CSS. Never `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`, `float-left` or their CSS properties. A unit test checks every stylesheet in `src/` and an end-to-end test checks the built CSS, which holds every class used in `src/` outside `src/app/dev`.
- **Translations** (D-031): every page lives under `src/app/[locale]`, and every string comes from `src/i18n/messages/en.json` through next-intl: `getTranslations` in Server Components, `useTranslations` in client components (add its namespace to the client messages in `src/app/[locale]/layout.tsx`, which sends none by default). Keys are type-checked. English has no prefix (`/sell`); other locales do (`/en-XA/sell`), so internal hrefs and redirects on locale pages come from `src/i18n/navigation.ts` (`getPathname`, `redirect`, `Link`), never a hard-coded path with a locale in it. The `en-XA` pseudo-locale exists in preview, test and development builds only; the language picker, the sitemap and `hreflang` read `PUBLIC_LOCALES` from `src/i18n/locales.ts` and nothing else. The pseudo-locale layout test fails on text left untranslated; mark code and names `translate="no"`.
- **Layers:** z-index comes only from the scale `z-base` 0, `z-dropdown` 10, `z-sticky` 20, `z-header` 30, `z-overlay` 40, `z-dialog` 50, `z-toast` 60. Never `z-10` or a raw number; the same tests fail on one. React Aria positions every floating layer (popovers, menus, tooltips, and the Select's and Combobox's lists) with an inline `z-index: 100000` that no class can override; the components override it with `FLOATING_LAYER_STYLE` from `src/components/ui/overlay-layer.ts` (`z-dropdown`), so use Dialog, Sheet, Popover, DropdownMenu, Tooltip, Toast, Select and Combobox from `src/components/ui` rather than React Aria's overlays directly, and give any new floating layer the same style and a container from the same file, `useModalPopoverContainer()` for a modal one and `useFloatingContainer()` otherwise; a unit test checks both (D-029). A fixed header or bottom bar sets `--header-space` or `--bottom-bar-space` on `<html>` to its height, so toasts sit clear of it.
- **Motion:** `duration-fast` (150 ms), `duration-normal` (200 ms) or `duration-slow` (250 ms) with `ease-out`; `transition` alone gives 150 ms. Reduced-motion users get no animation, which the global stylesheet already handles; don't override it.
- **Layout:** mobile-first; works at every width from 320 to 1920 px with no horizontal scroll; max content width 1200 px. Follow the screen-size table and layout safety rules in `docs/UI.md`. The layout check (`docs/UI.md`, "How the layout check works") enforces them at 320, 375, 768, 1024, 1280 and 1920 px: every fixed or sticky element, dialog and toast declares its layer on its root element with `data-layout="header"`, `"sticky"`, `"dialog"` or `"toast"`, and a box that scrolls sideways on purpose carries `data-layout="scroller"`: use `Scroller` from `src/components/ui`, a named region in the tab order, as Table and CodeBlock do (D-030). A pull request that adds a page adds it to `PAGES` in `tests/e2e/layout.spec.ts`; component and page tests use the stress content in `tests/fixtures/stress-content.ts`.
- **Listing card** shows name, seller, type, price, rating and risk badge.
- **Listing page, above the fold:** name, price and buy button, risk badge, plain-language permission summary, seller, rating.
- Every page has loading, empty and error states.
- **Copy:** plain words, no hype, sentence-case buttons ("Buy now", "Submit for review").
- **Accessibility:** WCAG 2.2 AA, which also covers the 2.1 AA level that the European Accessibility Act points to. Semantic HTML, labels on every input, full keyboard use, visible focus, touch targets at least 24 by 24 px, and 44 by 44 px for primary actions on touch screens.
- Reuse `components/ui`. Don't restyle components page by page.
- **Building primitives** (`docs/UI.md`, "How primitives are built"; D-027): one kebab-case file per component, variants by props. Server Components by default; keyboard, focus, press and overlay behavior comes from React Aria (`react-aria-components`, imported by subpath), styled only with tokens and its `data-*` state attributes. Only a file that imports React Aria starts with `"use client"`; constants Server Components need go in a separate file without it (`button-styles.ts`). Components hard-code no text: every visible or accessible string, `aria-label` and alternative text included, is a prop filled from the i18n messages, and an empty one throws. `className` is for layout only. Buttons are 44 px on touch screens (`pointer-coarse:`). Form controls (D-028) use `FormField` (or `FieldContext`) for the label, help text and error, check with React Aria's `validationBehavior="native"` (errors on leaving a changed field and on submit, focus to the first invalid field), take a translated message for every built-in check they set, and show prices as integer minor units through `src/lib/minor-units.ts`; FileUpload never uploads by itself. `tests/unit/ui-components.test.tsx` checks the source rules; each new primitive gets a section with every variant and state on `/dev/ui`, and `npm run test:e2e:dev-ui` must pass.
- **React Aria and the Content Security Policy:** React Aria injects one `<style>` element, which takes the nonce from the `<meta name="csp-nonce">` tag the root layout renders (D-027). Keep that tag; never add `'unsafe-inline'` to `style-src` for a library.
- **Development-only pages** are named `page.dev.tsx` under `src/app/dev/`. `next.config.ts` treats `.dev.tsx` files as pages only under `next dev`, so production builds leave them out and answer 404. They also call `notFound()` in production and are `noindex`.
- **Quality bar:** restrained, specific and professional, never cheesy. The Do and Don't lists in `docs/UI.md` are rules, not suggestions.

## Performance budgets

| Measure | Budget (mid-range phone, 4G) | Checked by |
| --- | --- | --- |
| Largest Contentful Paint | under 2.5 s | Lighthouse CI on every pull request |
| Total Blocking Time (lab stand-in for responsiveness) | under 200 ms | Lighthouse CI on every pull request |
| Cumulative Layout Shift | under 0.1 | Lighthouse CI on every pull request |
| Client JavaScript per page | under 170 KB gzipped | Lighthouse CI on every pull request |
| Interaction to Next Paint | under 200 ms | Real-user monitoring in production (Lighthouse can't measure it) |
| Search API response | under 300 ms at the 95th percentile | Load tests (task P10-06) |

A pull request that breaks a Lighthouse budget fails. Lighthouse CI measures the pages listed in `lighthouserc.yml`; a pull request that adds a public page adds its URL there.

- Images through `next/image`, AVIF or WebP, explicit sizes, lazy below the fold. Seller images are resized into fixed variants when uploaded and served from the `media` domain, not through Vercel image optimization, which bills per transformation.
- Self-hosted fonts, two families at most, subset, `font-display: swap`. Load them with `next/font/local` from the pinned `@fontsource-variable` packages in `src/styles/fonts.ts`, never `next/font/google` or a font service. Only the text font is preloaded.
- Every page renders per request, because each response carries its own Content Security Policy nonce (D-023). Public listing and department pages read their data from a cache that is revalidated when a listing changes. Personal pages are never cached.
- Every page a pull request adds or changes loads with zero Content Security Policy violations; add it to `tests/e2e/security-headers.spec.ts`.
- Every hot-path query uses an index. No N+1 queries. Every list is paginated. Queries over 200 ms are logged.
- No third-party scripts on checkout except Stripe.
- Error monitoring costs every page about 1 KB gzipped until something breaks: `src/instrumentation-client.ts` downloads the Sentry SDK only on a page's first uncaught error, and sends reports to the same-origin `/api/monitoring` tunnel, so `connect-src` stays `'self'` (D-025). It reads nothing that changes with each deploy, such as the release, so the chunk every page loads stays cached. Client code never imports `@sentry/*`; lint enforces it. The CI Lighthouse build has a DSN, as production does, so the budgets measure monitoring switched on.

## SEO rules

- Public pages render on the server, with a unique title and description each.
- Canonical URLs, plus `hreflang` links between language versions.
- Listing pages carry structured data (`SoftwareApplication` or `Product`) with price and rating.
- `sitemap.xml` is generated from the database; `robots.txt` blocks `/account`, `/sell`, `/admin`, `/checkout`, `/library` and `/api`.
- Filtered search result pages are `noindex`.
- Department and subcategory pages with fewer than 3 live listings are `noindex` and left out of the sitemap, so 1,187 near-empty pages don't count as thin content.
- When a slug changes, the old URL 301-redirects to the new one.
