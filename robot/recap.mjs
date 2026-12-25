// Envoie le signal du récap du soir, une seule fois par jour. Lancer : node recap.mjs
// PUSH : un code par ligne, copié depuis l'app et gardé dans les secrets du dépôt.
import {readFile, writeFile} from 'node:fs/promises';
import {send} from '../web/push.js';

const MARK = new URL('recap.json', import.meta.url), manual = process.env.GITHUB_EVENT_NAME !== 'schedule' && process.env.AUTO !== 'true';
const paris = new Intl.DateTimeFormat('fr-CA', {timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date());
const hour = +new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/Paris', hour: '2-digit', hour12: false}).format(new Date());
const [owner, repo] = process.env.GITHUB_REPOSITORY.split('/'), SITE = `https://${owner.toLowerCase()}.github.io/${repo}/`;
const codes = (process.env.PUSH || '').split(/\s+/).filter(Boolean);
const last = await readFile(MARK, 'utf8').then(t => JSON.parse(t).date).catch(() => null);

if (!codes.length) console.log('Aucun appareil relié : ajoute le secret PUSH.');
else if (!manual && (last === paris || hour < 18 || hour > 21)) console.log(last === paris ? 'Déjà envoyé aujourd\'hui.' : `Pas l'heure : ${hour} h à Paris.`);
else {
  let ok = 0;
  for (const [i, code] of codes.entries()) {
    // Ni le code ni l'adresse de l'appareil n'apparaissent dans le journal, qui est public.
    const status = await send(code, {site: SITE}).catch(() => 0);
    if (status >= 200 && status < 300) ok++;
    console.log(`Appareil ${i + 1} : ${status >= 200 && status < 300 ? 'signal accepté' : status === 404 || status === 410 ? 'abonnement expiré, réactive la notification dans l\'app' : `refusé (${status || 'code illisible ou réseau'})`}`);
  }
  if (!ok) process.exit(1);
  // Un essai à la main ne remplace pas l'envoi du soir.
  if (!manual) await writeFile(MARK, JSON.stringify({date: paris}) + '\n');
}
