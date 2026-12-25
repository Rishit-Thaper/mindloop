# MindLoop design system

The live component guide is available from **Settings → Design system**. It uses the same components and styles as Home, Play, Daily Challenge, and Profile.

## Visual foundations

| Role           | Dark default           | Use                                         |
| -------------- | ---------------------- | ------------------------------------------- |
| Canvas         | `#090909`              | App background                              |
| Surface        | `#101010`              | Cards, forms, dialogs                       |
| Raised surface | `#1b1b1b`              | Illustrated card covers and quiet selection |
| Text           | `#f5f5f5`              | Titles and primary content                  |
| Secondary text | `#a1a1a1`              | Metadata and supporting copy                |
| Border         | `#292929`              | Dividers and component outlines             |
| Primary action | `#f5f5f5` on dark text | The main action in a flow                   |

Use the semantic tokens in `src/styles.css` so light mode can provide its own values. The UI is monochrome. Puzzle colors remain gameplay information in games like Colour Focus.

Use the system sans-serif stack. Page titles are roughly 32–60 px depending on the screen, section headings are 18–20 px, main copy is 15 px, and supporting copy is 11–13 px. Use the spacing scale of 4, 8, 12, 16, 24, and 32 px. Controls use a 9 px radius and panels use 14 px. Apply the spacing, radius, and timing tokens from `src/design-system.css` to new screens.

## Components and layout

- Use a high-contrast primary button for the main decision, such as **Continue with Google**, **Start workout**, or **Save changes**. Use `TextLink` or `TextButton` for account and secondary actions, including **Edit profile**.
- Use `Header` for titles and meaningful back destinations. Keep the mobile top bar to the brand and notifications. The five tabs use a bottom bar on mobile and a side rail on desktop.
- Use `GameCard` with original flat artwork from `LibraryArt` for game discovery. The card opens the game details and its play control starts a round directly.
- Use `AvatarPicker` for account creation and profile editing. Orbit, Bolt, Pixel, Moon, Echo, Comet, Ghost, and Tempo are built-in character avatars. Existing photo avatars stay readable. Loop is the monochrome pet for guest sign-in states. Keep the tab bar visible behind those prompts and respect reduced motion.
- Use semantic form labels, inline validation, focus rings, clear pressed states, and descriptive labels for icon-only controls. Use `Modal` for one decision and restore focus on close. Use `Empty` to explain a missing result and offer a useful action.
- Keep motion short. The timing scale is 140 ms for controls and 220 ms for screen effects, with reduced-motion preferences respected. Let play feedback and progress take visual priority.

## Fast navigation and the backend contract

A main tab replaces the active tab entry. Opening a detail creates one additional history entry. Subsequent details replace that entry, and their visible Back links use a meaningful destination. Switching tabs from a detail returns to the tab entry and replaces it. Browser Back from a detail returns to the originating tab. Hardware Back can follow the same policy when the Capacitor adapter is added.

The router warms common screens after first render and preloads routes on pointer or keyboard intent. The shell stays visible when a screen chunk loads. Local prototype data renders immediately.

With Supabase, keep the last usable data in a query cache scoped to the account. Render cached content first and refresh in the background. Use a small content-shaped loading state for the first uncached visit. Optimistically update reversible actions and reconcile failures. Show game feedback immediately and keep currency rewards pending until the server validates and records them. Use a stable attempt ID for retries. Clear account-scoped data when switching accounts or signing out.

## Signup

The full-screen welcome has two account actions, **Continue with Google** and **Continue as guest**. Loop hops clockwise at the edges, outside the account controls. Tapping Loop advances it one corner. Reduced motion pauses automatic hops and makes manual moves instant. Guests can browse and practice games without recording results or rewards. A new Google user chooses a username and a character avatar, then goes through game preferences. Returning users with a finished profile go to Home. Google sign-in is simulated for this prototype. The backend integration will use Supabase OAuth and enforce username uniqueness in Postgres.
