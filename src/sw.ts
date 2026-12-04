/// <reference lib="webworker" />
// Custom service worker: offline caching now, push notifications in Milestone 2.
import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';

declare const self: ServiceWorkerGlobalScope;

self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

registerRoute(
  ({ url }) => url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({ cacheName: 'google-fonts', plugins: [new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 })] }),
);

// ---------- push reminders ----------
self.addEventListener('push', (event) => {
  let note: { title?: string; body?: string; url?: string; tag?: string } = {};
  try {
    note = event.data?.json() ?? {};
  } catch {
    note = { body: event.data?.text() };
  }
  event.waitUntil(
    self.registration.showNotification(note.title ?? 'Arise', {
      body: note.body,
      icon: '/pwa-192.png',
      badge: '/pwa-192.png',
      tag: note.tag,
      data: { url: note.url ?? '/' },
    }),
  );
});

// tapping a reminder opens the app (an open window if there is one) on the right screen
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data as { url?: string } | undefined)?.url ?? '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const win = list.find((c) => 'focus' in c) as WindowClient | undefined;
      if (win) return win.navigate(url).then((c) => (c ?? win).focus());
      return self.clients.openWindow(url);
    }),
  );
});
