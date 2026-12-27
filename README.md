# ETor Tiles

> [!WARNING]
> **This project is vibecoded af.** It comes with **no warranty** of any kind. You run it at your own risk.
>
> **The debug port is used at your own risk.** ETor runs as administrator, and while the port is open any program on your PC can control it.

Stream Deck plugin showing live values from YiHuo ETor (Torchlight: Infinite currency tracker).

## Tiles

| Tile | Shows |
|---|---|
| Inventory Value | Current inventory value |
| Total Revenue (Net) | Net total revenue |
| Earnings per Hour | Rate and actual rate |
| Map Loot and Cost | Loot and cost of the map selected in the Map Log |
| Durations and Map Count | In-map time, total time, number of maps |
| Start ETor | Starts ETor with the debug port and shows whether it is tracking |

## Install

Requires Windows, Stream Deck 7.1 or later, and ETor in `%LOCALAPPDATA%\Programs\etor`.

Double-click `etor-tiles.streamDeckPlugin`.

## How it reads values

ETor must run with `--remote-debugging-port=9333` (the Start ETor tile does this). The plugin reads the text of the Overview tab, in English.

**Security:** ETor runs as administrator. While the port is open, any program on the PC can control it. Close ETor when you are done.

## Your own currency icon (optional)

No game artwork is included. Tiles show "FE" as text unless you add an image.

1. Get a square PNG (about 96x96) that you have the right to use.
2. Name it `fe.png` and put it in `%APPDATA%\Elgato\StreamDeck\Plugins\com.local.etor-tiles.sdPlugin\imgs\`.
3. Quit Stream Deck from the tray and open it again.

The icons in the Stream Deck action list are `plugin.png`, `action.png` and `key.png` (plus their `@2x` versions) in the same folder. Replace them if you like, keeping the names and sizes. Reinstalling the plugin may remove your images.
