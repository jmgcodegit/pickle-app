import { h } from '../dom.js';
import { choices, pill } from '../bits.js';
import { refresh } from '../shell.js';
import { hasKindWords, openComfort, setKindWords } from '../comfort.js';
import { openGuide } from '../guide.js';
import { chapterRow } from '../chapter.js';
import { saysWorthACall, setWorthACall } from '../call.js';
import { page as callWords } from '../../call.js';
import { pageTitle } from '../../comfort.js';
import { category, line, quiet } from './category.js';

const helpLine = () => line(`Worth a call ${saysWorthACall() ? 'on' : 'off'}, kind words ${hasKindWords() ? 'on' : 'off'}`);

export const helpSettings = () => category('help', 'Help and kind words', 'heart', helpLine(), () => [
  h('p', null, callWords.settingTitle),
  choices(callWords.settingTitle, [[false, 'Off'], [true, 'On']], saysWorthACall(), (on) => { setWorthACall(on); refresh(); }),
  quiet(callWords.settingText),
  h('p', null, 'Kind words'),
  choices('Kind words', [[false, 'Off'], [true, 'On']], hasKindWords(), (on) => { setKindWords(on); refresh(); }),
  quiet('A few words on the first screen, when there’s room.'),
  h('div', { class: 'stack' }, pill(pageTitle, () => openComfort()), pill('What to expect', () => openGuide()), pill('When to get help', () => openGuide(true))),
  chapterRow(),
]);
