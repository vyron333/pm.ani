# pm.ani

**A modern anime desktop experience.**

pm.ani is a desktop application designed to bring anime discovery, streaming, and personal tracking together in one place. Built with a focus on a clean interface, a comfortable viewing experience, and integrations with the anime services you already use.

\<p align="center">   \<img src="docs/assets/banner.png" alt="pm.ani banner" width="850"> \</p>

\<p align="center">   \<b>Anime discovery · Episode tracking · Discord Rich Presence\</b> \</p>

> **Status:** Active development. Features and functionality are subject to change.

---

## Features

- **Anime discovery** — Browse anime using AniList catalogue data.
- **Anime library** — Keep your anime organized in one place.
- **Episode tracking** — Track your current episode and viewing progress.
- **Latest episodes** — Find recently released episodes.
- **Upcoming anime** — Keep track of upcoming releases.
- **Discord Rich Presence** — Show what you're watching on your Discord profile.
- **Dark interface** — A minimal, dark-themed desktop experience.
- **AniList integration** — Account connection and library synchronization are under development.
- **MyAnimeList integration** — Account connection and synchronization are under development.

## Discord Rich Presence

pm.ani supports Discord Rich Presence, allowing your Discord profile to display your current anime and episode while watching.

**Requirements:**

- Discord desktop application installed and running.
- Discord Rich Presence enabled in Discord's activity privacy settings.
- pm.ani running with Discord integration enabled.

[Open Discord](https://discord.com/app)

### Optional Discord bot installation

If you want to install the pm.ani Discord application/bot into a Discord server, use the following link:

[**Add the pm.ani Discord application**](https://discord.com/oauth2/authorize?client_id=1588090605966458934)

**Note:** Installing the bot is separate from local Rich Presence. You do not need to add a bot to a server just to display your watching activity.

## Tech Stack

- React
- TypeScript
- Vite
- Tauri 2
- AniList GraphQL API
- MyAnimeList API
- Discord Rich Presence

## Getting Started

### Requirements

- macOS
- Node.js and npm
- Rust toolchain
- Xcode Command Line Tools

### Development

Clone the repository:

```bash
git clone https://github.com/YOUR_USERNAME/pm-ani.git
cd pm-ani
```

Install dependencies:

```bash
npm install
```

Start the development application:

```bash
npm run tauri dev
```

### Building

Build the desktop application:

```bash
npm run tauri build
```

Build artifacts are generated inside:

```text
src-tauri/target/release/bundle/
```

## Integrations

### AniList

Connect your AniList account to bring your anime library into pm.ani.

[Visit AniList](https://anilist.co/)

### MyAnimeList

MyAnimeList integration is intended to allow users to synchronize their anime progress with pm.ani.

[Visit MyAnimeList](https://myanimelist.net/)

### Discord

Display your current watching activity through Discord Rich Presence.

[Discord Developer Portal](https://discord.com/developers/applications)

## Roadmap

- [x] Anime browsing
- [x] Anime discovery
- [x] Desktop application foundation
- [x] Discord Rich Presence foundation
- [ ] Reliable automatic episode detection
- [ ] AniList two-way synchronization
- [ ] MyAnimeList two-way synchronization
- [ ] Improved playback tracking
- [ ] Stable public macOS releases
- [ ] Automatic application updates

## Contributing

Contributions, bug reports, and suggestions are welcome.

If you find a bug or have an idea for a feature, open an issue in the repository.

Please avoid submitting API secrets, access tokens, refresh tokens, or other private credentials.

## Privacy & Security

pm.ani integrates with third-party services. Authentication credentials should be handled securely and never committed to the public repository.

Never publish:

- OAuth client secrets
- User access or refresh tokens
- Private API credentials
- Personal account information

## License

This project is distributed under the license included in this repository. If no license has been added yet, its reuse and redistribution terms have not been formally specified.
