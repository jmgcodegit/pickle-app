/** What this is running on, for the words that differ. Browsers only hint at it, so nothing but wording and order may hang on this. */
const agent = navigator.userAgent;
/** An iPad says it is a Mac. No Mac has a screen to touch. */
const isTablet = /iPad/.test(agent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isApplePhone = /iPhone|iPod/.test(agent);
const isAndroid = /Android/.test(agent);

/** 'iPhone', 'iPad', 'Android' or 'computer' */
export const device = isApplePhone ? 'iPhone' : isTablet ? 'iPad' : isAndroid ? 'Android' : 'computer';
/** 'chrome', 'edge', 'safari' or 'other'. */
export const browser = /Edg\//.test(agent) ? 'edge' : /Firefox\/|OPR\/|SamsungBrowser\//.test(agent) ? 'other' : /Chrome\//.test(agent) ? 'chrome' : /Safari\//.test(agent) ? 'safari' : 'other';
export const isMac = /Macintosh/.test(agent) && !isTablet;

const name = device === 'iPad' ? 'iPad' : device === 'computer' ? 'computer' : isAndroid && !/Mobile/.test(agent) ? 'tablet' : 'phone';
export const isPhone = name === 'phone';

/** Words written for a phone, as they should be on this. Only for the app's own words, never for what somebody wrote. */
export const onThis = (words) => (isPhone || typeof words !== 'string' ? words : words.replace(/\b([Tt]his) phone\b/g, `$1 ${name}`)
  .replace(/\bBoth phones\b/g, 'Both devices').replace(/\b([Aa]ll your|every|each) (phone)(s?)\b/g, '$1 device$3'));
