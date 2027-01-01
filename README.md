# ani.pm

An unofficial, local-first desktop anime catalogue and player built with Tauri 2, React, TypeScript, and Vite. Anime playback and episode data are provided by ANI.PM; catalogue metadata and personal lists can be synchronized from AniList and MyAnimeList.

## Requirements

- Node.js 20.19+ or 22.12+
- Rust stable toolchain (for the Tauri desktop app)
- macOS, Windows, or Linux with the platform's Tauri prerequisites

## Run locally

```bash
npm install
npm run tauri dev
```

## Discord Rich Presence

Discord Rich Presence uses the application ID built into ani.pm. It connects to Discord Desktop only when Discord is already running; ani.pm does not launch Discord.

## AniList sync

1. In AniList Developer settings, set the application's **Redirect URL** to `https://anilist.co/api/v2/oauth/pin`.
2. In ani.pm, open **Settings → Accounts → Authorize on AniList** and approve access in the browser.
3. AniList's Auth Pin page displays an access token. Paste that token (or the full redirected URL) into ani.pm's single AniList field and choose **Connect & import**.
4. ani.pm validates the token by requesting the signed-in profile and imports the anime list. No client secret or password is stored in the app.

AniList documents the Auth Pin redirect for applications that need a manual copy-and-paste token flow. The access token is not an authorization code; ani.pm uses the implicit-token flow and does not make a token-exchange request.

## MyAnimeList sync

1. Choose **Settings → Accounts → Authorize MyAnimeList** and approve access in the browser.
2. ani.pm uses its built-in public Client ID and fixed callback URL, so the app does not show Client ID or Redirect URI fields.
3. The app receives the OAuth callback, verifies state, exchanges the authorization code with PKCE, and imports the library.

MAL uses the `plain` PKCE code challenge method. The authorization code and verifier are used only for the token exchange. MAL does not allow browser-origin CORS requests, so ani.pm uses Tauri's Rust-backed HTTP plugin for MAL's OAuth and list endpoints.

## Local data and privacy

Library entries, settings, and OAuth tokens are currently stored in the local app webview storage on this device. OAuth callbacks are received by a loopback-only HTTP listener on 127.0.0.1:1421. Disconnecting an account removes its saved token but leaves imported titles in the local Library. Encrypted OS keychain storage is recommended before a wider public release.

## Build

```bash
npm run build
npm run tauri build
```

## Notes

- ani.pm is an unofficial third-party client and is not affiliated with ANI.PM, AniList, MyAnimeList, or Discord.
- Respect the API terms and player embedding rules of each service.
- Do not commit `.env.local`, OAuth tokens, or other personal credentials.

## Publish your own fork on GitHub

1. Create a new empty repository on GitHub (do not add a README if you already have this project locally).
2. In Terminal, open this project folder and run:

```bash
git init
git add .
git status
# Confirm .env.local and any token files are NOT listed
git commit -m "Initial ani.pm source release"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
git push -u origin main
```

Replace the repository URL with the one GitHub shows you. Keep `.env.local` private; `.gitignore` excludes it.

## OAuth configuration

ani.pm ships with public developer Client IDs in `src/config.ts`. These IDs are public identifiers, not secrets. AniList uses the Auth Pin redirect `https://anilist.co/api/v2/oauth/pin` for manual token entry. MyAnimeList uses the built-in callback `http://localhost:1421/callback`; the app does not expose its Client ID or callback fields in Settings.

Do not add AniList or MAL client secrets, account passwords, or user access tokens to source control. AniList uses the implicit grant for this desktop client. MAL uses OAuth 2.0 with PKCE. If MAL requires a confidential-client secret for an application registered as a web app, use a separate secure backend rather than embedding the secret in this desktop app.

The detail page includes a local watch-status selector (Watching, Completed, On Hold, Dropped, Plan to Watch) and a personal 1–10 score. Changes are saved in the local Library and are sent to connected AniList and MAL accounts when supported by the title's linked IDs.

The Discord Rich Presence Application ID is built into ani.pm. Rich Presence connects to an already-running Discord Desktop client and does not launch it.

Playback progress write-back is enabled by default under Settings → Sync playback progress. The documented ani.pm player `timeupdate` event marks an episode complete at 75% watched; `ended`/`complete` also marks it complete. Any forward episode jump marks all episodes passed over as complete, so skipping an outro and pressing Next still updates AniList and MAL. Progress writes preserve an existing On Hold, Dropped, or Plan to Watch status unless the series is fully completed.


## Build a desktop app

Install Node.js 22.12+ and the Rust stable toolchain first. On macOS, install Xcode Command Line Tools. Then run:

```bash
npm ci
npm run tauri build
```

The desktop bundle is written under `src-tauri/target/release/bundle/`. This project archive includes the Tauri configuration, Rust sources, Cargo manifest, and Cargo lockfile. A build must be run on the target operating system (for example, build the macOS app on a Mac).

## Current integration notes

- AniList uses its documented Auth Pin copy-and-paste token flow; MyAnimeList uses an automatic loopback OAuth callback.
- Library entries, list statuses, and scores are stored locally; connected account updates are attempted by the frontend.
- Never commit `.env.local`, OAuth access tokens, refresh tokens, or client secrets.

## Library filters and account disconnect

The Library page includes status tabs for All, Watching, Completed, On Hold, Dropped, Plan to Watch, and Unassigned. It also supports filtering by genre, year, season, and format, searching titles, and sorting by recently updated, title, score, or year. Use Reset filters to clear the selected filters.

AniList and MyAnimeList can be disconnected separately in Settings → Account Sync. Disconnect clears the saved local OAuth credentials and profile/session state while keeping imported titles in the local library.

## Home featured carousel

The Home screen now features the leading four weekly trending titles with AniList banner artwork, title, score, year, format, episode count, synopsis, and a one-click details/library action. Use the arrow controls or the four title selectors to switch featured titles. Genre percentages are calculated as the share of the four featured titles that list each genre in AniList; they describe the featured set, not an individual anime's AniList score.


## Updated account connection setup

- **AniList:** Set the AniList Developer application's Redirect URL to `https://anilist.co/api/v2/oauth/pin`. In ani.pm, choose Settings → Accounts → Authorize on AniList, approve access, then paste the access token shown by AniList (or the full redirected URL) into the single token field and choose Connect & import. This uses AniList's documented Auth Pin / implicit-token flow and does not require a client secret in the desktop app.
- **MyAnimeList:** Choose Settings → Accounts → Authorize MyAnimeList. ani.pm uses the built-in public Client ID and callback configuration; no Client ID or Redirect URI fields are shown in the UI.
- **Themes:** Settings → Appearance offers Graphite, Light, Midnight, OLED black, and a custom accent color.
- **Release tracker:** Settings are separate from the Latest Episodes and Upcoming Schedule views. Select a day to filter upcoming broadcasts. Latest episode artwork and summaries are enriched from ANI.PM series episode metadata when available; otherwise the UI shows the episode number.

## Automatic updates

See [docs/AUTO_UPDATES.md](docs/AUTO_UPDATES.md) for the signing-key, GitHub Actions, release metadata, and in-app updater setup. Automatic installation is not enabled until those signing and release-pipeline steps are completed.
