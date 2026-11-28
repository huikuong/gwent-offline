# GWENT Offline

English · [简体中文](README.md)

A fan-made, local single-player GWENT game for Windows, with AI opponents, a card catalogue, a deck editor and local saves. It implements the modern GWENT card pool and rules. The Witcher 3 is not required, and the game runs offline after download.

Version: **4.0.0-beta.1**. Card-data snapshot: **2026-11-14**. This is an unofficial implementation, not a live mirror of official balance updates. Complex card interactions may still differ from the official client.

## Download and play

1. Select **Code → Download ZIP** on this repository and extract the entire archive into a writable folder, such as `D:\Games\gwent-offline`. Alternatively, run `git clone https://github.com/huikuong/gwent-offline.git`.
2. Double-click **Gwent.exe**. The launcher uses Microsoft Edge, falling back to Google Chrome.
3. Choose **开始对战** (Play), **卡片图鉴** (Card catalogue) or **编辑卡组** (Deck editor) in the tavern.

Requirements: Windows 10/11 and Microsoft Edge or Google Chrome. Playing requires no Node.js, Python, Steam, game account or server. Internet access is needed only to download the files. Keep the complete directory structure alongside the launcher.

You can also open `index.html` directly in Edge or Chrome. This uses that browser's own storage rather than the launcher's isolated save profile.

## Features

- Six factions and neutral cards: 1,206 deck-buildable cards, 42 leader abilities, 13 stratagems and associated tokens.
- Card search and faction, type, rarity and keyword filters, with full descriptions and keyword tooltips.
- Named saved decks, Save As, JSON deck import/export, and deck and AI opponent selection before a match.
- Drag-and-drop placement for units and artifacts; drag special cards above the battlefield to play them.
- Tooltips for hand cards, mulligan cards, leaders and stratagems; revealed-card displays, highlighted selections, graveyard and banished-zone inspection.
- Local match restoration, AI round-management decisions, and music selected by scene and opposing leader.

The game interface is currently in **Simplified Chinese**. This English README does not imply an in-game language switch.

## Controls and basic rules

Select a deck and an opponent, then complete the mulligan. Drag units to the desired row and position; spying units go to the opposing side as specified by their abilities. Confirm selections when an effect asks for targets. Use the action button on a card for Orders or other activated abilities. End the turn when finished, or pass when you intend to stop playing for the round.

Decks require at least 25 cards and 13 units, with a provision limit of 150 plus the leader bonus. A gold card can be included once and a bronze card twice. Each player has a melee and a ranged row, each holding up to nine cards. Win two rounds to win the match.

## Saves and moving between computers

When launched through `Gwent.exe`, decks, matches and settings are stored under `userdata/browser-profile` inside the game directory. Preserve `userdata` when updating. Close the game before backing up the entire folder.

Use **导出牌组** (Export deck) and **导入牌组** (Import deck) in the deck editor to transfer decks between computers. Do not publish `userdata` or overwrite it while the game is open. Changing the game directory or browser can affect access to previous browser storage.

## Source layout

| Files | Purpose |
| --- | --- |
| `Gwent.exe`, `index.html` | Windows launcher and browser entry point |
| `app.js`, CSS files | Interface and interactions |
| `data.js` | Card records, artwork mappings and keywords |
| `engine.js`, `mechanics.js`, `effects-*.js`, `card-effects.js` | Match state and effect resolution |
| `deck-rules.js`, `leader-effects.js`, `ai-strategy.js` | Deck validation, leaders and AI |
| `assets/`, `audio*.js` | Local images, fonts, audio and playback logic |
| `native/` | Launcher C# source and optional build script |

The HTML, CSS and JavaScript files run directly without a bundler. To rebuild the Windows launcher, run `powershell -NoProfile -File .\native\build.ps1` using the system .NET Framework C# compiler. Rebuilding is not required to play.

## Reporting issues and credits

Include card names, both leaders, the round and reproduction steps when opening an issue. Do not attach an entire browser profile or personal save directory. All cards having an effect implementation does not guarantee complete parity with every official-client interaction.

This project is not affiliated with CD PROJEKT RED. GWENT artwork, names, logos, text and The Witcher 3 soundtrack belong to their respective rights holders. Fonts retain their SIL Open Font Licenses. See [third-party notices](THIRD_PARTY_NOTICES.md). This repository grants no new rights to third-party assets.
