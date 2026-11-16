# Trader World AI — Obsidian Glass Edition

An integrated Next.js project built from the supplied `src.zip`. The existing dashboard and all 24 module routes are preserved. The public home page is a minimal AI prompt experience with an **Apple-inspired black / silver frosted-glass theme** and a quiet animated technical-analysis chart in the background. The searchable Central Tool Library remains available at `/tools` and `/dashboard/tools`. The same dark design language extends to the existing login and workspace shell. The dashboard has a matching animated Apple-style glass overview and a persistent light/dark theme switch.

## Black glass visuals

- `src/components/homepage/market-atmosphere.tsx` draws a deterministic decorative candlestick chart, moving analysis scan, subtle glass insight cards and illustration disclaimer. It does **not** use a market feed or imply live quotes.
- `src/app/ai-first.css` styles the AI-first landing page, public Central Library, assistant details, responsive layouts, and animations.
- `src/app/obsidian-glass.css` provides the black/silver glass treatment for the pre-existing login and authenticated dashboard shell, while preserving their component logic.
- Every new animation respects the user's `prefers-reduced-motion` setting. For reduced-motion users, the chart remains visible but static.
- Accent colors are deliberately monochrome / icy silver, with a restrained sea-glass teal only in illustrative chart lines. No purple landing-page theme remains.

## Run locally

Requirements: Node.js 20+.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Visit `http://localhost:3000`. Use the existing `/register` route to create a **browser-local demo account**, then explore the authenticated workspace. Do not use the demo account for real personal data or production authentication.

## Live AI integration

Set `OPENAI_API_KEY` in `.env.local`. **Do not turn on live AI for an untrusted public deployment until real authentication, user-level authorization, and durable per-account rate limiting are implemented.** The included in-memory IP limiter is demo-only. The `/api/assistant` route talks to OpenAI Chat Completions from the server, without exposing the key in the browser. Optionally specify `OPENAI_MODEL`. Without a key, the assistant gives an explicit configuration error, not fabricated answers. Chart screenshots (JPG, PNG, WebP, max 4 MB) can be attached inside the signed-in AI workspace. The public home page transfers a selected image to the signed-in workspace using the browser’s IndexedDB; the image is only sent to the AI when the user submits it.

## Important boundaries

- Authentication and sessions in the supplied code use localStorage demo identities, **not a production auth service**. A backend, secure cookies and user data authorization are required before public deployment.
- The original sample-market data, alerts, and a number of dashboard modules are illustrative or browser-local. They have not been represented as live.
- Live prices, market news, official broker conditions and regulation are not fetched by this project. The AI system prompt explicitly forbids inventing them.
- The source archive contained `src/` only (no `public` assets, font files, original package manifest, or secret configuration). A runnable project manifest and system-font fallback are supplied, and no font files are bundled.
- Public hero suggestions prefill the question and forward it into the signed-in AI workspace; the user sends the question from there.
- The login reference URL was not accessible while integrating, so the palette uses the supplied source's lavender/violet/cyan tokens.

## Routing

`/` AI-first public landing; `/tools` searchable directory; `/login` `/register` existing demo auth; `/dashboard` and `/dashboard/overview` market overview; `/dashboard/ai` dedicated AI chat; `/dashboard/tools` integrated directory; `/dashboard/*` original tools. Landing-page AI prompts continue opening `/dashboard/ai`. The pricing link on the landing page points to the transparent `/#pricing` access section.

## Verification

All 145 TypeScript and TSX files passed syntax transpilation, and all 24 library destinations resolve to existing dashboard route files. A full `npm install` / `next build` could not run in the authoring environment because it cannot reach npm registry DNS. Run `npm install && npm run build` in an environment with access to npm before deployment.

## Appearance toggle (Light / Dark)

The top bars on the public landing page, Central Tool Library, sign-in/register, and signed-in dashboard include a sun/moon theme toggle. Dark mode is the default; light mode uses a silver/white glass palette, and the decorative animated chart illustration remains visible in both themes. The selection is saved in browser `localStorage` under `twai-color-theme` and restored before the page paints. The setting also updates across browser tabs. When storage is blocked, switching still works for the current page session. The toggle is keyboard-accessible and the theme respects reduced-motion preferences.

## Matching black-glass dashboard (latest update)

- `/dashboard` now opens the visually redesigned Overview after signing in; it retains the underlying sample market cards, existing interactive timeframe chart, AI insights, market table, watchlist buttons, and all 24 feature routes. The separate AI-first workspace is still available at `/dashboard/ai`.
- `src/components/dashboard/dashboard-hero.tsx` adds a responsive market-analysis masthead with an illustrative animated candlestick chart, structure guides, scan effect, prominent **Ask Trader World AI** and **Explore tools** actions, and a data disclaimer. It never produces a fabricated live-price or trading signal.
- `src/app/dashboard-glass.css` is the final design layer for the dashboard's two themes: black/silver frosted glass in dark mode and white/silver frosted glass in light mode. It also makes the older module styling visually consistent and fixes high-specificity legacy color overrides.
- The shared sun/moon toggle remains in the dashboard top bar, saves the selection in browser storage, and continues to affect the home page, sign-in page, Central Tool Library, and all dashboard routes.
- The sidebar now has an actual working search/filter input for navigation labels plus a one-click **New AI research** shortcut. The original grouped navigation, collapse control, and mobile drawer remain available.
- All decorative dashboard animations respect `prefers-reduced-motion`. The illustration is explicitly **demo visualization**, not live market data.

### Verification of this update

The updated TS/TSX files and CSS files were checked for syntax, existing routes and sidebar destinations were checked, and the ZIP is verified for corruption. A full Next.js build and browser QA require installation of dependencies (`npm install`) in an environment with access to npm; those have **not** been completed in this environment.

## Reference-inspired dashboard workspace (November 15 update)

The `/dashboard` Overview now uses `src/components/dashboard/intelligence-dashboard.tsx` and `src/app/intelligence-dashboard.css`. It follows the **publicly verifiable product workflow** at `https://twai-user.vercel.app/` while retaining the Obsidian Glass landing-page look. The reference `https://twai-user.vercel.app/dashboard` was behind a secure demo-session check when reviewed, so this is **not** a pixel-perfect reconstruction of inaccessible signed-in content.

New overview:

- Compact personalized welcome and an animated, decorative candlestick hero.
- AI research composer: submits the entered question to a **new local conversation view**; it does not fake an AI reply. It uses the existing `/api/assistant` integration only after the user sends from the assistant workspace.
- Six destination cards for Chart & Strategy AI, Broker comparison, Prop firm comparison, Risk Planner, Economic Calendar and Journal.
- Local workspace counters derived from the existing `twai-workspace` browser data, not fabricated account metrics.
- A functioning **USD risk-budget calculator** (account balance × risk percentage). It is not a position sizing, pip value, margin, or broker calculation.
- Recent AI threads (when stored) and meaningful empty states.
- Searchable module shortcuts, plus a link to the full Central Library.
- The prior sample market summaries, interactive timeframe chart, target alerts and star-based watchlist functionality remain available in the collapsed **Sample market research board** beneath the new overview. The Watchlist route retains its original expanded board.
- Existing persistent Light/Dark theme toggle, demo authentication, sidebar and 24 screen routes remain in place. Background analysis animations respect `prefers-reduced-motion`.

### Important test limits

All TypeScript/TSX files passed syntax transpilation and the CSS parsed without syntax errors. This is **not** equivalent to a full Next.js build, type check with dependencies, or runtime browser QA. Install dependencies and run `npm run build` before deploying. Existing data remains sample/browser-local unless an explicitly configured backend is present.
