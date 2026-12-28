/** The last thing on a page: one quiet row, closed, that opens in place to the names of the pages behind it. No dates, notices or second lines. */
import { h } from './dom.js';
import { foldRow } from './bits.js';
import { away } from './guide.js';
import { refresh } from './shell.js';

/** Make it once for each sheet, `const sources = sourcesRow([[title, address], ...])`, and draw it with `sources()`: it remembers whether it is open. The [pages] may be asked for afresh each time. */
export function sourcesRow(pages) {
  let open = false;
  const fold = (event) => {
    open = !open;
    refresh();
    // It opens at the very end of the page, so below the edge of the screen.
    if (open) event.target.closest('.sources').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  return () => h('section', { class: 'sources', key: 'sources' }, foldRow(open, fold, h('span', null, 'Sources')),
    open && h('div', null, [...new Map((typeof pages === 'function' ? pages() : pages).map((it) => [it[1], it])).values()].map(([title, url]) => away(title, url))));
}
