// Lê as páginas Filmes, Streaming, Leitura e Games no Notion e gera data.json.
// Uso: NOTION_TOKEN=secret_xxx node scripts/build-data.mjs
import { createRequire } from 'node:module';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { parsePage, SOURCES } = require('./parser.cjs');

import { enrichWithTmdb } from './tmdb.mjs';
import { enrichBooks, enrichGames, enrichGamesRawg, aplicarCapasManuaisJogos, aplicarResumosManuaisJogos } from './visuals.mjs';
import { espelharCapasJogos } from './espelhar-capas.mjs';
import { aplicarTraducoes, aplicarTraducoesSeries } from './traducoes.mjs';
import { atualizarPremiosHistoricos, traduz, atualizarPremiosLivrosJogos, traduzLJ } from './premios-historicos.mjs';
const TOKEN = process.env.NOTION_TOKEN;
const TMDB = process.env.TMDB_TOKEN;
const GBOOKS = process.env.GOOGLE_BOOKS_KEY;
const TW_ID = process.env.TWITCH_CLIENT_ID, TW_SECRET = process.env.TWITCH_CLIENT_SECRET;
const RAWG = process.env.RAWG_KEY;
if (!TOKEN && !TMDB && !GBOOKS && !TW_ID && !RAWG) { console.error('Defina ao menos um token (NOTION_TOKEN, TMDB_TOKEN, GOOGLE_BOOKS_KEY, TWITCH_CLIENT_ID).'); process.exit(1); }
const API = 'https://api.notion.com/v1';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function children(id) {
  const out = []; let cursor;
  do {
    const url = `${API}/blocks/${id}/children?page_size=100${cursor ? '&start_cursor=' + cursor : ''}`;
    let res;
    for (let tent = 0; tent < 4; tent++) {
      res = await fetch(url, { headers: { Authorization: `Bearer ${TOKEN}`, 'Notion-Version': '2022-06-28' } });
      if (res.status !== 429 && res.status < 500) break;
      await sleep(1500 * (tent + 1));
    }
    if (!res.ok) throw new Error(`Notion ${res.status} em ${id}: ${await res.text()}`);
    const j = await res.json();
    out.push(...j.results); cursor = j.has_more ? j.next_cursor : null;
    await sleep(350);
  } while (cursor);
  return out;
}

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function rich(arr = []) {
  return arr.map(t => {
    let s = esc(t.plain_text || '');
    if (t.annotations?.italic) s = `<i>${s}</i>`;
    if (t.annotations?.bold) s = `<b>${s}</b>`;
    if (t.annotations?.underline) s = `<u>${s}</u>`;
    return s;
  }).join('');
}
const plain = arr => (arr || []).map(t => t.plain_text).join('');

const CONTAINERS = new Set(['column_list', 'column', 'toggle', 'callout', 'synced_block', 'quote', 'bulleted_list_item', 'numbered_list_item']);
async function render(id, depth = 0) {
  const lines = [];
  for (const b of await children(id)) {
    const t = b.type;
    if (/^heading_[123]$/.test(t)) {
      lines.push('#'.repeat(+t.slice(-1)) + ' ' + plain(b[t].rich_text));
      if (b.has_children) lines.push(await render(b.id, depth + 1));
    } else if (t === 'paragraph') {
      const r = rich(b.paragraph.rich_text);
      if (r.includes('<u>')) lines.push(r);
    } else if (t === 'table') {
      const rows = await children(b.id);
      lines.push('<table header-row="true">');
      for (const row of rows) {
        if (row.type !== 'table_row') continue;
        lines.push('<tr>' + row.table_row.cells.map(c => `<td>${rich(c)}</td>`).join('') + '</tr>');
      }
      lines.push('</table>');
    } else if (CONTAINERS.has(t) && b.has_children && depth < 4) {
      lines.push(await render(b.id, depth + 1));
    }
  }
  return lines.join('\n');
}

