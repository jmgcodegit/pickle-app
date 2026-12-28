import { choices } from '../bits.js';
import { refresh } from '../shell.js';
import { category, line, quiet } from './category.js';

const COLOURS = [['night', 'Night'], ['ember', 'Ember'], ['day', 'Day']];
const chosen = () => document.documentElement.dataset.colours ?? 'night';

export const lookSettings = () => category('look', 'Look', 'sun', line(COLOURS.find(([it]) => it === chosen())[1]), () => [
  choices('Colours', COLOURS, chosen(), paint),
  quiet('Ember is the dimmest, for the night.'),
]);

function paint(colours) {
  if (colours === 'night') delete document.documentElement.dataset.colours;
  else document.documentElement.dataset.colours = colours;
  try { localStorage.setItem('pickle-colours', colours === 'night' ? '' : colours); } catch { /* Until the app is closed, then. */ }
  refresh();
}
