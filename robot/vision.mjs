// Lecture des photos par Marqo-FashionSigLIP, réseau de neurones spécialisé mode (licence Apache 2.0).
import {AutoProcessor, AutoTokenizer, RawImage, SiglipTextModel, SiglipVisionModel, env} from '@huggingface/transformers';
import {LOOKS, dot, prompt, unit} from '../web/vision.js';

const MODEL = 'Marqo/marqo-fashionSigLIP';
const BATCH = 16;
env.cacheDir = new URL('.cache/', import.meta.url).pathname;   // conservé entre deux passages par GitHub

// Les images viennent en petit format : le réseau les lit en 224 × 224.
export const thumbnail = url => {
  const u = new URL(url);
  if (u.hostname === 'cdn.shopify.com' || u.pathname.includes('/cdn/shop/')) u.searchParams.set('width', '320');
  return u.href;
};

async function labels() {
  const tokenizer = await AutoTokenizer.from_pretrained(MODEL);
  const model = await SiglipTextModel.from_pretrained(MODEL, {dtype: 'q8'});
  const groups = [];
  for (const group of Object.values(LOOKS)) {
    const names = Object.keys(group);
    const input = tokenizer(Object.values(group).map(prompt), {padding: 'max_length', truncation: true, max_length: 64});
    const {text_embeds: e} = await model(input);
    groups.push(names.map((name, i) => [name, unit(e.data.slice(i * e.dims[1], (i + 1) * e.dims[1]))]));
  }
  return groups;
}

// Renvoie [{p, raw, look}] ; s'arrête proprement quand le temps imparti est écoulé.
export async function analyse(products, budget) {
  const start = Date.now(), out = [], groups = await labels();
  const processor = await AutoProcessor.from_pretrained(MODEL);
  const model = await SiglipVisionModel.from_pretrained(MODEL, {dtype: 'q8'});
  const load = p => fetch(thumbnail(p.image), {signal: AbortSignal.timeout(20000)})
    .then(r => { if (!r.ok) throw Error('HTTP ' + r.status); return r.blob(); })
    .then(b => RawImage.fromBlob(b)).then(image => ({p, image: image.rgb()})).catch(() => null);
  let missed = 0, next = Promise.all(products.slice(0, BATCH).map(load));
  for (let i = 0; i < products.length && Date.now() - start < budget; i += BATCH) {
    const current = await next;
    next = Promise.all(products.slice(i + BATCH, i + 2 * BATCH).map(load));   // télécharge pendant le calcul
    const good = current.filter(Boolean);
    missed += current.length - good.length;
    if (!good.length) continue;
    const {image_embeds: e} = await model(await processor(good.map(g => g.image)));
    const d = e.dims[1];
    good.forEach(({p}, k) => {
      const raw = unit(e.data.slice(k * d, (k + 1) * d));
      out.push({p, raw, look: groups.map(g => g.map(([name, t]) => [dot(raw, t), name]).sort((a, b) => b[0] - a[0])[0][1])});
    });
    if (i % (BATCH * 40) === 0) console.log(`  ${out.length}/${products.length} photos, ${Math.round((Date.now() - start) / 1000)} s`);
  }
  console.log(`Photos analysées : ${out.length}, illisibles : ${missed}, ${Math.round((Date.now() - start) / 1000)} s`);
  return out;
}
