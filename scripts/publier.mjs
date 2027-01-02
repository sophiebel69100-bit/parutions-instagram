// Publication automatique des parutions Instagram (exécuté par GitHub Actions)
import fs from 'node:fs';

const TOKEN = process.env.IG_TOKEN;
const PROG = process.env.PROG || 'programmation.json';
const ATTENDUS = (process.env.COMPTE || 'sophie.b.hypnose.coupedefeu,sophiebel.neuropraticienne').split(',');
const BASE = 'https://sophiebel69100-bit.github.io/parutions-instagram/';
const GRAPH = 'https://graph.instagram.com/v22.0';
const FENETRE_HEURES = 12;
const MAX_ESSAIS = 3;
const ETAT = process.env.ETAT || 'etat.json';

if (!TOKEN) { console.log('Pas de token IG_TOKEN : rien à faire'); process.exit(0); }
const etat = JSON.parse(fs.readFileSync(ETAT, 'utf8'));
etat.published ||= {}; etat.essais ||= {};
const debut = Date.parse(etat.debut || '2099-01-01T00:00:00Z');
const sauver = () => fs.writeFileSync(ETAT, JSON.stringify(etat, null, 1));

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(method, path, params = {}) {
  const u = new URL(GRAPH + path);
  const body = new URLSearchParams({ ...params, access_token: TOKEN });
  let res;
  if (method === 'GET') { body.forEach((v, k) => u.searchParams.set(k, v)); res = await fetch(u); }
  else res = await fetch(u, { method, body });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.error) throw new Error(`${res.status} ${JSON.stringify(j.error || j).slice(0, 500)}`);
  return j;
}
async function attendrePret(id) {
  for (let i = 0; i < 60; i++) {
    const r = await api('GET', '/' + id, { fields: 'status_code' });
    if (!r.status_code || r.status_code === 'FINISHED') return;
    if (r.status_code === 'ERROR' || r.status_code === 'EXPIRED') throw new Error('Traitement Instagram : ' + r.status_code);
    await sleep(6000);
  }
  throw new Error('Vidéo trop longue à traiter par Instagram');
}

