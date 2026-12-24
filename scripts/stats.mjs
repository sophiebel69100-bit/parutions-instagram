// Bilan des statistiques Instagram (lecture seule). Écrit un JSON et un résumé Markdown.
import fs from 'node:fs';
const TOKEN = process.env.IG_TOKEN; const NOM = process.env.NOM || 'compte'; const JOURS = +(process.env.JOURS || 14);
const GRAPH = 'https://graph.instagram.com/v22.0';
if (!TOKEN) { console.log('Pas de token'); process.exit(0); }
async function get(path, params = {}) {
  const u = new URL(GRAPH + path); for (const [k, v] of Object.entries({ ...params, access_token: TOKEN })) u.searchParams.set(k, v);
  const r = await fetch(u); const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(JSON.stringify(j.error || j).slice(0, 300)); return j;
}
async function insights(id, type) {
  const sets = type === 'STORY' ? ['reach,views,replies,navigation', 'reach,replies'] : ['reach,views,saved,shares,total_interactions', 'reach,saved,shares,total_interactions', 'reach,saved'];
  for (const m of sets) { try { const r = await get('/' + id + '/insights', { metric: m }); const o = {}; for (const x of r.data) o[x.name] = x.values?.[0]?.value ?? x.total_value?.value; return o; } catch (e) { } }
  return {};
}
const me = await get('/me', { fields: 'username,followers_count,media_count' });
const depuis = Date.now() - JOURS * 864e5; const posts = [];
let page = await get('/me/media', { fields: 'id,caption,media_type,media_product_type,timestamp,permalink,like_count,comments_count', limit: 50 });
outer: while (page) { for (const p of page.data) { if (Date.parse(p.timestamp) < depuis) break outer; posts.push(p); } page = page.paging?.next ? await (await fetch(page.paging.next)).json() : null; }
for (const p of posts) Object.assign(p, await insights(p.id, p.media_product_type));
let stories = []; try { stories = (await get('/me/stories', { fields: 'id,timestamp,media_type,permalink' })).data; for (const s of stories) Object.assign(s, await insights(s.id, 'STORY')); } catch (e) { }
const score = p => (p.saved || 0) * 3 + (p.shares || 0) * 4 + (p.comments_count || 0) * 2 + (p.like_count || 0) + (p.reach || 0) / 20;
posts.forEach(p => p.score = Math.round(score(p)));
const res = { compte: me.username, abonnes: me.followers_count, date: new Date().toISOString(), jours: JOURS, publications: posts, stories };
fs.mkdirSync('bilan', { recursive: true }); fs.writeFileSync(`bilan/${NOM}.json`, JSON.stringify(res, null, 1));
const t = s => (s || '').split('\n')[0].slice(0, 60);
const tri = [...posts].sort((a, b) => b.score - a.score);
let md = `## ${me.username} · ${me.followers_count} abonnés · ${posts.length} publications sur ${JOURS} jours\n\n| Date | Type | Début | Portée | Vues | J'aime | Comm. | Enreg. | Partages |\n|---|---|---|---|---|---|---|---|---|\n`;
for (const p of tri) md += `| ${p.timestamp.slice(0, 10)} | ${p.media_product_type}/${p.media_type} | ${t(p.caption)} | ${p.reach ?? ''} | ${p.views ?? ''} | ${p.like_count ?? ''} | ${p.comments_count ?? ''} | ${p.saved ?? ''} | ${p.shares ?? ''} |\n`;
if (stories.length) { md += `\nStories en ligne : ${stories.length} · portée moyenne ${Math.round(stories.reduce((a, s) => a + (s.reach || 0), 0) / stories.length)}\n`; }
fs.writeFileSync(`bilan/${NOM}.md`, md); console.log(md);
