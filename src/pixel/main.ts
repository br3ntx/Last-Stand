// Starts the pixel art version.
import '@fontsource/press-start-2p/400.css';
import '@fontsource/silkscreen/400.css';
import './style.css';
import { startGame } from '../game.ts';
import { PixelView } from './render.ts';
import { PixelMenus } from './ui.ts';

startGame({ view: (canvas) => PixelView.create(canvas), menus: (root) => new PixelMenus(root) });
