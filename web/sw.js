// Tourne quand l'app est fermée, au signal du robot : prépare le récap et l'affiche.
import {benchmarks} from './deals.js';
import {DEFAULTS, buildRecap, fetchCatalog, recapText} from './mine.js';
import {train} from './taste.js';
import * as store from './store.js';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function recap() {
  await store.open();
  const [{products: catalog}, swiped, saved, alerts, previous] = await Promise.all([fetchCatalog(), store.swipes(), store.get('settings'), store.get('alerts'), store.get('recap')]);
  const settings = {...DEFAULTS, ...saved}, swipes = new Map(swiped.map(s => [s.id, s]));
  const today = buildRecap({catalog, settings, swipes, alerts: alerts || {}, marks: benchmarks(catalog), model: train(swiped), previous});
  await store.set('recap', today);
  return recapText(today, new Map(catalog.map(p => [p.id, p])));
}
// Le téléphone exige une notification à chaque signal : en cas de souci, on en montre une simple.
async function notify(real) {
  const late = new Promise(done => setTimeout(done, 20000, null));
  const {title, body} = await Promise.race([recap().catch(() => null), late]) || {title: 'Ton récap du soir', body: 'Tes affaires du jour t\'attendent.'};
  await self.registration.showNotification(title, {body, icon: 'icon-512.png', tag: 'recap', lang: 'fr'});
  if (real) await store.set('pushSeen', Date.now()).catch(() => {});
}
self.addEventListener('push', e => e.waitUntil(notify(true)));
self.addEventListener('message', e => { if (e.data === 'essai') e.waitUntil(notify(false)); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    if (!open) return self.clients.openWindow('./#drops');
    open.postMessage('recap');
    return open.focus();
  })());
});
