# The new page uses React, Vite, Radix UI and CSS Modules

The overall-look prototype settled on the TIM brand look (a deep blue sidebar, graphite dark theme, custom flyouts,
confirmations side panel and resizable Desk chat panel) rather than Fluent 2 or GitHub Primer, so a pre-styled design
system would work against the chosen look. The new page lives in `web/` and is built with **React**, **Vite** and
**TypeScript**:

- **Components and styling**: **Radix UI** headless primitives for keyboard navigation, focus management and ARIA
  (dialogs, popovers, dropdown menus, tooltips, tabs, collapsibles), styled with **CSS Modules** over TIM brand design
  tokens in CSS custom properties (light and dark, reusable outside React if other tools adopt the same look later),
  and **Lucide (`lucide-react`)** for tree-shakeable 2 px stroke icons.
- **Routing and state**: a small typed **hash router** (works the same on `/next#/...`, on `/#/...` after the switch,
  and with one-time links from Windows toasts) and **React Context** over the existing SSE stream (`/events`) and
  `fetch`, with no external routing or state-management library.
- **i18n (ADR 0001)**: a small typed TypeScript catalogue checked at compile time so every message code and parameter
  exists in both Italian and English, using the browser's `Intl` APIs for dates, numbers and plurals, with no external
  i18n library.
- **Tests**: **Vitest** and **React Testing Library** for component tests; **`pytest` and Python `playwright`** for
  end-to-end tests against a Desk wired to the existing Python fakes (`FakeLevels`, `FakeUpstreams`, `FakeClock`,
  `FakeRuntime`), so tests drive the fakes in-process without test-only control endpoints.
- **Build and serving**: a dedicated `node:22-slim` stage in the `Containerfile` (trusting `certs/zscaler-root-ca.crt`
  for `npm ci`) builds `web/dist/`, and the final Python image keeps only the built files, served by Python on `/next`
  behind the page key; no CDN, no built files committed. Locally, `npm run dev` proxies API and SSE calls to Python on
  8479, and Python falls back to `web/dist/` when present so local end-to-end tests need no container rebuild.

## Considered options

- **Lit + Vite**: standard Web Components and the closest to today's vanilla page, but Shadow DOM complicates
  cross-component focus and ARIA and the ecosystem of headless accessible primitives is sparse, leaving too much
  accessibility plumbing to hand-roll.
- **Svelte 5 + Vite**: smaller bundle and concise syntax, but a smaller ecosystem for complex desktop-like views
  (Calls, Transaction path, streaming Desk chat) and fewer colleagues familiar with Svelte 5 runes; on `127.0.0.1` the
  bundle-size difference is negligible.
- **Pre-styled component libraries (Fluent UI, Primer, Mantine)** or **Tailwind CSS**: pre-styled kits fight the custom
  TIM brand tokens; CSS Modules keep plain CSS readable for colleagues who are not frontend specialists.
- **`i18next` / `react-intl`**: unnecessary boilerplate for two languages whose message codes we own end to end.
- **`@playwright/test` in Node**: would keep all frontend tests in TypeScript, but driving the Python fakes (clock
  advances, drops, incoming confirmations) would require a subprocess harness with test-only HTTP control endpoints.

## Consequences

- Section prototypes built on throwaway branches in `prototypes/<name>/` use React + Vite and are viewed locally with
  `npm run dev` (reusing `web/`'s TIM tokens and shell once the new page shell lands on `/next`), rather than by
  double-clicking a single static HTML file.
- `web/dist/` and `web/node_modules/` stay out of git (`.gitignore`); building the container image runs `npm ci` in the
  Node build stage and therefore needs the Zscaler CA certificate in that stage too.
- Running the end-to-end suite locally requires `playwright` in the Python test environment and a fresh `npm run build`
  in `web/`.
