# Last Stand

A browser game that brings those fake mobile ads to life. A hazmat crew holds a bridge against mushroom zombies. You can only shoot one lane at a time: hold back the horde, or break the oxygen tanks to free more soldiers. There are 20 levels across 4 worlds, an endless mode, and upgrades to buy with the coins you earn.

## Just play it

Double-click one of these. No install needed.

- `play-pixel.html`: the game, in pixel art. 20 levels, 4 worlds, 8 bosses and endless mode.
- `play.html`: the older 3D version.

## Work on it

You need [Node.js](https://nodejs.org) 22.18 or newer. Open this folder in VS Code, then a terminal (Ctrl + `):

```
npm install
npm run dev
```

Open the address it prints. That is the pixel version. Add `/3d.html` for the 3D one. The page updates by itself when you save a file. To try it on your phone, connect the phone to the same Wi-Fi and open the "Network" address.

If PowerShell says running scripts is disabled, use `npm.cmd` in place of `npm`, or switch the terminal to Command Prompt.

## Controls

| | |
|---|---|
| Computer | Move the mouse, or hold A / D or the arrow keys |
| Phone | Drag anywhere |
| Pause | Esc or P |
| Volume | The gear on the title screen, or Settings in the pause menu |
| Menus | Enter or Space presses the main button |

## Where things are

| File | What it does |
|---|---|
| `src/config.ts` | Numbers for guns, zombies, the boss and the squad. **Start here to change how it feels.** |
| `src/levels.ts` | The 20 levels and endless mode: lanes, waves, barricades, bosses |
| `src/upgrades.ts` | What damage and fire rate cost, and how much they help |
| `src/sim.ts` | The rules. Draws nothing |
| `src/game.ts` | The main loop, controls and coins, shared by both versions |
| `src/pixel/render.ts` | Draws the pixel version |
| `src/pixel/scenery.ts` | Ground, water, weather, fog and the title scenes |
| `src/pixel/worlds.ts` | Colors and pictures of each world |
| `src/pixel/ui.ts`, `src/pixel/style.css` | Bars and menus of the pixel version |
| `art/` | Makes the pixel sprites from the 3D models |
| `src/models.ts` | The characters and tanks, built from simple shapes |
| `src/bosses.ts` | The eight bosses |
| `src/props.ts` | Things bosses put on the road, like King Cap's mushrooms |
| `src/mobs.ts` | What the zombies wear in each world, the Puffball, the Tank hugger and the shields |
| `src/surface.ts` | What things are made of: fabric, metal, fur, ice and so on |
| `src/worlds.ts` | Colors, light and scenery of the four worlds |
| `src/songs.ts` | The music, written as notes you can edit |
| `src/music.ts` | The instruments that play it |
| `src/effects.ts` | How each sound effect is made |
| `src/sound.ts` | Which sound plays when, and how loud |
| `src/render.ts` | Draws the 3D version |
| `src/ui.ts`, `src/style.css` | Bars and menus of the 3D version |
| `scripts/balance.ts` | Bots that play the level to check the difficulty |

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the game while you work on it |
| `npm run balance` | Bots play level 1 and report how often they win. Add a number for another level: `npm run balance level 7` |
| `npm run balance campaign` | A casual bot plays all 20 levels and buys upgrades. Takes a few minutes |
| `npm run balance endless` | How far endless mode goes with different upgrades |
| `npm run standalone` | Makes a new single-file pixel game at `standalone/play-pixel.html` |
| `npm run standalone:3d` | The same for the 3D version |
| `python art/make.py` | Makes the sprites again. Only needed after changing a character. What to install is at the top of the file |
| `npm run build` | Makes the version you would put on a website, in `dist` |

## Start over

To erase your progress, open the browser console (F12) on the game page and run `localStorage.removeItem('last-stand-save')`, then reload.
