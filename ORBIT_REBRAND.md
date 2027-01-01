# ORBIT 0.2.0 rebrand notes

- Replaced the user-facing application name, HTML title, Tauri product name, window title, bundle identifier and app artwork with ORBIT.
- Added original Saturn symbol and ORBIT wordmark as SVG assets, plus raster desktop icon assets.
- Reworked the primary navigation into a fixed vertical desktop rail with Home, Browse, Latest, Upcoming, My List and Settings access.
- Rebuilt Settings navigation and content around Appearance, Playback, Accounts, Data and About.
- Removed the user-facing ANI.PM account connection panel and Discord settings panel; no ORBIT sign-in or profile gate is used.
- Preserved AniList and MyAnimeList OAuth and synchronization actions.
- Preserved catalog, episode, player, local storage, playback progress and Tauri service code.
- Updated the startup experience with ORBIT branding and a short startup sequence.
- ORBIT backup export uses the new app identifier while import remains backward-compatible with existing ANI.PM backups.

## Source inspection

The four supplied HTML reference exports were reviewed. Anime Nexus provided useful discovery/navigation and release organization patterns; the ANI.PM export provided release-heavy home and popular-title structure; Re:ANIME provided a restrained performance-first presentation; the Animetsu export exposed metadata and startup/search concepts but little rendered page markup.

## Verification

A production build was attempted with `npm run build`. Dependency installation could not complete in this environment because the npm registry download stalled, leaving React type packages incomplete. The build therefore could not be verified here. Run `npm ci && npm run build` in an environment with registry access before packaging a release.
