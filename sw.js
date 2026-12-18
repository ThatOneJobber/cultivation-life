/* Service worker: lets the game load offline and be installed as an app.
   Strategy: always try the network first (so edits and new versions show up straight away),
   and fall back to the last copy it saved when you are offline. */
const CACHE = "cultivation-life-v0.30.9";
const CORE = [
  "./", "index.html", "manifest.webmanifest", "css/style.css", "data/bundle.js",
  "js/util.js", "js/settings.js", "js/audio.js", "js/items.js", "js/sects.js", "js/family.js", "js/characters.js", "js/people.js", "js/chronicle.js", "js/activities.js", "js/talents.js", "js/paths.js", "js/status.js", "js/strategies.js", "js/raids.js", "js/quests.js", "js/tournament.js",
  "js/karma.js", "js/school.js", "js/achievements.js", "js/stats.js", "js/lifestyles.js", "js/soularts.js", "js/conditions.js", "js/state.js", "js/engine.js", "js/battle.js", "js/help.js", "js/sprites.js", "js/scene.js", "js/ui.js", "js/main.js",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-180.png"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()).catch(() => self.skipWaiting()));
});
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then(hit => hit || caches.match("index.html")))
  );
});
