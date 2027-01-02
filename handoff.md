# Last Stand: handoff

Read this first when starting a new chat about the game.

## Goal

A browser game like the fake mobile ads: one lane has zombies and bosses, the other has barricades with soldiers behind them. Multiple levels that each end in a big boss, an endless mode, and a home screen with Play plus upgrades for gun damage and fire rate.

## Decisions so far

- Name: Last Stand (for now).
- Style: Spore Crew. Hazmat soldiers, mushroom zombies, oxygen tank barricades.
- Two bosses per world. The first is the boss of the world's first three levels. On the last two he is the mid-level boss and the second one is the finale. Endless mode goes through all eight. Names: King Cap and Captain Jelly, Prickles and Sand Maw, Big Frost and Frost Queen, DJ Spore and Mecha Cap.
- Losing your last soldier ends the run. Coins are kept when you lose.
- Lane sides swap between levels, and some levels have 3 lanes (from level 6).
- Level 1 felt balanced and the boss felt fair in the first playtest, so its numbers should stay as they are. Upgrades are what get you past a boss you keep losing to.
- **Shields:** the number is how many bullets it takes, whatever the damage. A bursting tank or a Puffball takes off 5, or half if that is more. None on the Big Bridge, so levels start at 6. In endless they start at wave 6 and everyone has one by wave 20. Puffballs and Tank huggers never carry one.
- **Puffball** (from level 3, endless wave 3): blows up when it dies and hurts everyone close by. If it reaches the squad it takes 2 soldiers.
- **Tank hugger** (from level 4, endless wave 4): jumps onto the tank and adds HP until you shoot it off, up to 1.5 times what the tank started with.
- **Boss tricks:** what a boss puts on the road guards him until it is gone, and breaking a thing costs him as much HP as it had. His bar turns gray while he is guarded. In level 1 King Cap has no mushrooms, so the first fight stays the way Heu liked it.
- **Lane swaps** from level 7, once or twice in levels 7, 9, 10, 12, 13, 15, 16, 18, 19 and 20, and about every 3 waves in endless. Arrows and a countdown for 3 seconds, the wall drops, then tanks and zombies cross. Never while a boss is on the road or about to come. Tanks keep their damage. On 3-lane roads the middle trades with one side.
- Tanks with a gun show only the gun, without a GUN label (Heu asked for this).
- Every world dresses its own zombies. In endless mode they change clothes after every boss, together with the music: neon, desert, snow, bridge. The road stays neon.
- A "starting soldiers" upgrade is on hold, because it might make the game too easy.
- **The game is pixel art now** (Heu picked it over 3D from mockups on Jan 1, 2027). Seen straight from above like Galaga, with the same characters, rules and numbers. Everything is redrawn. The 3D version is still here until Heu says to remove it.
- Tech: TypeScript and Vite, with a plain 2D canvas for the pixel version and Three.js for the 3D one. No server. Progress saves in the browser.

## Done

- [x] Playable level with bosses, winning and losing
- [x] Upgrades for damage and fire rate
- [x] Music: a title song, one for each world, one for mid-level bosses, one for final bosses, and short win and lose tunes
- [x] Layered sound effects, with a different roar for each boss
- [x] Settings screen with music and effects volume, from the title screen and the pause menu
- [x] A mute button, screen flash, vibration on phones, slow motion when a boss falls
- [x] 20 levels in 4 worlds, with swapped lanes and 3-lane levels
- [x] Level select
- [x] Endless mode with a best wave
- [x] Beaten bosses vanish, and the win, lose and pause screens have a Main menu button
- [x] Eight bosses, two per world, each with his own weapon and swing
- [x] Pixel version: all 20 levels, 4 worlds with their own weather and title screen, 8 bosses, endless mode and menus
- [x] Textures, crease shading and reflections on everything, plus more detail on soldiers and zombies

- [x] Shields, the Puffball, the Tank hugger and outfits for every world (step 1 of the big update, Jan 2, 2027)

## The big update

Heu approved this plan and the mockups. One step at a time, and he plays each one before the next.

1. [x] Shields, Puffball, Tank hugger, outfits
2. [x] Lanes that swap (Jan 2, 2027)
3. [x] New fights for the eight bosses (Jan 2, 2027). "Almost no damage" means 10%. Heu has not said how the fights feel yet
   - [x] King Cap: mushrooms heal him until you break them. Almost no damage while they stand. He calls 2 on his first visit and 3, twice, as the finale
   - [x] Captain Jelly: bubbles trap soldiers, pop them to get the soldiers back. Almost no damage while they float. Up to 3 at a time. After 10 seconds a bubble drifts off and that soldier is lost
   - [x] Prickles: shoots about 3 spikes, with warning lines, that take up to 2 soldiers each. Every third attack is a smack. 2 spikes on his first visit
   - [x] Sand Maw: normal attacks, but digs in from time to time and heals, a little less each time. First at 75% HP, 4 times at most. Nothing hits him under the road
   - [x] Big Frost: slams, plus an earthquake on all lanes that you cannot dodge (about 10% of the squad, 5 at most, never the last soldier). It is his first attack, then every third one, or strong squads would never see it
   - [x] Frost Queen: ice circles her and works as shields with numbers. 4 blocks, 3 times at most. The numbers fit the squad: 0.8 seconds of its fire each. Ice does not guard her, it only stops the bullets that hit it
   - [x] DJ Spore: speakers speed up the zombies and call runners. Almost no damage while they play. Zombies move 1.25 times as fast, and a runner comes every 2 seconds
   - [x] Mecha Cap: batteries make him attack faster, and each broken one slows him down. Almost no damage until they are gone. Each battery makes his rest between swings shorter
