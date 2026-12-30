const BASE = "/kasara-ai-pages/"
const VERSION = "42a78668af8fbacf"
const FILES = ["/kasara-ai-pages/.nojekyll","/kasara-ai-pages/assets/deadline-BckK1aej.js","/kasara-ai-pages/assets/det-D8cRVeVz.onnx","/kasara-ai-pages/assets/dict-DO5sNpjF.json","/kasara-ai-pages/assets/fsrs-3-CZ9scSQW.js","/kasara-ai-pages/assets/fsrs-4-CQ9kUXos.js","/kasara-ai-pages/assets/fsrs-4dot5-D9S8C8pJ.js","/kasara-ai-pages/assets/fsrs-5-Bnzm6K0n.js","/kasara-ai-pages/assets/fsrs-7-DtJUOqHj.js","/kasara-ai-pages/assets/index-BpAcinbH.css","/kasara-ai-pages/assets/index-D82eCkUo.js","/kasara-ai-pages/assets/japaneseLineOcr-BHc7dBo8.js","/kasara-ai-pages/assets/ort-wasm-simd-threaded-1QYQn1Hs.wasm","/kasara-ai-pages/assets/ort-wasm-simd-threaded-BbYCYElJ.mjs","/kasara-ai-pages/assets/pageTimelineOcr-CbcbT7xc.js","/kasara-ai-pages/assets/rec-eA15bYIh.onnx","/kasara-ai-pages/assets/tesseract.worker-_1a_mXPx.js","/kasara-ai-pages/honmono/LICENSE","/kasara-ai-pages/honmono/LICENSE-PaddleOCR","/kasara-ai-pages/honmono/NOTICE","/kasara-ai-pages/honmono/SHA256SUMS","/kasara-ai-pages/honmono/honmono-ocr-small-int8.onnx","/kasara-ai-pages/honmono/jp_dict.txt","/kasara-ai-pages/icons/kasara-180.png","/kasara-ai-pages/icons/kasara-192.png","/kasara-ai-pages/icons/kasara-512.png","/kasara-ai-pages/index.html","/kasara-ai-pages/manifest.webmanifest","/kasara-ai-pages/ocr/LICENSE","/kasara-ai-pages/ocr/eng.traineddata.gz","/kasara-ai-pages/ocr/jpn.traineddata.gz","/kasara-ai-pages/ocr/model-notice.txt","/kasara-ai-pages/ocr/tesseract-core-lstm.wasm.js","/kasara-ai-pages/ocr/worker.min.js","/kasara-ai-pages/third-party-licenses/dexie-NOTICE.txt","/kasara-ai-pages/third-party-licenses/dexie.txt","/kasara-ai-pages/third-party-licenses/fflate.txt","/kasara-ai-pages/third-party-licenses/noble-hashes.txt","/kasara-ai-pages/third-party-licenses/onnxruntime-ThirdPartyNotices.txt","/kasara-ai-pages/third-party-licenses/react-dom.txt","/kasara-ai-pages/third-party-licenses/react.txt","/kasara-ai-pages/third-party-licenses/scheduler.txt","/kasara-ai-pages/third-party-licenses/tesseract-worker-NOTICE.txt","/kasara-ai-pages/third-party-licenses/tesseract.js.txt","/kasara-ai-pages/third-party-licenses/ts-fsrs.txt","/kasara-ai-pages/third-party-licenses/zod.txt"]
/* global BASE, VERSION, FILES, caches, self, fetch, URL, Request */
const cachePrefix = `anki-offline-v2:${BASE}:`
const cacheName = cachePrefix + VERSION
const assets = new Set(FILES)
const total = assets.size
let progress = { kind: 'progress', done: 0, total }
let preparing

function isAppPage(path) {
  return path === BASE || path === BASE + 'index.html' ||
    (BASE === '/' && /^\/files\/[^/]+\/?$/u.test(path))
}

async function publish(state) {
  progress = state
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  for (const client of clients) {
    if (isAppPage(new URL(client.url).pathname)) client.postMessage({ type: 'kasara-offline-status', ...state })
  }
}

async function cacheFiles() {
  let asset = BASE + 'sw.js'
  try {
    const cache = await caches.open(cacheName)
    let done = 0
    await publish({ kind: 'progress', done, total })
    for (const path of FILES) {
      asset = path
      if (!await cache.match(path)) await cache.add(new Request(path, { cache: 'reload' }))
      done++
      if (done < total) await publish({ kind: 'progress', done, total })
    }
  } catch {
    await publish({ kind: 'error', asset })
    throw new Error(`Offline cache failed for ${asset}`)
  }
}

function prepare() {
  preparing ??= cacheFiles().finally(() => { preparing = undefined })
    .then(() => publish({ kind: 'progress', done: total, total }))
  return preparing
}

self.addEventListener('install', event => { event.waitUntil(prepare()) })
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key =>
    key.startsWith(cachePrefix) && key !== cacheName).map(key => caches.delete(key))))
    .then(() => self.clients.claim()))
})
self.addEventListener('message', event => {
  if (event.data === 'kasara-offline-repair') event.waitUntil(prepare().catch(() => undefined))
  if (event.data === 'kasara-offline-check') {
    event.waitUntil((async () => {
      if (preparing || !event.ports[0]) {
        event.ports[0]?.postMessage(progress)
        return
      }
      const cache = await caches.open(cacheName)
      const stored = new Set((await cache.keys()).map(request => new URL(request.url).pathname))
      const missing = FILES.find(path => !stored.has(path))
      event.ports[0].postMessage(missing ? { kind: 'missing', asset: missing } : { kind: 'ready' })
    })())
  }
})
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin || event.request.method !== 'GET' || !url.pathname.startsWith(BASE)) return
  const key = event.request.mode === 'navigate' && isAppPage(url.pathname) ? BASE + 'index.html' : url.pathname
  if (assets.has(key)) event.respondWith(caches.open(cacheName).then(async cache =>
    (await cache.match(key)) ?? fetch(event.request)))
})
