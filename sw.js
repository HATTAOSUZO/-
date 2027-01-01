const BASE = "/-/"
const VERSION = "a6f77ebec47f0f3a"
const HTML_HASH = "d2f044cf46d7ba97b2fb604f80a8c3f777174db6318aaac89eca4cf54a51992f"
const FILES = ["/-/.nojekyll","/-/assets/deadline-BsXK_p6C.js","/-/assets/det-D8cRVeVz.onnx","/-/assets/dict-DO5sNpjF.json","/-/assets/fsrs-3-4hdNr_vZ.js","/-/assets/fsrs-4-D24i2C49.js","/-/assets/fsrs-4dot5-Bj5i7Mkm.js","/-/assets/fsrs-5-Cl8h6ls5.js","/-/assets/fsrs-7-CEpgiLfR.js","/-/assets/index-BWHGL6Ia.js","/-/assets/index-C3P3ZJVH.css","/-/assets/japaneseLineOcr-CryCwusM.js","/-/assets/ort-wasm-simd-threaded-1QYQn1Hs.wasm","/-/assets/ort-wasm-simd-threaded-BbYCYElJ.mjs","/-/assets/pageTimelineOcr-Busk4xQR.js","/-/assets/rec-eA15bYIh.onnx","/-/assets/tesseract.worker-_1a_mXPx.js","/-/honmono/LICENSE","/-/honmono/LICENSE-PaddleOCR","/-/honmono/NOTICE","/-/honmono/SHA256SUMS","/-/honmono/honmono-ocr-small-int8.onnx","/-/honmono/jp_dict.txt","/-/icons/kasara-180.png","/-/icons/kasara-192.png","/-/icons/kasara-512.png","/-/index.html","/-/manifest.webmanifest","/-/ocr/LICENSE","/-/ocr/eng.traineddata.gz","/-/ocr/jpn.traineddata.gz","/-/ocr/model-notice.txt","/-/ocr/tesseract-core-lstm.wasm.js","/-/ocr/worker.min.js","/-/third-party-licenses/dexie-NOTICE.txt","/-/third-party-licenses/dexie.txt","/-/third-party-licenses/fflate.txt","/-/third-party-licenses/noble-hashes.txt","/-/third-party-licenses/onnxruntime-ThirdPartyNotices.txt","/-/third-party-licenses/react-dom.txt","/-/third-party-licenses/react.txt","/-/third-party-licenses/scheduler.txt","/-/third-party-licenses/tesseract-worker-NOTICE.txt","/-/third-party-licenses/tesseract.js.txt","/-/third-party-licenses/ts-fsrs.txt","/-/third-party-licenses/zod.txt"]
/* global BASE, VERSION, FILES, HTML_HASH, caches, self, fetch, URL, Request */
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
      if (!await cache.match(path)) {
        const request = new Request(path, { cache: 'reload' })
        if (path === BASE + 'index.html') {
          const response = await fetch(request)
          if (!response.ok) throw new Error('App HTML could not be fetched')
          const digest = await self.crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer())
          const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
          if (hash !== HTML_HASH) throw new Error('App HTML is from a different build')
          await cache.put(request, response)
        } else {
          await cache.add(request)
        }
      }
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
  if (event.data === 'kasara-activate-update') event.waitUntil(self.skipWaiting())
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
