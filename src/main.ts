// Starts the 3D version.
import '@fontsource/lilita-one';
import '@fontsource/rubik/700.css';
import './style.css';
import { startGame } from './game.ts';
import { Renderer } from './render.ts';
import { UI } from './ui.ts';

startGame({
  view: async (canvas) => {
    // The signs are drawn with this font, so wait for it.
    await document.fonts.load("40px 'Lilita One'").catch(() => {});
    return new Renderer(canvas);
  },
  menus: (root) => new UI(root),
});
