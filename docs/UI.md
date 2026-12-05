# UI spec

Page layouts and components for AI Market. The global look rules (tokens, risk colors, type, spacing, copy, accessibility) are in `CLAUDE.md` under "How the site looks". Every page also needs loading, empty and error states, and must work on a phone and with a keyboard.

## Screen sizes

Every page must work at every width from 320 px (small phone) to 1920 px (desktop), in portrait and landscape, with no horizontal page scroll. Breakpoints are Tailwind's defaults.

| Name | Width | Typical device |
| --- | --- | --- |
| base | under 640 px | phones |
| `sm` | 640 px and up | large phones, small tablets |
| `md` | 768 px and up | tablets |
| `lg` | 1024 px and up | small laptops, tablets in landscape |
| `xl` | 1280 px and up | laptops and desktops |

Automated tests run at 320, 375, 768, 1024, 1280 and 1920 px wide (task P0-18; see "How the layout check works" below).

### How the main layouts change

| Element | Phone | Tablet | Laptop and desktop |
| --- | --- | --- | --- |
| Header | Logo, search icon, cart, menu sheet | Same as phone, search bar visible | Full header with search bar and menus |
| Listing grid | 1 column | 2 columns | 3 columns at `lg`, 4 at `xl` |
| Search filters | Bottom sheet behind a "Filters" button | Bottom sheet | Left column |
| Listing page | One column; sticky bottom bar with price and Buy | One column; sticky bottom bar | Two columns; buy box sticky beside the content |
| Checkout | One column, order summary collapsed at top | One column | Two columns, summary on the right |
| Data tables (seller, admin) | Each row becomes a card | Table scrolls sideways inside its own box | Full table |
| Dashboard stat cards | 1 per row | 2 per row | 4 per row |
| Messages | Thread list, tap to open a thread | Thread list, tap to open | List and thread side by side |
| Compare | Scrolls sideways inside its box, first column sticky | Same | All columns visible |
| Dialogs | Full-screen sheet | Centered dialog | Centered dialog |

## Layout safety rules (nothing overlaps or spills)

