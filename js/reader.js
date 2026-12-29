/**
 * Reads the words on a picture, on this phone, in a worker of its own. The reader itself is Tesseract as WebAssembly, from this same site and only fetched when somebody takes a picture
 * (6 MB, once). It isn't written by us, so before it sees any picture everything it could send with is taken away here: a picture of a label has somebody's name and address on it.
 * test/ui/picture.test.mjs watches that nothing leaves.
 */
import { linesOf, readyToRead } from './readpicture.js'

const HERE = new URL('../reader/tesseract-6.1.2/', import.meta.url)
const KEPT = 'reader tesseract-6.1.2'
/** Each file has to be the very one that was tried. */
const PRINTS = { 'core.js': 'evDc/b2nhA0t4x5OOnXROkXAnYhpUhbhBIYJzfhIP/k=', 'core.wasm': 'GH12dC38DYkp8LSaYZ8UW7Y3BzB3bHvQ0+IMayCYgI0=', 'english.gz': 'RbTLNGckrBd08cNvQvGCuIe82yjr5j5v/5CsQfP8/5E=' }

/** Kept for the next time, also without a connection. */
async function fetched(name) {
  const kept = await caches.open(KEPT).catch(() => null)
  const address = new URL(name, HERE)
  let response = await kept?.match(address)
  if (!response) {
    response = await fetch(address, { credentials: 'omit' })
    if (!response.ok) throw new Error('not there')
    await kept?.put(address, response.clone()).catch(() => {})
  }
  const bytes = await response.arrayBuffer()
  if (btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))) !== PRINTS[name]) { await kept?.delete(address); throw new Error('another file') }
  return bytes
}

const WAYS_OUT = ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'WebTransport', 'EventSource', 'RTCPeerConnection', 'importScripts', 'Worker', 'SharedWorker', 'BroadcastChannel', 'caches', 'indexedDB', 'cookieStore', 'Notification', 'FontFace']
function closeUp() {
  for (let it = globalThis; it; it = Object.getPrototypeOf(it)) for (const name of WAYS_OUT) if (Object.hasOwn(it, name)) Object.defineProperty(it, name, { value: undefined, configurable: false, writable: false })
  for (const name of ['sendBeacon', 'serviceWorker', 'storage']) Object.defineProperty(navigator, name, { value: undefined, configurable: false })
}

async function start() {
  const [wasm, words] = await Promise.all(['core.wasm', 'english.gz', 'core.js'].map(fetched))
  const { default: make } = await import(new URL('core.js', HERE).href)
  const english = new Uint8Array(await new Response(new Blob([words]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  closeUp()
  const core = await make({ wasmBinary: wasm, print() {}, printErr() {} })
  core.FS.writeFile('eng.traineddata', english)
  const api = new core.TessBaseAPI()
  if (api.Init('/', 'eng', 1)) throw new Error('did not start')
  return { core, api }
}

function read({ core, api }, { w, h, grey }) {
  const head = new TextEncoder().encode(`P5\n${w} ${h}\n255\n`)
  const file = new Uint8Array(head.length + grey.length)
  file.set(head)
  file.set(grey, head.length)
  core.FS.writeFile('/input', file)
  api.SetVariable('user_defined_dpi', '200')
  api.SetPageSegMode(3)
  api.SetImageFile(1, 0)
  api.Recognize(null)
  core.FS.unlink('/input')
  const lines = []
  if (!api.GetUTF8Text()?.trim()) return lines
  const it = api.GetIterator()
  const [LINE, WORD, LETTER] = [core.RIL_TEXTLINE, core.RIL_WORD, core.RIL_SYMBOL]
  let word = null
  it.Begin()
  do {
    if (it.IsAtBeginningOf(LINE)) { const { x0, y0, x1, y1 } = it.getBaseline(LINE); lines.push({ slope: Math.atan2(y1 - y0, x1 - x0), words: [] }) }
    if (it.IsAtBeginningOf(WORD)) {
      const { x0, y0, x1, y1 } = it.getBoundingBox(WORD)
      const text = it.GetUTF8Text(WORD)?.trim()
      word = text ? { text, sure: it.Confidence(WORD), least: 100, box: [x0, y0, x1, y1] } : null
      if (word) lines.at(-1).words.push(word)
    }
    if (word) word.least = Math.min(word.least, it.Confidence(LETTER))
  } while (it.Next(LETTER))
  api.Clear()
  return lines
}

const ready = start()
ready.then(() => postMessage({ isReady: true }), () => postMessage({ failed: 'start' }))
addEventListener('message', async ({ data }) => {
  try {
    const reader = await ready
    const { slope, pictures } = readyToRead(data)
    postMessage({ readings: pictures.map((picture) => linesOf(read(reader, picture), picture, slope)) })
  } catch { postMessage({ failed: 'read' }) }
})
