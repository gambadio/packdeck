# Contributing to Packdeck

Thanks for your interest in improving **Packdeck**!

## Development Setup

1. Ensure you have **Node.js `>= 22.22.2`** and **Raycast** installed on macOS.
2. Fork and clone the repository:
   ```bash
   git clone https://github.com/gambadio/packdeck.git
   cd packdeck
   npm install
   ```
3. Launch Raycast development mode:
   ```bash
   npm run dev
   ```

## Project Structure

- `src/*.tsx` — Top-level Raycast command entry points (matching `commands` in `package.json`).
- `src/components/` — Reusable Raycast UI views (`Detail`, `Form`, `List`).
- `src/lib/` — Core services: registry API client, multi-PM adapter, project discovery, semver, storage, notifications, and terminal launcher.
- `src/types/` — Shared TypeScript interfaces.
- `tests/` — Vitest unit tests covering core logic.

## Before Opening a Pull Request

Please make sure all checks pass locally:

```bash
npm test
npm run typecheck
npx eslint src
npx prettier --check "src/**/*.{ts,tsx}"
npm run build
```

Follow [Raycast Extension Guidelines](https://developers.raycast.com/basics/prepare-an-extension-for-store) for action naming (Title Case), keyboard shortcuts, and native component usage.
