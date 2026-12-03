# Kelan Sahod

**Version 0.1.7**

**Author:** Arianna Maouna Bernardo (ariannamaounab@gmail.com)

*Kelan* = when, *sahod* = salary. A small offline desktop app that counts the days until your next payday, in Taglish.

- **Frontend:** Vite + Vue 3 (`<script setup>`) + TypeScript, plain CSS
- **Desktop shell and logic:** Tauri 2 + Rust (`chrono`, `chrono-tz`, `tauri-plugin-store`)
- **Package manager:** npm
- No server and no login. The app works fully offline. Its only network call is an optional download of the holiday list from GitHub (see below); no user data is ever sent.

## How it is built

```
src/                    Vue UI only (no date math)
  copy.ts               ALL user-facing text lives here, in every language (Tagalog + English)
  types.ts              TypeScript mirror of the Rust response types
  api.ts                invoke() + settings store wrappers
  components/           SetupScreen, HomeScreen, SettingsScreen, Confetti
src-tauri/
  src/payday.rs         Pure payday logic + unit tests (today is a PARAMETER)
  src/holidays.rs       Generated + proclaimed holidays, with the loader for holidays.json
  src/layout.rs         Pure: Compact / Full layout modes and their window sizes
  src/commands.rs       Thin Tauri commands: gets today in Asia/Manila, calls payday.rs
  src/remote.rs         Optional holiday download from GitHub + on-disk cache (the only networking)
  data/holidays.json    Movable / proclaimed-yearly holidays (embedded in the binary)
  capabilities/         Tauri permissions (core + store)
```

