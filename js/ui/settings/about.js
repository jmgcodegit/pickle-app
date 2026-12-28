import { pill } from '../bits.js';
import { version } from '../../version.js';
import { category, line, quiet } from './category.js';
import { openCredits } from './credits.js';

/** Everything technical is a page further on, in credits.js. */
export const aboutSettings = () => category('about', 'About', 'info', line(`Version ${version}`), () => [
  quiet('Private by design: your log stays on this phone unless you share it or save it elsewhere.'),
  pill('Licences and credits', openCredits),
]);
