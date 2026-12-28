/** What every setting that is kept in the log says if that fails. */
import { refresh, tell } from '../shell.js';
import { onThis } from '../device.js';
import { NotAllowed, NotSaved } from '../../log.js';

export const trouble = (error, words) => tell(onThis(error instanceof NotSaved || error instanceof NotAllowed ? error.message : words), { trouble: true });
export const store = (work) => work.then(refresh, (error) => trouble(error, 'That couldn’t be saved. Please try again.'));
