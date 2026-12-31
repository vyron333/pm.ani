# Enabling automatic updates from GitHub Releases

ani.pm is built with Tauri 2. Its updater verifies signed update bundles, so a release cannot be installed just because a GitHub tag exists. The updater is **not enabled yet** in this source tree: it needs a signing key, a matching public key in the app configuration, updater plugin dependencies/permissions, and a release workflow that publishes the signed artifacts and `latest.json`.

## 1. Generate the signing key on your Mac

Run this once from the project folder:

```bash
npm run tauri signer generate -- -w ~/.tauri/pm-ani.key
```

Keep `~/.tauri/pm-ani.key` private and backed up somewhere secure. Never commit it, put it in the app, or send it to anyone. If you lose it, existing installations will no longer accept updates signed with a replacement key.

The command prints a public key. The public key is safe to place in `src-tauri/tauri.conf.json`; the private key is not.

## 2. Add GitHub Actions secrets

In the repository's **Settings → Secrets and variables → Actions**, add:

- `TAURI_SIGNING_PRIVATE_KEY`: the contents of `~/.tauri/pm-ani.key`.
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: the password used when generating the key (empty only if you deliberately generated an unencrypted key).

Do not add the private key to source files or normal repository variables.

## 3. Add the updater plugin

Install the Tauri v2 JavaScript packages:

```bash
npm install @tauri-apps/plugin-updater @tauri-apps/plugin-process
```

Add the matching Tauri v2 Rust crates to `src-tauri/Cargo.toml`, initialize `tauri_plugin_updater` and `tauri_plugin_process` in the Tauri builder in `src-tauri/src/lib.rs`, and grant the updater/process permissions in the app capability file. Use the current Tauri v2 updater guide to match the plugin versions and permission identifiers.

## 4. Configure the updater

In `src-tauri/tauri.conf.json`, enable updater artifacts and set the public key printed in step 1. Configure the endpoint to the static JSON asset published with each public GitHub release:

```json
{
  "bundle": {
    "createUpdaterArtifacts": true
  },
  "plugins": {
    "updater": {
      "pubkey": "PASTE_PUBLIC_KEY_HERE",
      "endpoints": [
        "https://github.com/vyron333/pm.ani/releases/latest/download/latest.json"
      ]
    }
  }
}
```

Merge these properties into the existing `bundle` and `plugins` objects; do not replace other configuration.

## 5. Publish signed update assets

Configure a GitHub Actions release workflow to build each supported platform with the two signing secrets available as environment variables. Publish the generated updater bundles and `.sig` signatures, plus a valid `latest.json`, to the GitHub Release. For macOS, the Tauri updater artifact is the `.app.tar.gz` bundle and its matching `.sig` file. The `latest.json` must contain the app version and platform-specific bundle URL and signature. Tauri's official updater action can generate this release metadata.

Bump `version` in `src-tauri/tauri.conf.json` for every release. The updater compares semantic versions; reusing the same version will not deliver an update.

## 6. Add an in-app check

After the plugin is installed and configured, the frontend can call `check()` from `@tauri-apps/plugin-updater`. If an update is returned, show its version and release notes, call `downloadAndInstall()`, then call `relaunch()` from `@tauri-apps/plugin-process`. A manual “Check for updates” action in Settings is a good first step; an automatic check can run on app startup after the release pipeline is tested.

## Official reference

https://v2.tauri.app/plugin/updater/
