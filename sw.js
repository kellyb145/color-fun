// Offline support. All files of one version are stored together and served from there, so a page never
// mixes old and new files. Change the cache name with every release.
const CACHE = 'colorfun-v6';
const FILES = [
  './', 'index.html', 'style.css', 'app.js', 'manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'art/index.js', 'art/animals.js', 'art/ocean.js', 'art/vehicles.js', 'art/space.js', 'art/fantasy.js', 'art/halloween.js', 'art/gemini.js',
  'art/thanksgiving.js', 'art/christmas.js', 'art/winter.js',
  'art/gemini/lion.png', 'art/gemini/elephant.png', 'art/gemini/giraffe.png', 'art/gemini/monkey.png', 'art/gemini/kitty.png', 'art/gemini/puppy.png', 'art/gemini/piggy.png', 'art/gemini/cow-pig.png', 'art/gemini/teddy.png', 'art/gemini/unicorn.png', 'art/gemini/dragon.png', 'art/gemini/triceratops.png', 'art/gemini/whale-shark.png', 'art/gemini/mermaid.png', 'art/gemini/alien.png', 'art/gemini/rocket.png', 'art/gemini/car.png', 'art/gemini/fire-truck.png', 'art/gemini/ghost.png', 'art/gemini/pumpkin.png',
  'art/extras/index.js', 'art/extras/animals.js', 'art/extras/ocean.js', 'art/extras/vehicles.js',
  'art/extras/space.js', 'art/extras/fantasy.js', 'art/extras/halloween.js',
  'art/extras/thanksgiving.js', 'art/extras/christmas.js', 'art/extras/winter.js',
];
self.addEventListener('install', e => {
  // 'reload': straight from the site, not from the browser's own cache, which may still hold the last version
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  // only this app's old caches: other apps can live on the same web address
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('colorfun-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || fetch(e.request)));
});