// Prolonge la validité du token une fois par semaine
if (Date.now() - Date.parse(etat.refreshedAt || 0) > 7 * 24 * 3600e3) {
  try {
    const r = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${TOKEN}`).then(r => r.json());
    if (r.expires_in) { etat.refreshedAt = new Date().toISOString(); etat.tokenValideJusquA = new Date(Date.now() + r.expires_in * 1000).toISOString(); }
  } catch (e) { console.log('Renouvellement du token impossible pour l’instant'); }
}

const me = await api('GET', '/me', { fields: 'user_id,username,followers_count' });
console.log('Compte', me.username, me.followers_count ?? '?', 'abonnés');
if (!ATTENDUS.includes(me.username)) { console.log(`Mauvais compte : ${me.username} au lieu de ${ATTENDUS.join(' ou ')}, rien n'est publié`); process.exit(0); }
const IG = '/' + (me.user_id || me.id);
const prog = await fetch(BASE + PROG + '?t=' + Date.now()).then(r => r.json());
const url = f => BASE + f;
const estVideo = f => /\.mp4$/i.test(f);
const maintenant = Date.now();

for (const p of prog.parutions || []) {
  if (process.env.VALIDATION === '1' && p.valide !== true) continue; // en attente de validation par Sophie
  if (etat.published[p.id]) continue;
  const t = Date.parse(p.date);
  // Reels d'essai : Instagram les autorise à partir de 200 abonnés ; on attend jusqu'à 7 jours
  const fenetre = p.essai ? 7 * 24 : FENETRE_HEURES;
  if (isNaN(t) || t < debut || t > maintenant || maintenant - t > fenetre * 3600e3) continue;
  if (p.essai && typeof me.followers_count === 'number' && me.followers_count < 200) { console.log('EN ATTENTE (moins de 200 abonnés)', p.id); continue; }
  if ((etat.essais[p.id] || 0) >= MAX_ESSAIS) continue;
  etat.essais[p.id] = (etat.essais[p.id] || 0) + 1;
  sauver();
  try {
    const legende = p.legende || '';
    let c;
    if (p.type === 'carrousel') {
      const enfants = [];
      for (const f of p.medias) {
        const k = await api('POST', IG + '/media', estVideo(f)
          ? { media_type: 'VIDEO', video_url: url(f), is_carousel_item: 'true' }
          : { image_url: url(f), is_carousel_item: 'true' });
        await attendrePret(k.id);
        enfants.push(k.id);
      }
      c = await api('POST', IG + '/media', { media_type: 'CAROUSEL', children: enfants.join(','), caption: legende });
    } else if (p.type === 'post') {
      c = await api('POST', IG + '/media', { image_url: url(p.medias[0]), caption: legende });
    } else if (p.type === 'reel') {
      const q = { media_type: 'REELS', video_url: url(p.medias[0]), caption: legende, share_to_feed: p.grille === false ? 'false' : 'true' };
      if (p.couverture) q.cover_url = url(p.couverture);
      if (p.essai) q.trial_params = JSON.stringify({ graduation_strategy: p.essai === 'manuel' ? 'MANUAL' : 'SS_PERFORMANCE' });
      if (Array.isArray(p.identifier) && p.identifier.length) {
        q.user_tags = JSON.stringify(p.identifier.map(u => ({ username: u })));
        try { c = await api('POST', IG + '/media', q); }
        catch (e) { console.log('IDENTIFICATION REFUSÉE, publication sans', p.id, String(e.message || e)); delete q.user_tags; c = await api('POST', IG + '/media', q); }
      } else c = await api('POST', IG + '/media', q);
    } else if (p.type === 'story') {
      const f = p.medias[0];
      c = await api('POST', IG + '/media', estVideo(f) ? { media_type: 'STORIES', video_url: url(f) } : { media_type: 'STORIES', image_url: url(f) });
    } else throw new Error('Type inconnu : ' + p.type);
    await attendrePret(c.id);
    const pub = await api('POST', IG + '/media_publish', { creation_id: c.id });
    etat.published[p.id] = new Date().toISOString();
    (etat.ids ||= {})[p.id] = pub.id;
    console.log('PUBLIÉ', p.id, pub.id);
  } catch (e) {
    console.log('ERREUR', p.id, `essai ${etat.essais[p.id]}/${MAX_ESSAIS}`, String(e.message || e));
  }
  sauver();
}
sauver();
console.log('Terminé', new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }));

// Statistiques des reels d'essai (vues, temps de visionnage, partages…) pendant 7 jours
for (const p of prog.parutions || []) {
  const id = (etat.ids || {})[p.id];
  if (!p.essai || !id || Date.now() - Date.parse(etat.published[p.id]) > 7 * 24 * 3600e3) continue;
  if (Date.now() - Date.parse(((etat.stats || {})[p.id] || {}).maj || 0) < 3 * 3600e3) continue; // toutes les 3 h
  try {
    const r = await api('GET', '/' + id + '/insights', { metric: 'views,reach,likes,comments,shares,saved,ig_reels_avg_watch_time' });
    const st = { maj: new Date().toISOString() };
    for (const m of r.data || []) st[m.name] = (m.values && m.values[0] ? m.values[0].value : m.total_value?.value);
    try {
      const r2 = await api('GET', '/' + id + '/insights', { metric: 'profile_visits,follows' });
      for (const m of r2.data || []) st[m.name] = (m.values && m.values[0] ? m.values[0].value : m.total_value?.value);
    } catch (e) { st.profil = 'indisponible'; }
    (etat.stats ||= {})[p.id] = st;
  } catch (e) { console.log('Statistiques indisponibles', p.id, String(e.message || e).slice(0, 200)); }
}
sauver();