4. [ ] Mosskeep, a medieval world for levels 21 to 25 (working name). Shields there have a mushroom on them
   - Sir Truffle, a mushroom knight who calls shielded knights in front of him
   - Porta and Bella, twin towers overgrown with mushrooms, on the left and right with the tanks in the middle. They take turns, and when one falls the other speeds up. Finale of levels 24 and 25 only. `boss` in `src/sim.ts` is a single boss today, so this needs room for two

## Next

- [ ] Heu plays it and says what to change. Only bots have played most levels
- [ ] Test on a real phone
- [ ] Put it online with Vercel, connected to the private GitHub repo `br3ntx/Last-Stand`. After that, every push to `main` updates the live game. Commits alone do not
- [ ] Heu listens to the music and sounds and says what to change. Claude could only measure them, not hear them
- [ ] Maybe: zombies that fly in and swoop in formation, like Galaga. This changes the rules, so it needs balancing
- [ ] When Heu agrees, delete the 3D version: `3d.html`, `play.html`, and `main.ts`, `render.ts`, `ui.ts`, `style.css`, `surface.ts` and `src/assets`. Keep `models.ts`, `bosses.ts` and `worlds.ts`, because the sprites are made from them

## Ideas for later

- [ ] Starting soldiers upgrade, if later levels feel too hard

## Good to know

- `src/sim.ts` holds the rules and never touches the screen, so bots can play it. Keep it that way.
- `src/game.ts` is the loop, controls and coins. It works with any `View` and `Menus`, so the pixel and 3D versions share it.
- Pixel version: `src/pixel/render.ts` draws the road, `scenery.ts` the ground, water, weather, fog and title scenes, `worlds.ts` holds the colors and pictures of each world, `ui.ts` and `style.css` the menus. Sizes are in game pixels (`--px` in CSS).
- Sprites come from the 3D models: `python art/make.py` renders them, turns them into pixel art and packs `src/pixel/assets`. Do not edit those pictures by hand, they get overwritten. `JOBS` and `WORLDS` in that file list every sprite, and `art/scenes.py` paints the roads and title scenes. Each world has its own sheet with the same sprite names, and `dressFor()` in `src/pixel/sprites.ts` picks which one to use.
- Sound has no audio files, everything is made by the browser. `src/songs.ts` holds the music as readable notes, `src/music.ts` the instruments, `src/effects.ts` the recipe of each effect, and `src/sound.ts` what plays when and how loud (`MIX`). Each bar of a tune must add up to 16 steps, and the game complains if one does not. Each song has a `volume` that evens it out with the others.
- Boss music starts when a boss arrives and the world song carries on where it was after a mid-level boss. Endless mode moves to the next world's song after every boss. Coins ring in the key of the song.
- The gear icon (`icon-gear.png`) was drawn by hand, `make.py` does not make it. The 3D version has the new sounds and mute, but no settings screen.
- `art/make.py` cannot be saved to the folder by Claude, because the computer protects that file. Send it in the chat instead.
- Levels 2 to 20 are twists on level 1. `PLAN` in `src/levels.ts` picks each one's lanes and twist. `TUNING` sets how fast things get harder.
- After changing numbers, run `npm run balance`, and `npm run balance campaign` for the whole game. Right now a casual bot needs 1 or 2 tries for most early levels, 2 to 5 later on, and 5 to 9 for the last two. That is about 57 runs for the whole game, and it was 59 before shields.
- Each character type is one merged mesh drawn many times. New characters should go through `bake()` in `src/models.ts`, which also adds the surfaces and crease shading.
- Surfaces (cloth, metal, fur, ice and so on) are a list in `src/surface.ts`. A color gets its usual surface by itself, and `of('metal', part)` picks another one.
- The outfits are in `src/mobs.ts`. Mosskeep's are in there already, but that world is not in the game. The bridge wears the plain ones from `models.ts`.
- Boss tricks: numbers are `TRICKS` in `src/config.ts`. `Prop` in `src/sim.ts` is one thing on the road, and `moveProps()` decides when a boss does his trick. Things that guard a boss go through `setUp()`, and attacks are picked in `pickMove()` (spikes, quake). Sand Maw's digging is `dig()`. Pictures are in `addProp()` in `src/pixel/render.ts`. Strong squads kill a boss before he arrives, so a trick has to start from lost HP too, not only from being close.
- Lane swaps: timing is `SWAP` in `src/config.ts`, which levels and when is `SWAPS` in `src/levels.ts`, and `moveLanes()` in `src/sim.ts` does it. `sim.lanes` changes during a run, so always read it fresh.
- Numbers for the new zombies are `SHIELDS`, `PUFFBALL` and `HUGGER` in `src/config.ts`. How many show up, and from which level, is `SPECIALS`, `specials()` and `shieldFor()` in `src/levels.ts`.
- Bosses are in `src/bosses.ts`. The part inside `weaponArm()` is what swings. Who appears in which level is decided in `makeLevel()` in `src/levels.ts`.
- The five soldiers on the title screen are more detailed than the ones in the game. If a device is slow, `watchSpeed()` in `src/render.ts` lowers the sharpness, then turns the fine patterns off.
- `play-pixel.html` and `play.html` are built copies. After changing code, run `npm run standalone` (pixel) or `npm run standalone:3d`, and copy the new file from `standalone` over the old one.
- Bursting tanks push nearby zombies back. Turn it off with `TANKS.burst.enabled` in `src/config.ts`.
