# macOS Setup

## 1. Prerequisites

You need Node.js ≥ 18.11 (for the built-in argument parser). Check:

```bash
node --version
```

If missing or old:

```bash
# with Homebrew (https://brew.sh)
brew install node

# or with nvm if you prefer version pinning
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
nvm install --lts
```

## 2. Install

```bash
git clone https://github.com/penajumpai-coder/fable-opus-10-80-10-orchestrator.git
cd fable-opus-10-80-10-orchestrator
npm install
npm run build
npm run demo        # sanity check — should list demo-taskboard-api
```

Optional, to get a global `orchestrator` command:

```bash
npm link
orchestrator help
```

(`npm unlink -g fable-opus-10-80-10-orchestrator` removes it later.)

## 3. macOS folder permissions

macOS gates access to `~/Documents`, `~/Desktop`, and `~/Downloads` per app.
The first time you scan those, Terminal (or iTerm) will pop a permission
dialog — click **OK**. If you denied it once and scans of those folders come
back empty or error:

**System Settings → Privacy & Security → Files and Folders → Terminal** —
enable Documents/Desktop. (Or grant Full Disk Access to Terminal if you scan
widely.)

Folders like `~/Projects` and `~/Developer` are not gated.

## 4. First real run

```bash
# create a config so you don't retype roots
orchestrator init
# edit orchestrator.config.json — set your actual roots, e.g.:
#   "roots": ["~/Projects", "~/Developer", "~/Documents/code", "~/Desktop"]

orchestrator workspace
open audits/_workspace/PRIORITIZED_PROJECT_ROADMAP.md
```

Notes for typical Macs:

- Scanning `~/Documents` or `~/Desktop` wholesale can surface a lot of noise
  (any folder with an `index.html` counts as a project). Prefer specific
  subfolders like `~/Documents/code` if you have them.
- iCloud Drive placeholder files ("Optimize Mac Storage") stat as 0 bytes;
  sizes for cloud-offloaded projects will read low. Detection still works.
- The scan is read-only and local. It's safe to point at anything, worst
  case is a noisy report.

## 5. Keeping audits out of git

The repo's `.gitignore` already excludes `audits/*`. Your audit packets
describe your private projects — if you fork this repo publicly, keep it
that way.
