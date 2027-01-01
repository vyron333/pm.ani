# ANI.PM 0.1.5 – UI and responsiveness continuation

## Included
- Keep the AniList catalogue and anime metadata as the primary source.
- Retain AniZip episode metadata with Kitsu as an episode-detail fallback and local caching where available.
- Keep the title-logo feature marked BETA, with transparent artwork enabled by default and a clear text fallback if an image cannot load.
- Keep the featured banner-to-trailer crossfade; improve trailer framing and transition rendering.
- Add Discord branding to Rich Presence settings while keeping page-aware activity for Home, Browse, Latest, Library, and Settings.
- Reduce background work during navigation by only running the animated particle canvas on Home.
- Throttle player-time state updates used by Discord presence to avoid rerendering the full watch page for every player time event.
- Preserve the previous navigation, carousel, skip-filler, AniList/MAL logos, and fallback improvements.

## Verification
- TypeScript check (`tsc --noEmit`) passed in the available environment.
- A Vite production build could not be run in this environment because the provided dependency folder is incomplete and package installation timed out. Run `npm ci` and `npm run build` locally to perform the production build.
