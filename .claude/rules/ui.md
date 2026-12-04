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
- **Tokens:** all colors, sizes and radii are CSS variables in the `@theme` block of the global stylesheet (Tailwind v4 has no JavaScript config by default). No one-off hex values in components.
- **Risk colors are fixed everywhere:** low green, medium amber, high orange, blocked red. Always paired with a text label, never color alone.
- **Light and dark mode** from day one.
- **Type:** one sans-serif for text, one monospace for code. Scale: 12, 14, 16, 20, 24, 32.
- **Spacing:** 4 px grid. Corner radius 8 px. 1 px borders. No heavy shadows or gradients.
- **Layout:** mobile-first; works at every width from 320 to 1920 px with no horizontal scroll; max content width 1200 px. Follow the screen-size table and layout safety rules in `docs/UI.md`.
- **Listing card** shows name, seller, type, price, rating and risk badge.
- **Listing page, above the fold:** name, price and buy button, risk badge, plain-language permission summary, seller, rating.
- Every page has loading, empty and error states.
- **Copy:** plain words, no hype, sentence-case buttons ("Buy now", "Submit for review").
- **Accessibility:** WCAG 2.2 AA, which also covers the 2.1 AA level that the European Accessibility Act points to. Semantic HTML, labels on every input, full keyboard use, visible focus, touch targets at least 24 by 24 px, and 44 by 44 px for primary actions on touch screens.
- Reuse `components/ui`. Don't restyle components page by page.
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
- Self-hosted fonts, two families at most, subset, `font-display: swap`.
- Every page renders per request, because each response carries its own Content Security Policy nonce (D-023). Public listing and department pages read their data from a cache that is revalidated when a listing changes. Personal pages are never cached.
- Every page a pull request adds or changes loads with zero Content Security Policy violations; add it to `tests/e2e/security-headers.spec.ts`.
- Every hot-path query uses an index. No N+1 queries. Every list is paginated. Queries over 200 ms are logged.
- No third-party scripts on checkout except Stripe.

## SEO rules

- Public pages render on the server, with a unique title and description each.
- Canonical URLs, plus `hreflang` links between language versions.
- Listing pages carry structured data (`SoftwareApplication` or `Product`) with price and rating.
- `sitemap.xml` is generated from the database; `robots.txt` blocks `/account`, `/sell`, `/admin`, `/checkout`, `/library` and `/api`.
- Filtered search result pages are `noindex`.
- Department and subcategory pages with fewer than 3 live listings are `noindex` and left out of the sitemap, so 1,187 near-empty pages don't count as thin content.
- When a slug changes, the old URL 301-redirects to the new one.