- No horizontal page scroll at any width from 320 px. Tests fail if the page is wider than the screen.
- Text never escapes its box. Long names truncate with an ellipsis and show the full text on hover and focus; long words, URLs and code wrap (`overflow-wrap: anywhere`); prices never break across lines.
- Flex and grid children that hold text get `min-width: 0`, the usual cause of overflow.
- No fixed heights on anything that holds text; use `min-height`.
- One z-index scale, defined as tokens, and no other values: base 0, dropdown 10, sticky 20, header 30, overlay 40, dialog 50, toast 60.
- Only two things are sticky: the header, and the bottom buy bar on phone listing and checkout pages. Pages add bottom padding so nothing hides behind the bar.
- Use `dvh` or `svh` for full-height layouts, never `100vh`, which mobile browser bars break.
- Bottom bars and sheets respect the phone's safe areas (`env(safe-area-inset-*)`, with `viewport-fit=cover`).
- Form inputs use at least 16 px text on phones so iPhones don't zoom in. Never disable pinch zoom.
- Touch targets are at least 24 by 24 px everywhere and 44 by 44 px for primary actions on touch screens.
- Nothing works only on hover. Hover effects sit inside `@media (hover: hover)` (Tailwind's `hover:` variant does this) or use React Aria's `data-hovered` state (`data-hovered:`), which only a mouse or pen sets, never a tap; everything else works by tap and keyboard.
- Every image, video and embed has a width and height or an `aspect-ratio`, so nothing jumps while loading.
- Dialogs scroll inside themselves, lock the page behind them, and always keep the close button visible.
- Popovers, menus and tooltips open above or below their button, never beside it, where a phone has no room for them.
- Text still fits at 200% browser zoom.
- Use logical CSS properties (`margin-inline-start`, not `margin-left`) so right-to-left languages work without rework. The root layout sets `<html dir>` from the locale (`src/i18n/direction.ts`), and React Aria's `I18nProvider` gives its components the same direction (D-031).
- Body text lines stay between 60 and 80 characters wide.

### How the layout check works

`tests/e2e/layout.spec.ts` opens every page in its `PAGES` list at the six test widths, in the light and dark themes and at its `en-XA` pseudo-locale address (`/en-XA`, `/en-XA/sell`; D-031), and calls `expectLayoutSafe(page)` from `tests/e2e/support/layout.ts` (D-026). The check waits for fonts and transitions, measures the page at the top and scrolled to the end, and fails with the offending elements named. The phone and tablet widths are touch screens; the desktop widths show classic scroll bars, which take about 15 px of the width, as on Windows. A pull request that adds a page adds it to `PAGES`.

| Rule | Fails when |
| --- | --- |
| `page-overflow` | The page is wider than the screen, so it scrolls sideways (a `100vw` element does at desktop widths, where the scroll bar takes room). |
| `viewport-width` | On a phone or tablet, the page lays out wider than the screen (the `width=device-width` viewport meta tag is missing). |
| `element-overflow` | A visible element reaches past the left or right edge of the screen, even when `overflow-x: hidden` hides the scroll bar. Only the outermost such element is named. Children of a declared scroller, and parts that a box with `overflow: hidden` cuts off (a truncated name), are allowed. |
| `content-overflow` | Text, a picture or a form field reaches past a box that shows overflow, sideways (a long word, a URL, a flex child without `min-width: 0` pushing its neighbors out) or downwards (text in a fixed height). Text is measured against the box that lays out its lines, so a link's text counts against its heading, and then against every box around it, so content that fits its own box but not the card or row around that fails too. The innermost box it reaches past is named. |
| `clipped-content` | A box with `overflow: hidden` or `clip` cuts off text or a form field, such as a price in a rounded card. Truncation on purpose is allowed: an ellipsis (`truncate`) on the box's own lines, and `line-clamp` downwards; pictures may be cropped. |
| `unmarked-layer` | A fixed or sticky element has no `data-layout` layer. One that shows nothing (1 px or less across, such as the visually hidden native select React Aria keeps for a Select) is not a layer. |
| `layer-covers-content` | The header or a sticky bar covers page text, an image or a control the reader can't scroll out from under: bars pinned to the top (`top` or `inset-block-start` set) are checked at the start of the page, bars pinned to the bottom at the end, so a sticky table header may cover the rows it sticks over. |
| `layers-overlap` | The header, sticky bars and toasts overlap each other. |
| `dialog-outside-viewport` | A dialog or sheet reaches past the screen. |
| `dialog-covered` | The header or a sticky bar shows on top of a dialog. The check asks the browser what is on top with `inert` lifted for that moment, because an open modal makes the rest of the page inert; a hit on the dialog's backdrop or its panel counts as the dialog (D-032). |
| `toast-covers-control` | A toast covers a form's submit button (checked where the toast is pinned, like the bars), or a button, link or field of an open dialog. The buy button sits in the buy bar or buy box, which `layers-overlap` keeps clear of toasts. |

Boxes may touch; 0.5 px is allowed for rounding, so a 321 px element at 320 px fails. Content placed on purpose is measured differently: an absolutely positioned or fixed box (a menu, a badge) holds its own content but may hang outside the box around it, as long as no box that hides overflow cuts it off; a box moved by a transform (a carousel track) may be narrower than its slides. Components declare what they are with `data-layout` on their root element, a space-separated list:

- `header`: the site header.
- `sticky`: a sticky or fixed bar, such as the phone buy bar or the sticky buy box.
- `dialog`: a dialog or sheet, its backdrop, and the container that holds a popover's or menu's invisible, full-screen click catcher (React Aria's; the components set it). A popover or menu itself hangs off its button and scrolls with the page, so it is checked as content.
- `toast`: a toast.
- `scroller`: a box that scrolls sideways on purpose, such as a data table on a tablet or the compare view. What is inside may extend past the screen; the box itself must fit. Use `Scroller` from `src/components/ui/scroller.tsx` (D-030): a named region in the tab order, so keyboard users can scroll it with the arrow keys, whose content's width never widens the column around it. Table and CodeBlock scroll in one; a tab list that doesn't fit scrolls in a plain declared box, because its tabs already take focus.

Decorative parts marked `aria-hidden="true"` don't count as content.

Stress content is in `tests/fixtures/stress-content.ts`: 60-character names (with spaces, one unbroken word, and all W's), a long URL and a hash, 0 and 10,000 reviews, and $0.00 and $99,999.99 formatted from integer cents. The pseudo-locale (`src/lib/pseudo-locale.ts`) makes every string about 35% longer, accented and in brackets, with placeholders and tags unchanged: "Buy now" becomes "[Bûý ñöw on]". Brackets that are cut off or text in plain English show a string that is clipped or not translated. Test and preview builds serve it as the `en-XA` locale, with messages made from `en.json` (D-031), so the pseudo-locale layout test visits each page there, and it also fails on any text, page title, `aria-label`, `alt`, `title` or `placeholder` left outside the brackets (text marked `translate="no"`, such as code, is skipped). The gallery has no locale, so its tests still rewrite the rendered text with `applyPseudoLocale()`.

The light and dark runs at 375, 768 and 1280 px save full-page screenshots. CI uploads them as an artifact named for the pull request and run (`screenshots-pr-<number>-run-…`), keeps it 14 days and links it in the `e2e` job's summary; add the images to the pull request, which keeps them after the artifact expires. `npx playwright test --grep @responsive` makes the same files in `test-results/screenshots/` locally. Nothing is committed and there are no baseline images.

The components on the development-only `/dev/ui` gallery are tested the same way by a second Playwright config, `playwright.dev-ui.config.ts`, which runs `next dev` on port 3300 because production builds leave the gallery out (D-027). `npm run test:e2e:dev-ui` checks, at all six widths: axe (WCAG 2.0, 2.1 and 2.2 A and AA) and the layout check in the light and dark themes, the layout with the pseudo-locale, that Tab reaches every control in order with a visible focus ring, that Enter and Space press a button and a loading button ignores repeat presses, that buttons are at least 44 px on touch screens and every other control at least 24 px, and that React Aria's injected style carries the page's nonce. A control the keyboard can't reach is not a tab stop (`tabindex="-1"`, disabled, hidden or not rendered), a radio group is one stop, a grid (a Table) is one stop that hands focus to a row inside it, and a native control hidden inside a custom one (a Checkbox's box, a Slider's thumb) is measured, and must show its focus ring, through the visible part around it. For the form controls (D-028) it also checks that every field has a visible label and every help text, error and character count is tied to its field with `aria-describedby`, that an invalid field points to an error with an icon, the arrow keys in RadioGroup, Select, Combobox and Slider, Space in Checkbox and Switch, that a field shows its error when it loses focus and not while you type, that submitting moves focus to the first field with an error and a server error keeps what was typed, and that FileUpload turns away a wrong file. For the overlays (P0-12c, D-029) it opens each Dialog, Sheet, Popover, DropdownMenu, Tooltip and the toasts in both themes and runs axe and the layout check open and again after closing; checks that Dialog and Sheet keep Tab inside, close on Escape and return focus to their button (still there half a second later), that menus move with the arrow keys, Home and End, that a tooltip shows on keyboard focus, that toasts are announced, show three at most and close on time (with Playwright's clock), that dialogs and Tab-focused controls stay clear of the toasts, that an open dialog locks scrolling without moving the page, that transitions stop with reduced motion, and that every style React Aria adds, including the iPhone scroll lock's, carries the nonce. For Tabs, Accordion, Table, Stepper and CodeBlock (P0-12d, D-030) it checks that the arrow keys, Home and End move between tabs and show each one, skip a disabled tab and scroll a tab into view inside its list; that Enter and Space open and close an accordion section (`aria-expanded`), one at a time or several where allowed; that a wide Table and a 300-character CodeBlock line scroll sideways inside a named, focusable `data-layout="scroller"` region with a focus ring while the page never does; that Tab enters a Table at a row, the arrow keys move, Space selects a row and the header checkbox selects all, and Enter on a header sorts (`aria-sort`); that the copy button copies and says so, and selects the code when the browser refuses; and that the Stepper marks the current step `aria-current="step"` and says which steps are complete in words. CI runs it in the `dev-ui` job, one job per width (D-029). It takes no screenshots.

The 320 px run is a touch phone. WCAG 1.4.10's reference, a desktop browser at 400% zoom (320 × 256 px with a mouse and hover), isn't run yet (D-026); until it is, check hover styles and the header, bars and dialogs at that size by hand.

## Quality bar: professional, not cheesy

The reference is the restraint of products like Stripe's dashboard, Linear and GitHub: calm, dense where people compare, and specific. Learn from their discipline; don't copy their look.

**Do**

- Neutral palette with one accent color; color mostly carries meaning (risk, status, links).
- Build hierarchy with size, weight and spacing, not boxes, borders and colors everywhere.
- Show real product screenshots and seller content, never stock photos or generic AI art.
- One icon set (Lucide) at one stroke weight, used sparingly and next to text labels. Until a task adds an icon package (a new dependency, so ask first), the few icons the primitives need are drawn by hand in Lucide's style (24 px grid, 2 px stroke, round caps and joins) in `src/components/ui/icons.tsx` (D-027).
- Align everything to the 4 px grid, with generous space between sections.
- Specific, plain copy and real numbers, such as live counts from the database.
- Motion only to show a change of state: 150 to 250 ms, ease-out, and none when the user prefers reduced motion.
- Dense tables where people compare; more space only on the home and "Sell" pages.

**Don't**

- Gradient text, neon glows, glass effects, heavy shadows, 3D blobs or sparkle "AI magic" icons.
- Emoji in the interface, confetti, rockets, exclamation marks.
- Hype words such as "revolutionary", "supercharge", "unleash" or "next-gen".
- Carousels, auto-playing video, parallax, scroll-jacking, or pop-ups on arrival.
- Countdown timers, fake scarcity or any other pressure tactic.
- More than 2 font families or 3 font weights; centered paragraphs of body text.
- More than 2 badges on a listing card: the risk badge plus at most one trust badge.

## Component behavior rules

- **Listing cards line up:** image at 16:10, title clamped to 2 lines, summary to 2 lines, price and badges pinned to the bottom, so every card in a row is the same height.
- **Forms:** labels above inputs; errors below the field in text with an icon, not color alone; validate when a field loses focus, not on every keystroke; keep what the user typed when the server rejects it; the submit button shows a spinner and can't be pressed twice. How the form controls do it (D-028): they use the browser's own checks through React Aria (`validationBehavior="native"`), so a field's error appears when the person leaves a field they changed or submits the form, and submitting moves focus to the first field with an error. Each built-in check a field sets (required, a minimum length or pattern, an email or URL type) needs its translated message in `validationMessages`, or the field throws, so the browser's own untranslated text never shows. Errors the server sends back go in React Aria's `Form` as `validationErrors` (keyed by field name) and show until the person changes that field and leaves it; move focus to the first field with `aria-invalid="true"` when they arrive. An error a caller sets itself goes in the field's `errorMessage`.
- **Toasts:** bottom center on phones and tablets, above the sticky bar and the safe area; top right (inline end) from `lg`, below the header; never cover the buy or submit button; at most 3 at once, newest first. Success and info close after 6 seconds on screen, errors stay until closed; the time stops while the pointer rests on them, focus is in them, or a toast waits out of view. Each is announced when it appears (`role="alert"`), and the region is a landmark (F6). While toasts show, the region publishes the band they cover (`--toast-space-block-start` or `--toast-space-block-end` on `<html>`): the page gets that much bottom padding and scroll padding, so the end of the page and anything reached with Tab scroll out from under them, and an open Dialog or Sheet stays outside the band. The header (P0-14) sets `--header-space` and the phone buy bar `--bottom-bar-space` to their heights so toasts sit clear of them.
- **Focus:** after moving to a new page, focus goes to the page heading; closing a dialog returns focus to the button that opened it.
- **Loading:** skeletons match the final layout's size, so content doesn't jump when it arrives.
- **Dark mode:** contrast is checked separately in dark mode; backgrounds are near-black tokens, not pure black; images with transparent backgrounds sit on a neutral plate so dark logos stay visible.
- **Numbers and dates:** formatted with `Intl` for the user's locale; prices and table numbers use tabular figures so columns line up.
- **Empty states:** say what's missing and offer one next action, with no cartoon illustrations.

## Design review checklist (every pull request that changes the interface)

1. Screenshots at 375, 768 and 1280 px, in light and dark mode, added to the pull request itself. CI takes them for the pages in `PAGES` (the screenshot artifact linked from the `e2e` job's summary, kept 14 days); screens outside `PAGES`, such as `/dev/ui` (its dev-ui tests check it but take no screenshots) and signed-in pages, are taken by hand.
2. The automatic overflow and overlap checks pass at all six test widths.
3. The page passes with stress content: a 60-character name, 0 and 10,000 reviews, prices of $0 and $99,999.99, and the pseudo-locale that makes every string about 35% longer.
4. A keyboard-only pass reaches and operates everything, with visible focus.
5. Loading, empty and error states are shown in the screenshots.
6. Nothing on the quality bar's "Don't" list appears.

## Pages

Order within each page is top to bottom. On phones, side columns stack below the main column. Items marked (P2) or (P3) arrive in Phase 2 or 3; build the layout so they slot in without redesign.

### Header (every page)

- Desktop: logo · search bar with a "Ctrl K" hint that opens the command palette · Departments menu · Sell · cart · sign-in button or account menu.
- Phone: logo · search icon that expands to a full-width bar · cart · menu button that opens a sheet with departments, Sell, and account links.
- Sticky (`data-layout="header"`, `z-header`); it sets `--header-space` to its height. A skip link comes before it and moves focus to `<main>`. Each item joins with the task that builds its page; the header never links to a page that doesn't exist (D-032).

### Footer (every page)

Help, the legal pages, the status page, the language and currency pickers (each with its task, D-032), the theme picker (System, Light, Dark) and a Cookie settings button that reopens the cookie choices.

### Cookie choices (every page)

- First visit, without a saved choice or a Global Privacy Control signal: a banner at the top of the page, in its flow (not fixed, not a modal), saying what the necessary and the optional cookies do, with Accept all, Reject all and Customize as three buttons that look the same.
- Customize and the footer's Cookie settings open a dialog: necessary cookies shown as always on, one checkbox per optional category showing the choice in effect, and Save.
- Everything optional is off until the visitor turns it on. A GPC signal counts as Reject all and the dialog says so. The choice lasts 180 days (D-032).

### Home `/`

1. Header: logo, search bar, departments menu, cart, sign-in or account menu.
2. Hero: one-line promise, a large search bar, 5 popular searches as chips.
3. Trust strip: live counts from the database (listings scanned, verified sellers). Never hard-coded numbers.
4. Departments grid: icon and name for each top-level department.
5. Trending this week: row of listing cards.
6. New and verified: row of listing cards.
7. Featured collections.
8. Sell on AI Market: short pitch and a "Start selling" button.
9. Footer.

### Search results `/search?q=`

1. Search bar holding the query, plus result count.
2. Filters: left column on desktop, a bottom sheet on phones. Department, listing type, price, pricing model, license, platform, risk level, rating.
3. Sort: relevance (default), newest, best rated, price low to high, price high to low.
4. Results grid of listing cards. At most 2 sponsored cards, each labeled "Sponsored".
5. "Load more" with cursor pagination.
6. Empty state: spelling suggestion, related departments, and a "Request this tool" link to bounties.

### Department `/d/[department]`

1. Breadcrumbs, title, one-line description.
2. Subcategory chips.
3. Top listings, then the same filters and grid as search, scoped to the department.

### Listing `/l/[slug]`

1. Breadcrumbs.
2. Left column: gallery, demo video or a "Try it" sandbox button.
3. Right column: name; seller with Verified badge; rating and count; price and pricing model; license picker; "Buy now" and "Try free" when available; one-click install buttons after purchase (P2); risk badge; uptime badge for hosted APIs and agents (P2); "What it can access", a plain-language list of permissions.
4. Sections: Overview · Security report (risk level, scan date, permissions, network domains, dependency status, SBOM and signature check (P2)) · Versions and changelog · Reviews, led by an AI summary of pros and cons (P2) · Questions · About the seller.
5. Related listings and "Often bought together".
6. "Report this listing" link.

### Checkout `/checkout`

1. Order summary: items, license per item, seller.
2. Signed-in buyers only. A signed-out buyer signs in with an email link first and the cart is kept, so the purchase lands in their library.
3. Payment through Stripe Checkout or Elements (open decision). With hosted Stripe Checkout, the consent checkbox and terms text use Checkout's own consent and custom-text options.
4. Tax line and total, with all fees shown before payment.
5. EU buyers: consent checkbox for instant delivery of digital content.
6. Turnstile check, which stays invisible unless traffic looks automated.
7. Terms and refund policy links next to the pay button.

### Order confirmation

What was bought, how to access it (download, license key, repo invite, API key, booking link), and a "Go to library" button.

### Library `/library`

1. Tabs: All · Downloads · Subscriptions · API keys · Services.
2. Each item: name, version, "Update available" tag, security status, action buttons.
3. A red banner at the top if any owned item was pulled or failed a new scan, with steps to take.

### Seller dashboard `/sell`

1. Last 30 days: sales, revenue, net earnings, refunds.
2. Needs your action: failed scans, unanswered questions and messages, reviews awaiting reply.
3. Listings table: name, status, risk, version, sales, last updated.
4. Payout summary: available, pending, next payout date.

### Listing wizard `/sell/new`

Steps, with a progress stepper and drafts saved automatically:

1. Type and department.
2. Details: name, summary, description, screenshots, demo.
3. Delivery: upload files, connect a repo, or enter an endpoint.
4. Manifest: permissions with reasons, network domains, dependencies, data handling.
5. Pricing and license.
6. Review and submit.

After submitting: scan progress, then findings with a plain explanation of how to fix each one.

### Admin review queue `/admin/review`

1. Table sorted by risk, then age. Columns: listing, seller, risk, top findings, waiting time.
2. Detail view: findings, manifest, sandbox log, diff from the previous version, seller history.
3. Actions: Approve, Request changes, Reject. Request changes and Reject require a written reason, which is sent to the seller.

### Account security `/account/security`

Passkeys, 2FA, active sessions with "Sign out everywhere", and login history.

### Sign in and sign up `/account/sign-in`, `/account/sign-up`

1. Continue with GitHub, Continue with Google, then email for a sign-in link; passkey sign-in when the device supports it.
2. Turnstile on sign-up.
3. After sign-up: verify email, then a short choice of "I want to buy" or "I want to sell", which can be changed later.

### Seller storefront `/s/[seller]`

Banner and avatar, name with Verified badge, bio and links, rating and response time, then all listings in a grid with sort and a type filter, plus a Follow button.

### Compare `/compare?ids=`

Up to 4 listings side by side: price, license, risk level, permissions, rating, last update, platforms. Rows where they differ are highlighted.

### Messages `/messages`

Threads list on the left, the open thread on the right (stacked on phones). Each thread is tied to an order or listing. Links are checked and off-market payment requests are blocked with a warning to both sides.

### Error pages

404 and 500 pages keep the header and search bar, say plainly what happened, and offer search and a link home. Never show stack traces. The 500 page also offers Try again. Until search exists (P6-02) they offer the link home only (D-032).

## Components

All live in `src/components/ui` (primitives) or `src/components/features` (composed). Variants are set by props, never by restyling. A dev-only page at `/dev/ui` shows every component in every variant, in light and dark mode, for visual checks, and `npm run test:e2e:dev-ui` tests it (see "How the layout check works").

How primitives are built (D-027):

- One file per component, named in kebab case (`icon-button.tsx`). Variant names are exported lists (`BUTTON_VARIANTS`) with a class map per list, so tests can check every variant.
- Server Components by default. Behavior that is easy to get wrong for keyboard, touch and screen reader users (pressing, links, focus, keyboard navigation, overlays, form controls) comes from React Aria (`react-aria-components`, imported by subpath such as `react-aria-components/Button`), styled only with token classes and its state attributes (`data-hovered:`, `data-pressed:`, `data-focus-visible:`, `data-disabled:`, `data-pending:`). A file that imports React Aria starts with `"use client"`, and no other file does. Lists and class maps that Server Components also need go in a separate file without the directive (`button-styles.ts`), because a Server Component that imports a constant from a client file gets a reference, not the value.
- No hard-coded text: every visible or accessible string (labels, `aria-label`, alternative text, a loading button's "Saving", an external link's "(opens in a new tab)") is a prop the caller fills from the i18n messages. An empty one throws, because it is what screen readers announce.
- `className` is for layout only (a margin, `w-full`), never colors or sizes.
- Buttons and IconButtons are at least 44 by 44 px on touch screens (`pointer-coarse:`); every other control is at least 24 by 24 px, except links inside a sentence.
- A loading Button keeps its focus, ignores every press and shows a spinner inside a progress bar named by `loadingLabel`, so screen readers hear "Saving Save" and that it is unavailable.
- Breadcrumbs are a `nav` landmark around an ordered list; the current page is plain text with `aria-current="page"`, not a link.
- Form controls (D-028) sit inside a React Aria field and use `FormField` from `form-field.tsx`: the label above, then the control, then help text and the error, which React Aria ties to the control with `aria-describedby`. A control React Aria has no field for (the price Slider, FileUpload) wraps itself in `FieldContext` and ties the ids itself. Their shared classes are in `field-styles.ts`. Text controls are 40 px tall (44 px on touch screens) with 16 px text. A native control hidden inside a custom one (Checkbox, RadioGroup, Switch, Slider thumbs) stays focusable, and the visible part draws the focus ring from `data-focus-visible`. Read-only fields sit on a surface; React Aria's Select and Slider have no read-only state, so a read-only Select is a read-only text field and a read-only Slider a static track, both with hidden inputs that still submit the value. A Select's or Combobox's list is React Aria's `Popover`, placed like the other floating layers (D-029): on the `dropdown` layer through `FLOATING_LAYER_STYLE`, and inside a Dialog or Sheet in its panel; the Select's list is modal, so on the page it renders in a container that declares `data-layout="dialog"` for its click catcher, like Popover and DropdownMenu. Prices are integers in minor units, shown with `formatMinorUnits()` from `src/lib/minor-units.ts`. FileUpload checks type, size and count with `src/lib/file-checks.ts` and never uploads: the caller sends the files (to R2 through presigned URLs, later) and passes each file's progress back.
- Overlays (D-029): Dialog and Sheet put a backdrop on the `overlay` layer and the panel on the `dialog` layer, both with `data-layout="dialog"`; Popover, DropdownMenu and Tooltip sit on the `dropdown` layer through `FLOATING_LAYER_STYLE` (`overlay-layer.ts`), which overrides React Aria's own inline `z-index`. Inside a Dialog or Sheet they render in its panel, so they stay reachable while the page behind is hidden. Focus goes to the dialog itself when it opens, so screen readers read its name and description first. An `alertdialog` needs a `description` and ignores a click outside. A menu is named by its button. Transitions use the `duration-*` tokens and React Aria's `data-entering` and `data-exiting` states, which the reduced-motion rule turns off.

### Primitives

| Component | Variants and notes |
| --- | --- |
| Button | primary, secondary, ghost, destructive; sizes sm, md, lg; loading state; icon left or right |
| IconButton | needs an `aria-label` |
| Link | inline, standalone; external links show an icon |
| Input, Textarea | empty, filled, disabled, read-only, error; built-in character count option |
| Select, Combobox | Combobox searches long lists such as departments |
| Checkbox, RadioGroup, Switch | with label and help text; RadioGroup options have help text of their own |
| Slider | price range filter: two thumbs, integer minor units, prices formatted for the locale |
| FileUpload | drag and drop or pick, progress the caller reports, size and type limits shown, wrong files turned away with an error; uploads nothing itself |
| FormField | wraps a label, the input, help text and the error message |
| Card | plain container |
| Badge | neutral, info, success, warning, danger |
| Avatar | image or initials |
| Tabs | the arrow keys, Home and End move between tabs and show each one; tabs never wrap: the list scrolls sideways when they don't fit; the selected tab has a 2 px underline |
| Accordion | Enter and Space open and close a section; one open at a time, or several; headings at the level the page needs |
| Table | React Aria's grid: sortable columns (the caller sorts, on the server for a paginated list), row selection with checkboxes, an empty state; columns as wide as their content up to 320 px; scrolls sideways inside a Scroller. A sticky header and phone cards wait for the first long table (D-030) |
| Scroller | a named, focusable region that scrolls sideways (`data-layout="scroller"`), for anything wider than its column |
| Breadcrumbs | |
| Stepper | for the listing wizard: an ordered list; the current step is `aria-current="step"`; completed steps show a check mark and say so in words; stacked on phones, in a row from `md` |
| Dialog | focus trapped, closes on Esc; full screen below `sm`, a centered box of at most 512 px from `sm`; `alertdialog` role for a question |
| Sheet | bottom sheet on phones and tablets, side drawer at the inline start from `lg` |
| Popover, Tooltip, DropdownMenu | Popover is a small dialog with a heading; a tooltip only repeats or adds to its button's name and never shows on touch; menu items have a `danger` tone |
| Toast | success, error, info; auto-dismiss except errors; one `ToastRegion` per page with a `ToastQueue` |
| Banner | page-level alerts |
| EmptyState | icon, message, one action |
| Skeleton, Spinner, ProgressBar | loading states |
| CodeBlock | plain text in `<pre><code>`, never wrapped, scrolling sideways in a Scroller; an optional copy button that announces the result. Syntax highlighting waits for a highlighter (a new dependency, D-030) |

### Feature components

| Component | Notes |
| --- | --- |
| SearchBar | suggestions as you type, recent searches, keyboard navigation |
| CommandPalette | Ctrl or Cmd+K; searches listings, pages and actions |
| Filters | desktop column and phone sheet share one component |
| ReviewItem, ReviewSummary | single review; AI pros and cons with links to sources (P2) |
| QuestionThread | listing Q&A with seller and buyer answers |
| MessageThread | order-linked messages with blocked-content warnings |
| LibraryItem | owned item with version, security status and actions |
| InstallButton | one-click install targets: Claude, Cursor, VS Code, GitHub fork, Vercel deploy (P2) |
| UptimeBadge | live uptime and response time (P2) |
| SbomViewer | dependency list with known-vulnerability flags (P2) |
| ListingCard | name, seller, type, price, rating, risk badge |
| SellerCard | name, Verified badge, rating, response time |
| RiskBadge | low, medium, high, blocked: fixed color plus a text label |
| TrustBadge | Scanned, Verified seller, Audited, Free |
| PriceTag | free, one-time, monthly, usage-based |
| Rating | stars plus count; read-only and input modes |
| PermissionList | plain-language list of what a listing can access |
| ScanFinding | severity, message, and how to fix it |
| StatCard | number, label, change from the last period |
| Chart | line and bar, for seller and admin dashboards |
| Header, Footer, SkipLink | site-wide, in `SiteShell` (D-032) |
| CookieBanner, CookieSettingsDialog, CookieSettingsButton | the cookie choices; the dialog loads when first opened |
| LanguagePicker, CurrencyPicker, ThemePicker | in the footer and the account menu |
