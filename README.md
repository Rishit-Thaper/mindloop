# MindLoop

MindLoop is a mobile-first social brain-game and intentional scrolling prototype. It runs entirely in the browser.

## Run locally

Use Node.js 22.18 or later.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. `npm run build` type-checks and creates the production site in `dist/`. `npm test` runs the game and state tests.

Home opens a populated demo game library. Home shows streak, XP, MindCoins, the daily workout, and one game per selected category. Use **More** to browse the full category or change the categories from the filter settings. Achievements and friend activity live in the separate Feed tab. The default theme is black and white. Open **Profile → Create your own profile** to try the full welcome and onboarding flow. The demo login is `alex@mindloop.demo` with password `mindloop`. Use fictional details for a new account. Guest mode gets its own progress on the device.

## Play and progression

Swipe vertically, use the mouse wheel, or focus the game feed and use the up and down keys. The footer also offers Back and Skip controls. The core feed has eight procedural games plus reaction speed, vocabulary, and general knowledge. The daily workout uses a fixed set of three seeded games for the local date. XP increases levels, game difficulty advances with completions in the same game, and MindCoins are spent independently in the shop.

A streak day is earned by completing the daily workout or three eligible rounds. A purchased shield can protect an eligible gap on the immediately preceding day. Extra paid hints are usable in practice. Challenge, daily, level, streak, and duel rewards use distinct receipt keys. Replay preserves the original rewarded result and never grants the same challenge reward twice.

## Code layout

- `src/games/catalog.ts` defines metadata, unlock levels, and categories. `engine.ts` turns a seed and difficulty into a challenge, validates responses, scores attempts, provides hints, fingerprints puzzles, and generates the daily lineup. The Play feed uses onboarding preferences to order available games and checks recent fingerprints before presenting a puzzle.
- `src/components/GameRound.tsx` renders and interacts with challenge data. It delegates validation and rewards to the engine and state layer. The same renderer is used for practice, daily workouts, duels, and boss rounds.
- `src/state/economy.ts` applies game results, streaks, levels, purchases, and reward receipts. `src/state/store.tsx` exposes account state and persists updates. `src/services/repository.ts` is the storage and auth boundary.
- `src/pages/` contains the routed features. `src/components/` provides the HUD, layout, modal, calendar, and reusable UI.

## What is simulated

Auth providers and password recovery are local. Social players, following, comments, notifications, rankings, and opponents use mock data and local updates. App interception only happens when the user opens a preview. Demo statistics and time avoided are estimates. The browser requests vibration only when supported, and sound is opt-in.

## Capacitor and Supabase

Use the Vite production output as Capacitor’s `webDir`. Hash routes work with a static app shell. Implement the interface in `src/services/native.ts` with a Capacitor plugin registered on Android and iOS. Keep the web implementation as a fallback. Native usage permissions, device activity events, and any restriction or interruption UI are separate platform work. Feature availability depends on Android usage access and the iOS Screen Time frameworks, entitlements, and user authorization. Only sync native data when the user opts in.

Replace the browser repository and local account helpers with an authenticated service adapter. For an asynchronous backend, load the state snapshot before rendering the protected routes and apply optimistic updates with reconciliation. Keep puzzle generation and presentation client-side. Validate scored results server-side and record each reward with a unique receipt in the same database transaction as the updated balance. Scope account, inventory, and transaction rows with Supabase Row Level Security. Upload published achievement assets separately if social profiles become shared across devices.

The [design system](DESIGN_SYSTEM.md) covers the in-app component guide, navigation behavior, and the plan for keeping interactions fast with Supabase.
