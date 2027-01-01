// What makes each world look different: its pictures, colors and weather.
import type { World } from '../levels.ts';
import deck from './assets/deck.png';
import desertRoad from './assets/road-desert.png';
import desertScene from './assets/scene-desert.png';
import neonRoad from './assets/road-neon.png';
import neonScene from './assets/scene-neon.png';
import sand from './assets/ground-desert.png';
import snowGround from './assets/ground-snow.png';
import snowRoad from './assets/road-snow.png';
import snowScene from './assets/scene-snow.png';
import sunset from './assets/sunset.png';

export interface WorldLook {
  road: string;
  /** Behind the crew on the title screen, and on the level list. */
  scene: string;
  /** Repeats beside the road. The bridge has the sea there and the city has lights. */
  ground?: string;
  fog: string;
  /** Painted lines between lanes: light side, dark side. */
  line: [string, string];
  /** Cap colors, for the spores that fly out. Same order as the sprites. */
  walkers: string[];
  runners: string[];
  spores: string[];
  /** Dust and rubble under a heavy hit. */
  dust: string[];
  crack: string;
  /** Things that stand beside the road on a wide screen. */
  props: string[];
}

export const LOOKS: Record<World, WorldLook> = {
  bridge: {
    road: deck, scene: sunset, fog: '#8a4be0', line: ['#dfe5f2', '#b0bad2'],
    walkers: ['#c04be8', '#8f5bff', '#e84bbd'], runners: ['#3df0c0', '#4fb0ff', '#4fe0a0'],
    spores: ['#ffe7ff', '#d9a8ff', '#b4ff6a'], dust: ['#ffffff', '#fff6a8', '#c8b8a8', '#7985a3'], crack: '#2b2c4a', props: [],
  },
  desert: {
    road: desertRoad, scene: desertScene, ground: sand, fog: '#b8452e', line: ['#ffe9c4', '#d9b48c'],
    walkers: ['#c04be8', '#f0407a', '#8f5bff'], runners: ['#3df0c0', '#4fd0b0', '#4fb0ff'],
    spores: ['#ffe7c0', '#ffc27a', '#b4ff6a'], dust: ['#ffffff', '#ffdfa2', '#efb26a', '#a85c36'], crack: '#3d2630',
    props: ['cactus', 'rock', 'shroom_a', 'cactus', 'shroom_c', 'bones', 'rock', 'shroom_d', 'sprout_b'],
  },
  snow: {
    road: snowRoad, scene: snowScene, ground: snowGround, fog: '#a9c8f8', line: ['#ffffff', '#c3d5f0'],
    walkers: ['#4f9fff', '#8f5bff', '#c04be8'], runners: ['#ff4f7f', '#3df0c0', '#e84bbd'],
    spores: ['#ffffff', '#d8f2ff', '#b4ff6a'], dust: ['#ffffff', '#ffffff', '#d2e2f8', '#8fa9d8'], crack: '#2c3a5c',
    props: ['pine', 'pine', 'shroom_a', 'icerock', 'pine', 'snowman', 'crystal', 'shroom_b', 'pine', 'sprout_c'],
  },
  neon: {
    road: neonRoad, scene: neonScene, fog: '#8a2bd0', line: ['#5fdcff', '#2a9af0'],
    walkers: ['#e08bff', '#ff6fc0', '#b08bff'], runners: ['#3df0e0', '#5fdcff', '#8dff6a'],
    spores: ['#3df0e0', '#ff9ad0', '#fff27a'], dust: ['#ffffff', '#c8fff6', '#5fdcff', '#6a5bd0'], crack: '#0d0828', props: [],
  },
};

/** Pieces of a broken shield. Nobody on the bridge has one. */
export const SHARDS: Record<Exclude<World, 'bridge'>, string[]> = {
  desert: ['#a8e07a', '#3f9a56', '#1f6b4a', '#fff3d0'],
  snow: ['#ffffff', '#dff8ff', '#8fe0ff', '#4fa0e0'],
  neon: ['#ffffff', '#3df0e0', '#2a5fc8', '#7ff8ff'],
};

const mix = (a: string, b: string, k: number): string =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;
/** A blast of one color: a white flash, then light to dark. */
export const blast = (color: string): string[] => ['#ffffff', mix(color, '#ffffff', 0.65), color, mix(color, '#1b1036', 0.5)];