const previous = existsSync('data.json') ? JSON.parse(readFileSync('data.json', 'utf8')) : { sources: {} };
const out = { generatedAt: new Date().toISOString(), sources: {} };
let failures = 0;
for (const src of SOURCES) {
  if (!TOKEN) { if (previous.sources?.[src.key]) out.sources[src.key] = previous.sources[src.key]; continue; }
  try {
    const text = await render(src.id);
    const items = parsePage(src, text, 'https://www.notion.so/' + src.id);
    if (!items.length) throw new Error('nenhuma tabela reconhecida');
    out.sources[src.key] = { items };
    console.log(`${src.label}: ${items.length} títulos`);
  } catch (e) {
    failures++;
    console.error(`${src.label}: ${e.message} — mantendo a cópia anterior`);
    if (previous.sources?.[src.key]) out.sources[src.key] = previous.sources[src.key];
  }
}
if (TMDB) {
  try { await enrichWithTmdb(out.sources, TMDB, previous.sources || {}); }
  catch (e) { console.error('TMDB: ' + e.message + ' — seguindo sem onde assistir'); }
}
if (out.sources.leitura?.items) {
  try { await enrichBooks(out.sources.leitura.items, previous.sources?.leitura?.items, GBOOKS); }
  catch (e) { console.error('Livros: ' + e.message); }
}
if (RAWG && out.sources.games?.items) {
  try { await enrichGamesRawg(out.sources.games.items, previous.sources?.games?.items, RAWG); }
  catch (e) { console.error('RAWG: ' + e.message); }
} else if (TW_ID && TW_SECRET && out.sources.games?.items) {
  try { await enrichGames(out.sources.games.items, previous.sources?.games?.items, TW_ID, TW_SECRET); }
  catch (e) { console.error('Jogos: ' + e.message); }
}
aplicarCapasManuaisJogos(out.sources.games?.items);
try { await espelharCapasJogos(out.sources.games?.items); } catch (e) { console.error('Espelhar capas: ' + e.message); }
aplicarTraducoes(out.sources.games?.items);
aplicarResumosManuaisJogos(out.sources.games?.items);
aplicarTraducoesSeries(out.sources.streaming?.items);
// Data em que cada título apareceu pela primeira vez no catálogo (botão "Recém-adicionados").
// Os títulos da carga inicial (23/11/2026) não ganham data, para não aparecerem todos como novos.
{
  const ADIC = 'scripts/adicionados.json';
  const adic = existsSync(ADIC) ? JSON.parse(readFileSync(ADIC, 'utf8')) : { _base: {}, itens: {} };
  const agora = new Date().toISOString();
  for (const [k, s] of Object.entries(out.sources)) {
    if (!adic._base[k]) adic._base[k] = agora;
    for (const it of s.items || []) {
      const key = k + '|' + it.title;
      if (!adic.itens[key]) adic.itens[key] = agora;
      if (adic.itens[key] > adic._base[k]) it.addedAt = adic.itens[key]; else delete it.addedAt;
    }
  }
  if (TOKEN) writeFileSync(ADIC, JSON.stringify(adic));
}
// Indicações e prêmios da temporada (seção "Premiações", mantida até o Oscar).
{
  const PREM = 'scripts/premiacoes.json';
  const prem = existsSync(PREM) ? JSON.parse(readFileSync(PREM, 'utf8')).itens || {} : {};
  for (const [k, s] of Object.entries(out.sources)) for (const it of s.items || []) {
    const p = prem[k + '|' + it.title];
    if (p && p.length) it.premios = p; else delete it.premios;
  }
}
// Prêmios já conquistados (histórico via Wikidata). Os da temporada atual (2026 em diante) ficam só em "Premiações".
{
  let hist = existsSync('scripts/premios-historicos.json') ? JSON.parse(readFileSync('scripts/premios-historicos.json', 'utf8')) : null;
  if (TOKEN) { try { hist = await atualizarPremiosHistoricos(out.sources); } catch (e) { console.error('Prêmios históricos: ' + e.message); } }
  for (const k of ['filmes', 'streaming']) for (const it of out.sources[k]?.items || []) {
    const L = (hist?.itens?.[it.tmdb?.type + ':' + it.tmdb?.id] || []).filter(e => !e.ano || e.ano < 2026)
      .map(e => { const t = e.rot ? traduz(e.rot) : null; const o = { premio: t?.premio || e.premio, cat: t?.cat || e.cat }; if (e.ano) o.ano = e.ano; if (e.pessoa) o.pessoa = e.pessoa; return o; });
    if (L.length) it.premiosHist = L; else delete it.premiosHist;
  }
}
// Prêmios conquistados por livros e jogos (Wikidata, casando título + autor/ano) + ajustes manuais.
{
  const MANUAIS = existsSync('scripts/premios-manuais.json') ? JSON.parse(readFileSync('scripts/premios-manuais.json', 'utf8')) : {};
  let lj = existsSync('scripts/premios-livros-jogos.json') ? JSON.parse(readFileSync('scripts/premios-livros-jogos.json', 'utf8')) : null;
  if (TOKEN) { try { lj = await atualizarPremiosLivrosJogos(out.sources); } catch (e) { console.error('Prêmios livros/jogos: ' + e.message); } }
  for (const k of ['leitura', 'games']) for (const it of out.sources[k]?.items || []) {
    const L = [];
    for (const e of (lj?.itens?.[k + '|' + it.title] || []).concat(MANUAIS[k + '|' + it.title] || [])) {
      const t = e.rot ? traduzLJ(e.rot) : e; if (!t?.premio) continue;
      const o = { premio: t.premio, cat: t.cat || 'Vencedor' }; if (e.ano) o.ano = e.ano;
      if (!L.some(x => x.premio === o.premio && x.cat === o.cat && x.ano === o.ano)) L.push(o);
    }
    if (L.length) it.premiosHist = L; else delete it.premiosHist;
  }
}
if (!TOKEN) out.generatedAt = previous.generatedAt || out.generatedAt;
writeFileSync('data.json', JSON.stringify(out));
if (TOKEN && failures === SOURCES.length) process.exit(1);
