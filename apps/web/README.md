# PlasmoLens web

The website: a static single-page app that is a front end to the same `ml/` pipeline through the
API (RULES §8). It never processes images or runs a model. Files go to `POST /api/v1/...`
unchanged, and results come back from the server.

Stack (DECISIONS 2026-12-11 / 2026-12-12): Vite + React 19 + TanStack Router (file routes) +
TanStack Query, Tailwind CSS v4 on the shared tokens (`@plasmolens/tokens`), shadcn/ui-style
components on Radix (`src/components/ui`), Motion, i18next (English + Arabic, full RTL), and the
Orval-generated client (`@plasmolens/api-client`).

## Run locally

```bash
# from the repository root
uv run python ml/scripts/build_demo.py                 # 20 TRAINING cells → public/demo (git-ignored)
uv run uvicorn plasmolens_api.main:app --port 8000      # the API
pnpm install
pnpm --filter @plasmolens/web dev                       # http://localhost:5173 (proxies /api → :8000)
```

## API gateway

Vite dev and preview forward HTTP and WebSocket traffic under `/api` to
`http://127.0.0.1:8000`. Set `PLASMOLENS_API` in the Vite process environment to change
the upstream. Use a local FastAPI process with its proxy secret unset for these modes.
The browser always connects to the web origin, including `/api/v1/rooms` for live games.

For Cloudflare Pages, use `apps/web` as the project root, `pnpm build` as the build command
and `dist` as the output directory. The project root contains `functions/api/[[path]].ts`.
Pages serves the SPA and demo assets separately. Prepare the training demo assets before
the build as shown above. Configure these runtime bindings for each Pages environment.

| Binding | Value |
|---|---|
| `PLASMOLENS_API` | FastAPI HTTPS origin, for example `https://api.example.org`, with no path or query |
| `PROXY_SECRET` | Encrypted Pages secret matching the FastAPI server's `PROXY_SECRET`. Keep it out of browser variables and source control. |

The function preserves the path, query, request body and WebSocket upgrade. It sets
`X-Proxy-Secret`, generates a request ID and sends the Cloudflare client address in
`X-Client-IP`. Configure `CLIENT_IP_HEADER=x-client-ip` on the API only when it enforces
the matching secret. Missing bindings return 503 and upstream connection failures return 502.

## Checks

```bash
pnpm --filter @plasmolens/web typecheck
pnpm --filter @plasmolens/web lint
pnpm --filter @plasmolens/web test                      # Vitest: i18n parity, formatting, result screen
pnpm --filter @plasmolens/web exec playwright test      # E2E + axe (WCAG 2.2 AA), desktop + iPhone; needs the API
```

## Screens

| Route | What |
|---|---|
| `/` | Landing: the glass-slide signature, the 8 steps, honest test numbers, what it is not |
| `/analyse` | Upload one cell (PNG/JPEG/WebP; HEIC refused with a fix) |
| `/result/$id` | Verdict plate (frosted label, specimen well, probability with cut-off, borderline state), the 8 step images (RULES §5) with a zoom viewer, why (features for / against), similar training cells, PDF / share card / JSON |
| `/batch` | Many cells → parasitemia with Wilson and corrected intervals; CSV / JSON / PDF export |
| `/demo` | 20 training-split cells (never test, R7) |
| `/history` | On-device history (localStorage, last 25) |
| `/model` | How it works: pipeline, one-time test metrics, model comparison, feature families, all 88 features, limitations |

## Design rules kept in code

- Glass (`.pl-glass`) only on chrome: the floating top bar (≥ 768 px) and the tab bar (< 768 px),
  with fallbacks for no `backdrop-filter`, Reduce Transparency and Increase Contrast.
- Cell images sit in black specimen wells and are never filtered, tinted or blurred. An e2e test
  checks this.
- Verdict colour always comes with an icon and the word: ring-spot means Parasitized,
  check-ring means Uninfected, a triangle means borderline or warning.
- Motion: one entrance (the verdict plate and probability bar, then the step images in order).
  `MotionConfig reducedMotion="user"` removes movement when Reduce Motion is on.
- English-only server text (feature names and meanings, PDFs) is wrapped in `<bdi lang="en">`
  so it renders correctly in RTL.

## Sources (AGENTS.md §2)

