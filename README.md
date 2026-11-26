<p align="center">
  <img src="assets/extension-icon.png" width="128" height="128" alt="Packdeck icon" />
</p>

<h1 align="center">Packdeck</h1>

<p align="center">
  <strong>Keyboard-first npm, Yarn, pnpm, and Bun package manager for Raycast.</strong><br />
  Discover, install, update, audit, and run scripts across all your local and global JavaScript/TypeScript projects — without leaving Raycast.
</p>

<p align="center">
  <a href="https://github.com/gambadio/packdeck/actions/workflows/ci.yml">
    <img src="https://github.com/gambadio/packdeck/actions/workflows/ci.yml/badge.svg" alt="CI" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" />
  </a>
  <a href="https://developers.raycast.com/">
    <img src="https://img.shields.io/badge/Raycast-Extension-FF6363.svg" alt="Raycast Extension" />
  </a>
</p>

---

## Why Packdeck?

JavaScript and TypeScript developers bounce between terminal tabs, npmjs.com, GitHub releases, and project folders dozens of times a day. **Packdeck** turns Raycast into a unified, keyboard-first command deck for the entire npm ecosystem:

- **Search & Discover** — Instant search across the npm registry with weekly download counts, popularity/quality/maintenance scores, README previews, version history, and changelog links.
- **Install Packages Anywhere** — Install globally or into any local project with support for `dependencies`, `devDependencies`, `optionalDependencies`, `peerDependencies`, specific versions/dist-tags, and exact version pinning.
- **Multi-Package-Manager Native** — First-class support for **npm**, **pnpm**, **Yarn**, and **Bun** with automatic lockfile (`bun.lock`, `pnpm-lock.yaml`, `yarn.lock`, `package-lock.json`) and Corepack `packageManager` detection.
- **Project Discovery & Switching** — Automatically discovers local `package.json` projects across your workspace folders, tracks your active & pinned projects, and resolves actual installed versions from `node_modules`.
- **Outdated Detection & Bulk Updates** — Compares installed, wanted, and latest versions with Major/Minor/Patch badges and one-key individual or bulk updates.
- **Security Audits & Remediation** — Scans projects via native CLI audits and the npm bulk advisory API (so even Bun or lockfile-less projects are covered), showing severity breakdowns, CVEs, advisories, and one-click `audit fix`.
- **Keyboard-First Script Runner** — Discovers `package.json` scripts, categorises them (`dev`, `build`, `test`, `lint`, `typecheck`, etc.), executes short scripts inline with formatted output, or launches interactive/watch scripts in Terminal, iTerm, Warp, Ghostty, Alacritty, or Kitty.
- **Global Package Management** — List, inspect, update, reinstall, install, and uninstall globally installed CLIs across npm, pnpm, Yarn, and Bun.
- **Favourites & Command History** — Bookmark frequently used packages and replay or copy past package operations.
- **Smart Notifications & Menu Bar** — Lightweight macOS menu bar monitor that checks watched projects in the background and alerts you when new vulnerabilities or outdated dependencies appear.

---

## Commands

| Command | Mode | Description |
| --- | --- | --- |
| **Search npm Packages** | View | Instant registry search, download stats, README & changelog inspection, quick install, and favourites |
| **Manage Projects** | View | Auto-discover local `package.json` projects, switch active workspace, and open the Project Hub |
| **Check Outdated Packages** | View | Inspect Major/Minor/Patch updates per project and run individual or bulk upgrades |
| **Run Security Audit** | View | Detect known vulnerabilities by severity, inspect advisories, and run `audit fix` |
| **Run Project Scripts** | View | Discover and execute `package.json` scripts inline, with custom arguments, or in your terminal |
| **Manage Global Packages** | View | View, update, reinstall, install, and uninstall global packages across npm, pnpm, Yarn, and Bun |
| **Favourites & History** | View | Manage bookmarked packages and replay previous CLI commands |
| **Package Status Menu Bar** | Menu Bar | Background health checks (`30m` interval) with outdated/vulnerability badges and smart notifications |

---

## Key Shortcuts

| Action | Shortcut |
| --- | --- |
| Install Package (Options Form) | `⌘ ↩` |
| Quick Install to Active Project | `⌘ I` |
| Quick Install as Dev Dependency | `⌘ ⇧ I` |
| Quick Install Globally | `⌘ ⌥ I` |
| Toggle Favourite | `⌘ F` |
| Toggle Detail Pane / README ↔ Versions | `⌘ T` |
| Update Selected Package | `⌘ U` |
| Bulk Update All Packages | `⌘ ⇧ U` |
| Run Script in Preferred Terminal | `⌘ T` |
| Run Script with Extra Arguments | `⌘ ⇧ R` |
| Uninstall / Remove Item | `⌃ X` |

---

## Getting Started

### Prerequisites

- macOS with [Raycast](https://www.raycast.com/) installed
- Node.js `>= 22.22.2`
- At least one JavaScript package manager (`npm`, `pnpm`, `yarn`, or `bun`)

### Local Development

```bash
git clone https://github.com/gambadio/packdeck.git
cd packdeck
npm install
npm run dev
```

Raycast will automatically import **Packdeck** in development mode with live hot-reloading.

### Build, Lint & Test

```bash
npm test            # Run Vitest unit tests
npm run typecheck   # Strict TypeScript validation
npm run lint        # Raycast manifest, icon, ESLint & Prettier checks
npm run build       # Production Raycast bundle
```

---

## Preferences

All preferences have sensible defaults so Packdeck works immediately out of the box:

- **Project Directories** — Comma-separated workspace paths scanned for `package.json` (defaults to `~/Projects, ~/Developer, ~/Code, ~/Workspace, ~/Sites`).
- **Project Scan Depth** — Maximum folder nesting depth (`2`–`5`, default `3`).
- **Default Package Manager** — Fallback when no lockfile or `packageManager` field is present (`auto`, `npm`, `pnpm`, `yarn`, `bun`).
- **npm Registry URL** — Supports custom or private npm registries (defaults to `https://registry.npmjs.org`).
- **Preferred Terminal** — Terminal app for interactive/watch scripts (`Terminal`, `iTerm`, `Warp`, `Ghostty`, `Alacritty`, `Kitty`).
- **Preferred Code Editor** — App used by the **Open in Editor** action.
- **Smart Notifications** — Toggle system notifications for background security/outdated findings and long-running operations.
- **Additional PATH Entries** — Extra colon-separated binary paths if your Node or package manager shims live in a non-standard directory. (Homebrew, NVM, Volta, fnm, mise, asdf, nodenv, Bun, pnpm, and Yarn paths are auto-detected.)

---

## Publishing to the Raycast Store

Before submitting Packdeck to the [Raycast Store](https://developers.raycast.com/basics/publish-an-extension):

1. Update `"author"` in `package.json` to your registered Raycast Store username.
2. Run `npm run lint` and `npm run build` to verify full manifest and store compliance.
3. Run `npm run publish` to open a PR against `raycast/extensions`.

---

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## License

MIT © [Ricardo Kupper](LICENSE)
