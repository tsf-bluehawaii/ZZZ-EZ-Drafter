# ZZZ Drafter

A standalone, peer-to-peer **Zenless Zone Zero Draft Room** built for private community events with room codes, spectator links, and optional team-balance rules.

## Features
- **Room-Code P2P Drafting (WebRTC via PeerJS):** Host creates a room with a 6-character code; friends join as Player 1, Player 2, or Spectator without accounts or logins.
- **16-Phase Draft Sequence (Agents Only):**
  - **Phase 1:** `P1 Ban` → `P2 Ban` → `P1 Pick` → `P2 Pick ×2` → `P1 Pick ×2` → `P2 Pick`
  - **Phase 2 (Swapped Pick Order):** `P1 Ban` → `P2 Ban` → `P2 Pick` → `P1 Pick ×2` → `P2 Pick ×2` → `P1 Pick`
  - **Timers:** `30s` per turn + `180s` (`03:00`) reserve bank per player (toggleable).
  - **Post-Draft Team Setup:** Arrange each player's 6 picked agents into **01 TEAM** and **02 TEAM** (3 slots each) and copy a Discord-ready markdown summary.
- **Optional Team Ruleset ("1 A-Rank or Standard S-Rank per Team"):**
  - Enforces that each player drafts at least 2 qualifying characters (any **A-Rank**, or **Lycaon, Rina, Koleda, Soldier 11, Caesar, Zhu Yuan, Nekomata, Yanagi, Grace**) and places at least 1 in both **01 TEAM** and **02 TEAM**.
- **On-Click Agent & Icon Update Checker:**
  - In `ZZZ-Drafter.exe`, click **Check Icon Updates** in the lobby to check for new agents and download missing icons/portraits directly into local app data without reinstalling.
  - When a Host with updated agents creates a P2P room, connected web/desktop peers automatically receive any new agents!
- **Spectator Links:**
  - Share `?room=CODE&role=spectator` when hosted on the web (or configure a Companion Web App URL in `.exe` Link Settings) so spectators jump straight into the live draft board.
- **Host / Judge Controls:** `Start`, `Pause`, `Continue`, `Undo`, `Swap players`, `Coin Flip`, and `Reset`.

---

## Quick Start

### Option 1: Standalone Windows App (`ZZZ-Drafter.exe`)
1. Double-click **`release/ZZZ-Drafter.exe`** (no Node.js or coding tools required).
2. Host a room and share the 6-character **Room Code** with friends.
3. Because both the `.exe` and the web build use the exact same PeerJS room protocol, `.exe` hosts and browser guests can join the same room code seamlessly.

### Option 2: Web Hosting (`dist/`) & Auto-Deploy via GitHub Pages
This repo includes [deploy.yml](.github/workflows/deploy.yml) for automatic GitHub Pages hosting:
1. Push this project to a GitHub repository on the `main` branch.
2. In your GitHub repo, go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. Every push to `main` (or manual click of **Run workflow**) runs tests, builds `dist/`, and publishes your live web URL (`https://<username>.github.io/<repo>/`).

Friends simply click your URL (including `?room=CODE` or `?room=CODE&role=spectator`) with zero downloads. You can also upload `dist/` manually to Netlify Drop, Cloudflare Pages, or Vercel.

### Option 3: Build `.exe` Yourself
```powershell
npm.cmd test
npm.cmd run dist:exe
```
The portable executable is output to `release/ZZZ-Drafter.exe`.