The chosen schedule is saved by `tauri-plugin-store` in `settings.json` (in the app's data folder).

## Prerequisites

- **Node.js** 20 or newer, and npm
- **Rust** stable (install with [rustup](https://rustup.rs))
- **Tauri system dependencies** for your OS: <https://v2.tauri.app/start/prerequisites/>
  - **Windows:** Microsoft C++ Build Tools ("Desktop development with C++") and WebView2 (already on Windows 10/11)
  - **macOS:** Xcode Command Line Tools (`xcode-select --install`)
  - **Linux (Debian/Ubuntu):** `sudo apt install libwebkit2gtk-4.1-dev build-essential libssl-dev libxdo-dev librsvg2-dev pkg-config`

## Run

```bash
npm install
npm run tauri dev
```

**"Port 1420 is already in use"?** The dev server needs a fixed port because Tauri reads it from `tauri.conf.json`. Either stop the old dev server (usually a leftover `tauri dev`; close it with Ctrl+C next time), or just run:

```bash
npm run tauri:dev
```

It picks the first free port starting at 1420 and gives the same port to both Vite and Tauri (`scripts/dev.mjs`, nothing in your config files changes). Extra flags are passed on, e.g. `npm run tauri:dev -- --release`. Add `--print` to see which port it would use without starting anything.

## Test a specific date (e.g. payday)

In dev mode you can make the app pretend it is another day, to see the payday screen (0 days left, the confetti burst, the "Today" message) without waiting.

**Easiest way, works in any terminal:**

```bash
npm run tauri:dev -- --date=2026-11-27
```

(The `--` is required: it passes the option on to the script.) Use the **payday date shown on the home screen** (the "Sa Biyernes, Nov 27" line) to land exactly on payday, or the day before it to see "1 day". The terminal prints `Test date: the app will pretend today is ...`, and then `[dev] KELAN_SAHOD_TODAY is set: pretending today is ...` when the app starts. If you don't see that second line, the date did not reach the app. Without `--date` the app uses the real date.

**Alternative: set the environment variable yourself** (the syntax depends on your terminal, so check which one you are in):

```powershell
# Windows PowerShell
$env:KELAN_SAHOD_TODAY = "2026-11-27"; npm run tauri dev
```
```bat
:: Windows CMD (use exactly this; a space before && is fine)
set KELAN_SAHOD_TODAY=2026-11-27 && npm run tauri dev
```
```bash
# macOS / Linux / Git Bash
KELAN_SAHOD_TODAY=2026-11-27 npm run tauri dev
```

A PowerShell command pasted into CMD (or the other way around) fails, and so does `set ...` in Git Bash. In VS Code, check the shell name at the top right of the terminal panel.

**Handy test dates** (use with `npm run tauri:dev -- --date=...`):

| Date | What you should see |
|---|---|
| `2026-12-02` | Christmas theme (snow, red hero, "Maligayang Pasko!") |
| `2027-01-03` | New Year greeting (same look as Christmas) |
| `2027-01-06` / `2027-01-07` | Last day of the Christmas look / default green again |
| `2027-02-05` and `2027-02-06` | Chinese New Year theme (needs the `Chinese New Year` entry for 2027 in `holidays.json`) |
| `2027-02-13` and `2027-02-14` | Valentine's theme |
| `2027-02-08` | No theme (default green) |
| a payday date from the home screen | Payday screen: confetti, no "0", no date subtitle |
| the day before a payday | "1 day" message |

Each theme can be hidden in Settings > Theme. The date must be a real `YYYY-MM-DD`, and none of this works in the installed `.exe`.

- A date that isn't a real `YYYY-MM-DD` date is rejected by `--date` and ignored by the variable (with a message in the terminal).
- It only exists in **debug builds**. It is compiled out of `npm run tauri build`, so an installed app always uses the real date in Asia/Manila.
- A variable you set yourself stays on for the whole terminal session. Clear it with PowerShell `Remove-Item Env:KELAN_SAHOD_TODAY`, CMD `set KELAN_SAHOD_TODAY=`, or open a new terminal. `--date` only affects that one run.

## Build

```bash
npm run tauri build
```

The installer ends up in `src-tauri/target/release/bundle/`. The icon in `src-tauri/icons/` is a placeholder. To make your own, replace `src-tauri/icons/app-icon.png` (square, 1024x1024) and run `npm run tauri icon src-tauri/icons/app-icon.png`. That also generates the `.icns` file needed for macOS bundles.

## Releasing a new version (in-app updates)

### One-time setup: the update signing key

Updates are signed so the app only installs files that really came from you. This is **not** the same as a Windows code-signing certificate.

1. Create the key pair (PowerShell shown; it asks for an optional password):

   ```powershell
   npm run tauri signer generate -- -w "$env:USERPROFILE\.tauri\kelan-sahod.key"
   ```

   On macOS / Linux / Git Bash use `-w ~/.tauri/kelan-sahod.key`. This creates `kelan-sahod.key` (**private**, secret) and `kelan-sahod.key.pub` (**public**).
2. Open `kelan-sahod.key.pub`, copy its whole text, and paste it as the value of `plugins.updater.pubkey` in `src-tauri/tauri.conf.json` (replace `PASTE_YOUR_UPDATER_PUBLIC_KEY_HERE`). It must be the text itself, not a file path.
3. **Back up the private key and its password** somewhere safe (for example a password manager) and never commit it to GitHub. **If you lose it, installed apps can never update again** and users would have to reinstall by hand. Do not change the public key later for the same reason.

### Every release

1. **Bump the version** to the same number in `package.json`, `package-lock.json` (top, and under `packages` > `""`), `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`. The Rust tests fail if `Cargo.toml` and `tauri.conf.json` disagree.
2. **Tell the build where your private key is** (in the same terminal; `.env` files do not work):

   ```powershell
   # Windows PowerShell
   $env:TAURI_SIGNING_PRIVATE_KEY = "$env:USERPROFILE\.tauri\kelan-sahod.key"
   $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = "your password"   # only if you set one
   ```
   ```bat
   :: Windows CMD
   set TAURI_SIGNING_PRIVATE_KEY=%USERPROFILE%\.tauri\kelan-sahod.key
   set TAURI_SIGNING_PRIVATE_KEY_PASSWORD=your password
   ```
   ```bash
   # macOS / Linux / Git Bash
   export TAURI_SIGNING_PRIVATE_KEY="$HOME/.tauri/kelan-sahod.key"
   export TAURI_SIGNING_PRIVATE_KEY_PASSWORD="your password"
   ```
3. **Build:** `npm run tauri build`. Next to the installer it now creates a `.sig` signature file.
4. **Create `latest.json`:** `npm run release:json -- --notes "What's new in this version"`. It reads the version and signature and writes `latest.json` into `src-tauri/target/release/bundle/nsis/`. It refuses to run if the public key is still the placeholder or the build was not signed.
5. **Publish on GitHub:** Releases > Draft a new release, tag `vX.Y.Z` (same number as the version, with a `v`), title and notes (use the template below), then upload **two files**: the installer `Kelan Sahod_X.Y.Z_x64-setup.exe` and `latest.json`. Leave "pre-release" and "draft" off, and publish. Every release must include `latest.json`, because apps read the one from the newest release.
6. **Check it:** on a computer with the previous version, open Settings > Updates > Check for updates, then Install and restart.

The very first version with in-app updates (0.1.5) has to be installed by hand once; after that, updates install from inside the app. Installed 0.1.3 or 0.1.4 apps only know how to open the releases page, so they offer a plain **Download**.

### Release notes template (includes the Windows warning note)

Paste this into the GitHub release description:

```markdown
## What's new
- (your changes here)

## Installing
Windows may show a blue "Windows protected your PC" screen, because Kelan Sahod is a small independent app and its installer is not signed with a paid Microsoft certificate. It is safe to continue:
1. Click **More info**.
2. Click **Run anyway**.

## Pag-install (Tagalog)
Maaaring lumabas ang asul na "Windows protected your PC" kasi maliit at independent na app ang Kelan Sahod at wala itong bayad na Microsoft certificate. Ligtas ituloy:
1. I-click ang **More info**.
2. I-click ang **Run anyway**.

Updating from inside the app (Settings > Updates) does not show this screen again.
```

## For users: installing and the Windows warning

When you run the installer, Windows may show **"Windows protected your PC"** (Microsoft Defender SmartScreen) with "Publisher: Unknown publisher". This happens to any small app whose installer is not signed with a paid certificate; it does not mean something is wrong. To continue, click **More info**, then **Run anyway**. After that, new versions install from inside the app (Settings > Updates, or the banner on the home screen) and the app restarts by itself.

*Para sa users:* kapag nag-install, maaaring lumabas ang **"Windows protected your PC"**. Normal ito sa maliliit na app na walang bayad na certificate. I-click ang **More info**, tapos **Run anyway**. Pagkatapos nito, ang mga susunod na version ay mai-install na mismo sa loob ng app (Settings > Updates).

## Test

```bash
cargo test --manifest-path src-tauri/Cargo.toml   # Rust: payday and holiday logic (fixed dates, no real clock)
npm test                                          # Vitest: copy helper and the release script helpers
npm run typecheck                                 # vue-tsc
```

## Settings

Open **Settings** from the home screen.

- **Layout: Full** (default): a wide landscape window (960 x 640) with two columns: the countdown on the left, and progress, this month's holidays and the hints on the right.
- **Layout: Compact**: a small portrait window (380 x 540) with just the countdown, the payday date, the adjustment note, the message and the progress bar. It can't be dragged wider than 560 px, so it stays compact. Warnings about the holiday list still show.

- **Appearance**: **Follow system** (default), **Light** or **Dark**. Follow system switches live with the Windows light/dark mode; Light and Dark stay fixed. The window title bar matches the choice. Saved as `appearance` in `settings.json`. Colors are CSS variables in `src/style.css` (`[data-mode='dark']`, plus one dark block per seasonal theme); `src/appearance.ts` decides the mode.
- **Startup**: **Launch when my computer starts** adds or removes the Windows startup entry. Started that way, the app opens hidden in the system tray (it is launched with `--minimized`). The checkbox shows the real state of the startup entry.

### System tray

Closing the window (X) only hides it; the app keeps running in the system tray next to the clock. Left-click the tray icon to bring the window back, or right-click for **Open** / **Quit**. **Quit** is the only way to fully close the app. Starting the app a second time (shortcut or startup) brings the running one back instead of opening a second copy. The tray menu follows the chosen language (texts in `src/copy.ts`, sent to Rust with `set_tray_labels`). Code: `src-tauri/src/tray.rs`, `background.rs`.

Testing in dev: turning on **Launch when my computer starts** from `npm run tauri dev` registers the debug exe, so turn it off again after testing.

The choice applies immediately, is saved in `settings.json` with your schedule, and is restored on the next launch (the window is sized before it is shown, so it never flashes at the wrong size). Window sizes live in `src-tauri/src/layout.rs`.

**Language: Tagalog or English.** Tagalog (default) is Filipino with a conyo / Taglish tone; English is plain and friendly. The whole app switches immediately, including the countdown messages, the "naka-advance" note, weekday names and the screen reader text. The choice is saved with your other settings. Month names are written the same way in both languages ("Dec 14"), and holiday names are shown as listed in the data.

**Seasonal themes.** On special dates the app changes its colors, shows a greeting, drops a few falling decorations, and uses festive countdown messages on payday and when 2 or more days are left (the 1-day message stays normal). Everywhere else it keeps the default green look. Rust decides the theme from today's date (`src-tauri/src/season.rs`, pure and tested) and sends it as `info.season`; the frontend never does date math. Only ONE theme applies per day, in this priority order:

| Theme | When | Look |
|---|---|---|
| Valentine's | Feb 13 to 14 | pink and rose, falling hearts, "Happy Hearts Day!" |
| Chinese New Year | the eve and the day, read from the `Chinese New Year` entry in `holidays.json` (the date moves every year) | red and gold, falling sparkles, "Gong Xi Fa Cai!" |
| Christmas | Dec 1 to 31 | red and green, snow, "Maligayang Pasko!" / "Merry Christmas!" |
| New Year | Jan 1 to 6 (until Three Kings) | same look as Christmas, "Manigong Bagong Taon!" / "Happy New Year!" |

If Chinese New Year and Valentine's fall on the same day (for example 2029), Valentine's wins. If `holidays.json` has no `Chinese New Year` entry for a year, that year simply has no Chinese New Year theme, so keep that entry up to date (the name must match exactly, ignoring capital letters). Settings > Theme has one show/hide option for whatever theme is active (saved on this computer), so it keeps working when more themes are added. Decorations are hidden for people who prefer reduced motion. To preview a theme any time: `npm run tauri:dev -- --date=2027-02-06` (Chinese New Year, if listed), `--date=2027-02-14` (Valentine's), `--date=2026-12-24` (Christmas) or `--date=2027-01-03` (New Year). To change the last Christmas-theme day in January, edit `LAST_JANUARY_DAY` in `season.rs`.

**In-app updates.** At launch, then at most once a day, the app asks GitHub whether a newer **signed** version exists (it reads `latest.json` from your latest release). If there is one, a banner appears on the home screen with **Install and restart**: the app downloads the installer, verifies its signature against the public key built into the app, installs it, and restarts. Settings > Updates has a **Check for updates** button that shows checking, up to date, new version, downloading (with a percentage), or couldn't check. If an install fails, the banner offers **Download manually** (opens the GitHub releases page). Offline or failing checks are silent at launch. Nothing about you is sent. This is the official Tauri updater plugin; the setup and release steps are in "Releasing a new version" below.

**Feedback.** The **Send feedback** button in Settings opens the feedback form (a Google Form) in your default browser. The app itself sends nothing: the form is an ordinary web page, and it asks for no sign-in or email. The address is a single constant, `FEEDBACK_URL` in `src-tauri/src/commands.rs`; it is fixed in Rust so the app can only ever open that one link. If the browser can't be opened, a short message appears under the button.

**About** (in Settings) shows the version and the author. To change the author name: `src/copy.ts` (shown in the app), `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json` (publisher and copyright).

## Change the copy

Everything the user reads is in `src/copy.ts`, in two blocks: `tl` (Tagalog) and `en` (English). Both have the same shape: the English block is typed against the Tagalog one, so a missing translation is a type error, and a test checks that no string is empty.

- **Countdown messages:** 2-3 variants per bucket (0, 1, 2-3, 4-7, 8-15, 16+ days), picked at random. `{n}` is replaced with the days left.
- **Adjustment note, weekday names, preset hints, screen text:** all in the same blocks.
- **Add a language:** add its code to `Language` in `src/types.ts`, write a full block like `tl` in `copy.ts`, add it to `copies`, and add a choice for it in `src/components/SettingsScreen.vue`.

## Holidays: how the list stays current

Holidays come from two places:

1. **Generated holidays: automatic, no proclamation needed.** Created in Rust for any year (`holidays.rs`):
   - Fixed dates: Jan 1, Apr 9, May 1, Jun 12, Aug 21, Nov 1, Nov 2, Nov 30, Dec 8, Dec 24, Dec 25, Dec 30, Dec 31.
   - Rule-based: **National Heroes Day** (the *last Monday* of August, so it is not a fixed date: Aug 31 in 2026, Aug 30 in 2027), and **Maundy Thursday, Good Friday and Black Saturday** (counted back from Easter Sunday).
2. **Movable / proclaimed holidays** live in `src-tauri/data/holidays.json`: **Eid'l Fitr, Eid'l Adha, Chinese New Year, Maundy Thursday, Good Friday**, and any special non-working day declared for the year.
   - **A JSON entry replaces the generated holiday with the same name in the same year** (names compared ignoring case). If a proclamation ever moves Good Friday, the JSON date wins and the computed one disappears for that year only.
   - The generated Holy Week dates are the fallback for years the JSON doesn't list yet.

> **Update `holidays.json` every year based on the official Presidential Proclamations.** Don't list fixed-date holidays or National Heroes Day there; the app generates them.

Count **regular holidays** and **special non-working days** (banks are closed on both). Do **not** add **special working days**. If you are not sure about a date, do **not** guess: put it in `todoVerify` (never used in calculations).

### Proclaimed late? The app syncs the list from GitHub

Some holidays are proclaimed only a week or so ahead, which is faster than any app release. So the app downloads the same `holidays.json` from GitHub:

- It checks at launch and then at most every 6 hours while open. The download happens in Rust (never in the webview), has an 8-second timeout and a 256 KB cap, and must be `https`.
- A downloaded file is used only if it passes strict validation and its `"updated"` date is the same or newer than the built-in list. A stale mirror can never overwrite a newer list, and a newer app release is never beaten by an old cache.
- Order of use: valid cached download, then the list built into the app. Offline, broken JSON, or a 404 simply means the app keeps using what it has, silently.
- The home screen shows "Holiday list as of {date}".

**One-time setup:** push this project to GitHub, then check `HOLIDAYS_URL` in `src-tauri/src/remote.rs` (set to `arabernardo/kelan-sahod` on branch `main`; change `main` if your default branch differs). If the URL still contains `OWNER/REPO`, sync is skipped and the app is fully offline.

**When a holiday is proclaimed:**

1. Edit `src-tauri/data/holidays.json` on GitHub: add `{ "date": "YYYY-MM-DD", "name": "..." }` to `holidays`.
2. Set `"updated"` to today's date. **This step is required**: files without a newer-or-equal `updated` date are ignored.
3. Commit. Installed apps pick it up on their next sync (GitHub's raw URLs cache for a few minutes).
4. Before releasing a new app version, run `cargo test` (it checks the file parses and passes the same validation the app applies to downloads).

### The "baka may bagong holiday" hint

- If the current year has no entries at all in the proclaimed list (`holidays.json`), the home screen shows "Baka kulang pa ang holiday list para sa taon na 'to."
- If the next payday is 10 days away or closer, it shows "Baka may bagong holiday na hindi pa nakalista." unless the list was confirmed against GitHub within the last 24 hours. Offline users see it; synced users don't.

## Payday rule

The nominal payday is the date from the schedule (a day of 29-31 means the last day of a shorter month). If it falls on a **Saturday, Sunday or holiday**, the actual payday is the **nearest previous working day** (Mon-Fri and not a holiday). Paydays only ever move earlier, even into the previous month or year.

The next payday is found by adjusting every candidate first (previous month, this month, next two months) and picking the earliest **actual** date that is today or later.

## Web version (GitHub Pages)

The same app also runs in a browser. The date and payday logic is the same Rust code, compiled to WebAssembly by the `web-wasm/` crate (it includes `holidays.rs`, `payday.rs` and `season.rs` straight from `src-tauri/src`, so there is one copy of the rules). `src/api.web.ts` replaces `src/api.ts` in the web build (`vite build --mode web`).

What is different on the web:
- Settings are saved in the browser (`localStorage`), so each browser/device has its own.
- The holiday list is downloaded from GitHub with `fetch` (the last good copy is kept in the browser; the built-in list is the fallback).
- No Layout, Startup or Updates settings (no window, tray or installer). Every deploy updates the page.
- Test other dates with `?today=2026-12-15` at the end of the address.

Set up once (GitHub): repo Settings > Pages > Source = **GitHub Actions**. After that every push to `main` that touches the app, the Rust code or `holidays.json` deploys automatically (`.github/workflows/pages.yml`). Pages is free for public repos. The site address is `https://arabernardo.github.io/kelan-sahod/`.

Build or try it on your computer (once: `rustup target add wasm32-unknown-unknown` and `cargo install wasm-pack`):

```
npm run dev:web      # builds the WebAssembly, then starts the dev server
npm run build:web    # production build into dist-web
npm run preview:web  # serve dist-web
cargo test --manifest-path web-wasm/Cargo.toml
```

`src/wasm/` is generated by `npm run wasm` and is not committed. If you add a feature to `api.ts`, add the same name to `api.web.ts` (a test fails when they differ).

## Changelog

### Unreleased
- **Web version.** The app now also builds for the browser and deploys to GitHub Pages (see above). The desktop app is unchanged; `api.ts` now shares its settings validators with the web build (`src/validate.ts`) and Settings hides Layout, Startup and Updates when a build does not support them.

### 0.1.7
- **Light / dark mode.** New Settings > Appearance: Follow system (default), Light or Dark. Dark mode already followed the system before; now you can force either one, and the window title bar follows too. All seasonal themes have light and dark looks. New permission: `core:window:allow-set-theme`.

### 0.1.6
- **System tray.** Closing the window now hides it to the tray instead of quitting; tray menu with Open / Quit, left-click to reopen. A single-instance guard brings the running app back instead of opening a second one. The countdown refreshes when the window comes back.
- **Launch on startup.** New Settings > Startup checkbox; starts hidden in the tray. New dependencies: `tauri-plugin-autostart`, `tauri-plugin-single-instance`, tauri `tray-icon` feature (Rust) and `@tauri-apps/plugin-autostart` (npm). New permissions: `autostart:allow-enable`, `autostart:allow-disable`, `autostart:allow-is-enabled`.

### 0.1.5
- **In-app updates (Tauri updater).** The banner and the Settings button now say **Install and restart**: the app downloads the signed update from your GitHub release, verifies it, installs it and restarts, with a progress percentage and a **Download manually** fallback if something fails. This replaces the earlier "open the download page" check (the pure `update.rs` module is gone). New: `scripts/make-latest-json.mjs` (`npm run release:json`) to create `latest.json`, plus tests for it. Config guards in the Rust tests (same version in `Cargo.toml` and `tauri.conf.json`, updater endpoint, permissions). New dependencies: `tauri-plugin-updater`, `tauri-plugin-process` (Rust) and `@tauri-apps/plugin-updater`, `@tauri-apps/plugin-process` (npm). Needs the one-time signing key setup; see "Releasing a new version".
- README: how to release, a release-notes template, and a note for users about the Windows "protected your PC" screen.

### 0.1.4
- **Seasonal themes**: Christmas (Dec 1 to 31), New Year (Jan 1 to 6), Chinese New Year (eve and day, from `holidays.json`) and Valentine's (Feb 13 to 14), each with its own colors, greeting, falling decorations and messages, plus a Settings show/hide option. New pure module `season.rs` with tests; `Holidays::is_named` added.

### 0.1.3
- **Update check.** A "New version available" banner on the home screen and a **Check for updates** button in Settings (both languages), based on GitHub's latest release. New pure module `update.rs` with tests. `HOLIDAYS_URL` now points at `arabernardo/kelan-sahod`.
- **Feedback button** in Settings (both languages). It opens the feedback Google Form in the default browser. New dependency: `tauri-plugin-opener` (Rust; no new npm packages and no new capability permissions).
- **Payday screen:** on payday the home screen no longer shows the number 0; it shows "Sahod na!" / "Payday!" instead (confetti and the message stay), and the date line under it is hidden.
- **Test date for development:** `npm run tauri:dev -- --date=YYYY-MM-DD` (or the `KELAN_SAHOD_TODAY` variable) makes the dev app pretend it is that day, for example to see the payday screen. Debug builds only; see "Test a specific date".
- **Language switch: Tagalog / English** in Settings. All strings live in `src/copy.ts` in both languages; the choice applies immediately and is remembered.
- **`npm run tauri:dev`** finds a free port automatically when 1420 is busy (`scripts/dev.mjs`).
- **Landscape window.** The default window is now 960 x 640 with a two-column home screen and a two-column setup screen. Narrow windows fall back to a single column.
- **Settings screen** with a **Compact** and a **Full** layout mode. Compact is a small countdown-only window; Full is the landscape layout. The window resizes and the choice is remembered.
- **Author** added to the app (Settings > About), `package.json`, `Cargo.toml` and the bundle metadata (publisher, copyright).
- The main window now starts hidden and is shown once it has the right size.

### 0.1.2
- **Holidays this month.** The home screen lists every holiday in the current month. Finished holidays are italic and greyed out, upcoming ones get an "Upcoming" tag, and today's gets "Today". The status comes from Rust (`monthHolidays`), so the UI does no date math.
- **More holidays are automatic.** Holy Week (Maundy Thursday, Good Friday, Black Saturday) is computed from Easter, and National Heroes Day is the last Monday of August. They work for any year with no proclamation and no JSON entry.
- **JSON overrides generated holidays.** A `holidays.json` entry replaces the generated holiday with the same name in the same year. Maundy Thursday and Good Friday are now listed in the JSON (the computed dates remain as fallback).
- Fixed holiday changes: Dec 31 is now named "New Year's Eve".
- **All Souls' Day (Nov 2) and Christmas Eve (Dec 24) are now fixed-date defaults** every year.
- `holidays.json` is for movable / proclaimed holidays only: Eid'l Fitr, Eid'l Adha, Chinese New Year, Maundy Thursday, Good Friday and special days.
- Compatibility: apps older than 0.1.2 do not compute Black Saturday or National Heroes Day, so they only know them if the JSON lists them. If 0.1.1 installs are still in use, add those entries to `holidays.json` until they upgrade (duplicates are harmless).

### 0.1.1
- **Holiday sync from GitHub.** The app downloads the latest `holidays.json` in the background (at launch, then at most every 6 hours), validates it, and caches it on disk. Offline, the cached or built-in list is used. Setup: set `HOLIDAYS_URL` in `src-tauri/src/remote.rs`.
- **`updated` date in `holidays.json`.** Required. A downloaded list is only accepted if its `updated` date is the same or newer than the built-in one. Bump it on every edit.
- **Widened hint.** "Baka may bagong holiday na hindi pa nakalista." shows when payday is 10 days away or closer, unless the list was confirmed against GitHub in the last 24 hours.
- **"Holiday list as of {date}"** line on the home screen.
- New dependency: `ureq` (Rust). No new npm packages.
- Dev tooling (since 0.1.0): `vitest` ^3 and `@types/node` ^22.
- Note: this version adds the app's only network call, an optional download of the holiday file. No user data is sent.

### 0.1.0
- First version: setup screen, countdown, payday adjustment (previous working day), holiday handling, Taglish copy, light/dark mode.