| Topic | Sources | What they confirm |
|---|---|---|
| Pages gateway | [Pages routing](https://developers.cloudflare.com/pages/functions/routing/), [Function location](https://developers.cloudflare.com/pages/functions/get-started/), [Bindings](https://developers.cloudflare.com/pages/functions/bindings/) | Double brackets match nested paths. Pages loads functions from the project root and supplies environment bindings at request time. |
| Forwarding | [Cloudflare request modification](https://developers.cloudflare.com/workers/examples/modify-request-property/), [WebSockets](https://developers.cloudflare.com/workers/runtime-apis/websockets/) | Construct a request with a changed URL and headers. Fetch handles the WebSocket upgrade. |
| Vite proxy | [Server proxy](https://vite.dev/config/server-options.html#server-proxy), [Preview proxy](https://vite.dev/config/preview-options.html#preview-proxy) | Both modes support the same proxy rules, including WebSocket forwarding with `ws: true`. |
| Guided tips | https://developer.apple.com/design/human-interface-guidelines/onboarding and https://www.nngroup.com/articles/mobile-instructional-overlay/ | Guided tips: context-specific tips placed near the area they explain, few and short (no long chains), optional, not shown again once skipped, easy to find again (Settings / footer “Show tips again”). |
| Tip dialog | https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/ and https://developer.mozilla.org/en-US/docs/Web/API/Element/scrollIntoView | Tip card is a modal dialog: focus moves in, Tab stays inside, Escape closes, focus returns; the target is scrolled into view (instant under Reduce Motion). |
| TanStack Router + Vite | [Installation with Vite](https://tanstack.com/router/latest/docs/framework/react/installation/with-vite), [Automatic code splitting](https://tanstack.com/router/latest/docs/framework/react/guide/automatic-code-splitting) | `tanstackRouter({ target: "react", autoCodeSplitting: true })` placed before `react()`; routes in `src/routes` |
| Tailwind CSS v4 | [Using Vite](https://tailwindcss.com/docs/installation/using-vite), [Theme variables](https://tailwindcss.com/docs/theme) | `@tailwindcss/vite` plugin, `@import "tailwindcss"`, `@theme inline` for variables that point at other variables (our tokens) |
| shadcn/ui on Radix | [shadcn/ui Vite install](https://ui.shadcn.com/docs/installation/vite), [Radix Primitives](https://www.radix-ui.com/primitives/docs/overview/getting-started) | `@/` alias, cva-based components, the unified `radix-ui` package (`Dialog`, `Slot`) |
| Motion | [Quick start](https://motion.dev/docs/react-quick-start), [MotionConfig](https://motion.dev/docs/react-motion-config) | `motion/react` import; `reducedMotion="user"` drops transforms only, so the blur is removed by hand with `useReducedMotion()` |
| i18next RTL | [i18next API `dir()`](https://www.i18next.com/overview/api#dir), [W3C: structural markup and RTL](https://www.w3.org/International/questions/qa-html-dir), [i18next plurals](https://www.i18next.com/translation-function/plurals) | `<html dir>` from `i18n.dir()` on `languageChanged`; `<bdi>` isolation for English inside Arabic; CLDR Arabic plural forms (`_one/_two/_few/_many/_other`) |
| WCAG 2.2 | [Focus visible 2.4.7](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible), [Non-text contrast 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast) | visible focus rings with ≥ 3:1 contrast against their background |

## iPhone access during an exhibition

Visit the [public website](https://plasmolens.pages.dev) in Safari, tap Share, then Add to Home Screen and enable Open as Web App. The web version still needs the live server for analysis and multiplayer games. The iOS shortcut opens the website and has its own browser storage. [WebKit](https://webkit.org/blog/13878/) documents home-screen icons and [MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/display) explains standalone display.

## All features and Copilot

Open [All features](https://plasmolens.pages.dev/studio) from the homepage or navigation. The category menu limits the directory to a short list. From a result, All features keeps the selected cell for compatible tools. A shared tool URL opens the picker if the browser does not have that result.

[Copilot](https://plasmolens.pages.dev/copilot) uses the same English and Arabic search index as mobile. Search terms stay in the browser. Choose a match or press Enter to open the first one. Image tools send the selected cell to the existing analysis API. Competition mode can play saved cases offline while the page stays open.

[React](https://react.dev/learn/rendering-lists) describes stable keys for filtered lists. [TanStack Router](https://tanstack.com/router/latest/docs/framework/react/guide/search-params) describes validating route search parameters.
