// Notifications sans serveur. L'appareil crée sa propre clé et la donne au robot dans un « code » secret.
// Le robot envoie un signal vide : le contenu est calculé sur l'appareil, rien de personnel ne circule.
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const text = s => b64(new TextEncoder().encode(s));
const unb64 = s => atob(s.replace(/-/g, '+').replace(/_/g, '/'));
const EC = {name: 'ECDSA', namedCurve: 'P-256'};

export async function createKeys() {
  const {publicKey, privateKey} = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']);
  const {x, y, d} = await crypto.subtle.exportKey('jwk', privateKey), raw = await crypto.subtle.exportKey('raw', publicKey);
  return {raw: new Uint8Array(raw), k: b64(raw), x, y, d};
}
export const makeCode = (endpoint, {k, x, y, d}) => text(JSON.stringify({endpoint, k, x, y, d}));

// Réponse du service de notification du téléphone (Apple, Google, Mozilla) : 201 si le signal est accepté.
export async function send(code, {site, send: post = fetch, now = Date.now()}) {
  const {endpoint, k, x, y, d} = JSON.parse(unb64(code));
  if (!/^https:/.test(endpoint)) throw Error('code illisible');
  const key = await crypto.subtle.importKey('jwk', {kty: 'EC', crv: 'P-256', x, y, d}, EC, false, ['sign']);
  const claims = text(JSON.stringify({typ: 'JWT', alg: 'ES256'})) + '.' + text(JSON.stringify({aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: site}));
  const sign = await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, key, new TextEncoder().encode(claims));
  const r = await post(endpoint, {method: 'POST', headers: {TTL: '14400', Urgency: 'normal', Authorization: `vapid t=${claims}.${b64(sign)}, k=${k}`}});
  return r.status;
}
