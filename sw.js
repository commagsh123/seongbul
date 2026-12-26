/* 성불시켜드립니다 v2.8.14 PWA Service Worker (오프라인 싱글플레이 지원) */
const CACHE_NAME = "seongbul-cache-v2.8.14";
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/style.css",
  "./assets/manifest.json",
  "./js/ai.js",
  "./js/assets.js",
  "./js/audio.js",
  "./js/camera.js",
  "./js/config.js",
  "./js/entities.js",
  "./js/error_logger.js",
  "./js/input.js",
  "./js/main.js",
  "./js/map_builder.js",
  "./js/net.js",
  "./js/render.js",
  "./js/sprites.js",
  "./js/systems.js",
  "./assets/sprites/altar_octagon.png",
  "./assets/sprites/beast_genbu.png",
  "./assets/sprites/beast_seiryu.png",
  "./assets/sprites/beast_suzaku.png",
  "./assets/sprites/brazier_hd.png",
  "./assets/sprites/equip_iron_shield.png",
  "./assets/sprites/equip_kasaya_shield.png",
  "./assets/sprites/equip_moktak.png",
  "./assets/sprites/equip_rattan_shield.png",
  "./assets/sprites/equip_shotgun.png",
  "./assets/sprites/equip_spear.png",
  "./assets/sprites/hostage_lucky1_f.png",
  "./assets/sprites/hostage_dog1_f.png",
  "./assets/sprites/hostage_bird1_f.png",
  "./assets/sprites/hostage_melee1_f.png",
  "./assets/sprites/hostage_melee2_b.png",
  "./assets/sprites/hostage_melee2_f.png",
  "./assets/sprites/hostage_melee3_b.png",
  "./assets/sprites/hostage_melee3_f.png",
  "./assets/sprites/hostage_melee4_b.png",
  "./assets/sprites/hostage_melee4_f.png",
  "./assets/sprites/hostage_ranged1_f.png",
  "./assets/sprites/hostage_ranged2_b.png",
  "./assets/sprites/hostage_ranged2_f.png",
  "./assets/sprites/hostage_ranged3_b.png",
  "./assets/sprites/hostage_ranged3_f.png",
  "./assets/sprites/hostage_ranged4_b.png",
  "./assets/sprites/hostage_ranged4_f.png",
  "./assets/sprites/hostage_ranged5_b.png",
  "./assets/sprites/hostage_ranged5_f.png",
  "./assets/sprites/hostage_shield1_b.png",
  "./assets/sprites/hostage_shield1_f.png",
  "./assets/sprites/player_gunner.png",
  "./assets/sprites/player_monk.png",
  "./assets/sprites/player_warrior.png",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(PRECACHE_URLS).catch(function () {});
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k.indexOf("seongbul-cache-") === 0 && k !== CACHE_NAME; })
            .map(function (k) { return caches.delete(k); })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith("/ws")) return;

  // 이미지 에셋: 캐시 우선 (오프라인 즉시 로드)
  if (url.pathname.endsWith(".png") || url.pathname.endsWith(".jpg") || url.pathname.endsWith(".webp")) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then(function (cached) {
        if (cached) return cached;
        return fetch(req).then(function (resp) {
          if (resp && resp.status === 200) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then(function (c) { c.put(req, copy); });
          }
          return resp;
        });
      })
    );
    return;
  }

  // HTML / JS / CSS / JSON: 네트워크 우선 → 오프라인 시 캐시 폴백 (버전 업데이트 즉시 반영)
  event.respondWith(
    fetch(req).then(function (resp) {
      if (resp && resp.status === 200) {
        const copy = resp.clone();
        caches.open(CACHE_NAME).then(function (c) { c.put(req, copy); });
      }
      return resp;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (cached) {
        if (cached) return cached;
        if (req.mode === "navigate") return caches.match("./index.html", { ignoreSearch: true });
        return new Response("Offline", { status: 503 });
      });
    })
  );
});
