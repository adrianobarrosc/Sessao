// Prêmios já conquistados por filmes e séries do catálogo (Oscar, Globo de Ouro, BAFTA, Emmy,
// Cannes, Veneza, Berlim, SAG, Critics' Choice, Spirit, Gotham, César, Goya, Peabody).
// Fonte: Wikidata (consulta SPARQL pelo ID do TMDB). Inclui prêmios dados a pessoas "pelo trabalho" no título.
// Resultado guardado em scripts/premios-historicos.json; só consulta títulos novos, e refaz tudo a cada 30 dias.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const ARQ = 'scripts/premios-historicos.json';
const ENDPOINT = 'https://query.wikidata.org/sparql';
const UA = 'SessaoCatalogo/1.0 (https://github.com/adrianobarrosc/Sessao)';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const PREMIOS = [
  [/^Academy Award for (.+)$/, 'Oscar'],
  [/^Academy Honorary Award$/, 'Oscar', 'Oscar Honorário'],
  [/^Golden Globe Award for (.+)$/, 'Globo de Ouro'],
  [/^Golden Globe Cecil B\. DeMille Award$/, 'Globo de Ouro', 'Prêmio Cecil B. DeMille'],
  [/^(?:BAFTA|British Academy (?:Film|Television)) Award for (.+)$/, 'BAFTA'],
  [/^Primetime Emmy Award for (.+)$/, 'Emmy'],
  [/^International Emmy Award for (.+)$/, 'Emmy Internacional'],
  [/^Screen Actors Guild Award for (.+)$/, 'SAG Awards'],
  [/^Actor Award for (.+)$/, 'SAG Awards'],
  [/^Critics' Choice (?:Movie|Television|Documentary|Super) Awards? for (.+)$/, "Critics' Choice"],
  [/^Independent Spirit Award for (.+)$/, 'Independent Spirit'],
  [/^Gotham (?:Independent Film |)Awards? for (.+)$/, 'Gotham Awards'],
  [/^César Award for (.+)$/, 'César'],
  [/^Goya Award for (.+)$/, 'Goya'],
  [/^Peabody Award$/, 'Peabody', 'Prêmio Peabody'],
  [/^Palme d'Or$/, 'Festival de Cannes', "Palma de Ouro"],
  [/^Grand Prix \(Cannes Film Festival\)$/, 'Festival de Cannes', 'Grande Prêmio do Júri'],
  [/^Jury Prize \(Cannes Film Festival\)$/, 'Festival de Cannes', 'Prêmio do Júri'],
  [/^Cannes Film Festival Award for (.+)$/, 'Festival de Cannes'],
  [/^Caméra d'Or$/, 'Festival de Cannes', 'Câmera de Ouro'],
  [/^Golden Lion$/, 'Festival de Veneza', 'Leão de Ouro'],
  [/^Silver Lion(?: for (.+))?$/, 'Festival de Veneza', 'Leão de Prata'],
  [/^Grand Jury Prize \(Venice Film Festival\)$/, 'Festival de Veneza', 'Grande Prêmio do Júri'],
  [/^Volpi Cup for (.+)$/, 'Festival de Veneza', 'Copa Volpi'],
  [/^Golden Bear$/, 'Festival de Berlim', 'Urso de Ouro'],
  [/^Silver Bear(?: for)? ?(.*)$/, 'Festival de Berlim', 'Urso de Prata'],
];

// Tradução das categorias, da expressão mais longa para a mais curta.
const CAT = [
  ['Best Motion Picture – Musical or Comedy', 'Melhor Filme – Musical ou Comédia'],
  ['Best Motion Picture – Drama', 'Melhor Filme – Drama'],
  ['Best Motion Picture – Animated', 'Melhor Animação'],
  ['Best Motion Picture – Foreign Language', 'Melhor Filme em Língua Estrangeira'],
  ['Best Motion Picture – Non-English Language', 'Melhor Filme em Língua Não Inglesa'],
  ['Best Television Series – Musical or Comedy', 'Melhor Série – Musical ou Comédia'],
  ['Best Television Series – Drama', 'Melhor Série – Drama'],
  ['Best Television Limited Series or Motion Picture Made for Television', 'Melhor Minissérie ou Telefilme'],
  ['Best Miniseries or Television Film', 'Melhor Minissérie ou Telefilme'],
  ['Best International Feature Film', 'Melhor Filme Internacional'],
  ['Best Foreign Language Film', 'Melhor Filme Estrangeiro'],
  ['Best Film Not in the English Language', 'Melhor Filme em Língua Não Inglesa'],
  ['Best Documentary Feature Film', 'Melhor Documentário'],
  ['Best Documentary Feature', 'Melhor Documentário'],
  ['Best Animated Feature', 'Melhor Animação'],
  ['Best Animated Film', 'Melhor Animação'],
  ['Best Picture', 'Melhor Filme'],
  ['Best Film', 'Melhor Filme'],
  ['Best Feature', 'Melhor Filme'],
  ['Best First Feature', 'Melhor Filme de Estreia'],
  ['Best British Film', 'Melhor Filme Britânico'],
  ['Outstanding British Film', 'Melhor Filme Britânico'],
  ['Best Director', 'Melhor Direção'],
  ['Best Directing', 'Melhor Direção'],
  ['Best Supporting Actress', 'Melhor Atriz Coadjuvante'],
  ['Best Supporting Actor', 'Melhor Ator Coadjuvante'],
  ['Best Actress', 'Melhor Atriz'],
  ['Best Actor', 'Melhor Ator'],
  ['Best Original Screenplay', 'Melhor Roteiro Original'],
  ['Best Adapted Screenplay', 'Melhor Roteiro Adaptado'],
  ['Best Screenplay', 'Melhor Roteiro'],
  ['Best Writing', 'Melhor Roteiro'],
  ['Best Cinematography', 'Melhor Fotografia'],
  ['Best Film Editing', 'Melhor Montagem'],
  ['Best Editing', 'Melhor Montagem'],
  ['Best Production Design', 'Melhor Direção de Arte'],
  ['Best Art Direction', 'Melhor Direção de Arte'],
  ['Best Costume Design', 'Melhor Figurino'],
  ['Best Makeup and Hairstyling', 'Melhor Maquiagem e Penteados'],
  ['Best Makeup and Hair', 'Melhor Maquiagem e Cabelo'],
  ['Best Makeup', 'Melhor Maquiagem'],
  ['Best Visual Effects', 'Melhores Efeitos Visuais'],
  ['Best Special Visual Effects', 'Melhores Efeitos Visuais'],
  ['Best Sound Editing', 'Melhor Edição de Som'],
  ['Best Sound Mixing', 'Melhor Mixagem de Som'],
  ['Best Sound', 'Melhor Som'],
  ['Best Original Score', 'Melhor Trilha Sonora'],
  ['Best Original Music', 'Melhor Trilha Sonora'],
  ['Best Film Music', 'Melhor Trilha Sonora'],
  ['Best Original Song', 'Melhor Canção Original'],
  ['Best Song', 'Melhor Canção'],
  ['Best Score', 'Melhor Trilha Sonora'],
  ['Best Casting', 'Melhor Elenco'],
  ['Best Ensemble', 'Melhor Elenco'],
  ['Best Acting Ensemble', 'Melhor Elenco'],
  ['Outstanding Performance by a Cast in a Motion Picture', 'Melhor Elenco em Filme'],
  ['Outstanding Performance by an Ensemble in a Drama Series', 'Melhor Elenco em Série Dramática'],
  ['Outstanding Performance by an Ensemble in a Comedy Series', 'Melhor Elenco em Série de Comédia'],
  ['Outstanding Performance by a Male Actor in a Leading Role', 'Melhor Ator'],
  ['Outstanding Performance by a Female Actor in a Leading Role', 'Melhor Atriz'],
  ['Outstanding Performance by a Male Actor in a Supporting Role', 'Melhor Ator Coadjuvante'],
  ['Outstanding Performance by a Female Actor in a Supporting Role', 'Melhor Atriz Coadjuvante'],
  ['Outstanding Drama Series', 'Melhor Série Dramática'],
  ['Outstanding Comedy Series', 'Melhor Série de Comédia'],
  ['Outstanding Limited or Anthology Series', 'Melhor Minissérie ou Antologia'],
  ['Outstanding Limited Series', 'Melhor Minissérie'],
  ['Outstanding Miniseries', 'Melhor Minissérie'],
  ['Outstanding Television Movie', 'Melhor Telefilme'],
  ['Outstanding Animated Program', 'Melhor Programa de Animação'],
  ['Outstanding Lead Actor', 'Melhor Ator'],
  ['Outstanding Lead Actress', 'Melhor Atriz'],
  ['Outstanding Supporting Actor', 'Melhor Ator Coadjuvante'],
  ['Outstanding Supporting Actress', 'Melhor Atriz Coadjuvante'],
  ['Outstanding Guest Actor', 'Melhor Ator Convidado'],
  ['Outstanding Guest Actress', 'Melhor Atriz Convidada'],
  ['Outstanding Directing', 'Melhor Direção'],
  ['Outstanding Writing', 'Melhor Roteiro'],
  ['Outstanding Casting', 'Melhor Elenco (seleção)'],
  ['Outstanding Cinematography', 'Melhor Fotografia'],
  ['Outstanding Picture Editing', 'Melhor Montagem'],
  ['Outstanding Single-Camera Picture Editing', 'Melhor Montagem (câmera única)'],
  ['Outstanding Production Design', 'Melhor Direção de Arte'],
  ['Outstanding Costumes', 'Melhor Figurino'],
  ['Outstanding Period Costumes', 'Melhor Figurino de Época'],
  ['Outstanding Fantasy/Sci-Fi Costumes', 'Melhor Figurino de Fantasia/Ficção'],
  ['Outstanding Special Visual Effects', 'Melhores Efeitos Visuais'],
  ['Outstanding Sound Editing', 'Melhor Edição de Som'],
  ['Outstanding Sound Mixing', 'Melhor Mixagem de Som'],
  ['Outstanding Main Title Design', 'Melhor Abertura'],
  ['Outstanding Music Composition', 'Melhor Trilha Sonora'],
  ['Outstanding Original Main Title Theme Music', 'Melhor Tema de Abertura'],
  ['Outstanding Stunt Coordination', 'Melhor Coordenação de Dublês'],
  ['Outstanding Makeup', 'Melhor Maquiagem'],
  ['Outstanding Hairstyling', 'Melhor Penteado'],
  ['Outstanding Prosthetic Makeup', 'Melhor Maquiagem Prostética'],
  ['Outstanding Contemporary Costumes', 'Melhor Figurino Contemporâneo'],
  [' in a Leading Role', ''],
  [' in a Supporting Role', ' Coadjuvante'],
  [' in a Drama Series', ' em Série Dramática'],
  [' in a Comedy Series', ' em Série de Comédia'],
  [' in a Limited or Anthology Series or Movie', ' em Minissérie ou Telefilme'],
  [' in a Limited Series or Movie', ' em Minissérie ou Telefilme'],
  [' in a Miniseries or Movie', ' em Minissérie ou Telefilme'],
  [' in a Miniseries or a Movie', ' em Minissérie ou Telefilme'],
  [' in a Motion Picture – Musical or Comedy', ' em Filme Musical ou Comédia'],
  [' in a Motion Picture – Drama', ' em Filme de Drama'],
  [' in a Motion Picture', ' em Filme'],
  [' in a Television Series – Musical or Comedy', ' em Série Musical ou Comédia'],
  [' in a Television Series – Drama', ' em Série Dramática'],
  [' in a Series, Miniseries or Television Film', ' em Série, Minissérie ou Telefilme'],
  [' – Motion Picture Drama', ' – Filme de Drama'],
  [' – Motion Picture Musical or Comedy', ' – Filme Musical ou Comédia'],
  [' – Motion Picture Comedy or Musical', ' – Filme Musical ou Comédia'],
  [' – Television Series Drama', ' – Série Dramática'],
  [' – Television Series Musical or Comedy', ' – Série Musical ou Comédia'],
  [' – Miniseries or Television Film', ' – Minissérie ou Telefilme'],
  [' – Limited or Anthology Series or Television Film', ' – Minissérie ou Telefilme'],
  [' – Motion Picture', ' em Filme'],
  [' – Television Series', ' em Série'],
  [' for a Drama Series', ' em Série Dramática'],
  [' for a Comedy Series', ' em Série de Comédia'],
  [' for a Limited or Anthology Series or Movie', ' em Minissérie ou Telefilme'],
  [' for a Limited Series, Movie, or Dramatic Special', ' em Minissérie ou Telefilme'],
  [' for a Miniseries, Movie or a Dramatic Special', ' em Minissérie ou Telefilme'],
  [' for a Single-Camera Series', ' em Série de Câmera Única'],
  [' for a Multi-Camera Series', ' em Série Multicâmera'],
  [' for a Narrative Program', ' em Programa de Ficção'],
  [' for a Limited Series or Movie', ' em Minissérie ou Telefilme'],
  [' for a Limited or Anthology Series', ' em Minissérie ou Antologia'],
  ['(One Hour)', '(1 hora)'],
  ['(Half-Hour)', '(meia hora)'],
  [' for a Series', ' em Série'],
  ['Art Direction', 'Direção de Arte'],
  [' for a Period Series, Miniseries or a Movie', ' em Série de Época, Minissérie ou Telefilme'],
  [' for a Miniseries or Movie', ' em Minissérie ou Telefilme'],
  [' for a Miniseries, Movie, or a Special', ' em Minissérie, Telefilme ou Especial'],
  [' for a Series, Limited Series, Movie or a Special', ' em Série, Minissérie, Telefilme ou Especial'],
  [' em Série, Limited Series, Movie or a Special', ' em Série, Minissérie, Telefilme ou Especial'],
  [' – Series, Miniseries or Television Film', ' em Série, Minissérie ou Telefilme'],
  [' in a Series/Musical-Comedy or Drama', ' em Série'],
  [' in a Série/Musical-Comedy or Drama', ' em Série'],
  ['Limited or Anthology Series or Television Film', 'Minissérie, Antologia ou Telefilme'],
  [' in a New Scripted Series', ' em Nova Série'],
  ['Performance by a Stunt Ensemble in a Motion Picture', 'Elenco de Dublês em Filme'],
  ['Performance by a Stunt Ensemble in a Television Series', 'Elenco de Dublês em Série'],
  ['Most Exciting New Series', 'Série Nova Mais Empolgante'],
  [' Television Series', ' Série'],
  ['Best Television Series', 'Melhor Série'],
  ['Best Drama Series', 'Melhor Série Dramática'],
  ['Best Comedy Series', 'Melhor Série de Comédia'],
  ['Best Limited Series', 'Melhor Minissérie'],
  ['Best Male Lead', 'Melhor Ator'],
  ['Best Female Lead', 'Melhor Atriz'],
  ['Best Lead Performance', 'Melhor Atuação Principal'],
  ['Best Supporting Performance', 'Melhor Atuação Coadjuvante'],
  ['Best Male Supporting', 'Melhor Ator Coadjuvante'],
  ['Best Female Supporting', 'Melhor Atriz Coadjuvante'],
  [' in a Série/Musical-Comedy or Drama', ' em Série'],
  ['Best drama series', 'Melhor Série Dramática'],
  ['Best ', 'Melhor '],
  ['Outstanding ', 'Melhor '],
];
function traduz(rotulo) {
  for (const [re, premio, fixo] of PREMIOS) {
    const m = rotulo.match(re);
    if (!m) continue;
    let cat = fixo || '';
    const resto = m[1];
    if (resto) {
      let c = resto;
      for (const [a, b] of CAT) c = c.split(a).join(b);
      c = c.replace(/^the /i, '').trim();
      cat = fixo ? `${fixo} – ${c}` : c;
    }
    return { premio, cat: cat.charAt(0).toUpperCase() + cat.slice(1) };
  }
  return null;
}

async function sparql(query) {
  for (let t = 0; t < 4; t++) {
    const r = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'query=' + encodeURIComponent(query),
    });
    if (r.ok) return (await r.json()).results.bindings;
    if (r.status === 429 || r.status >= 500) { await sleep(5000 * (t + 1)); continue; }
    throw new Error('Wikidata ' + r.status);
  }
  throw new Error('Wikidata indisponível');
}

const PROP = { movie: 'P4947', tv: 'P4983' };

async function consultar(kind, ids) {
  const vals = ids.map(id => `"${id}"`).join(' ');
  const p = PROP[kind];
  const proprio = `SELECT ?tmdb ?awardLabel ?date WHERE {
    VALUES ?tmdb { ${vals} } ?item wdt:${p} ?tmdb .
    ?item p:P166 ?st . ?st ps:P166 ?award . OPTIONAL { ?st pq:P585 ?date }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }`;
  const pessoas = `SELECT ?tmdb ?awardLabel ?date ?personLabel WHERE {
    VALUES ?tmdb { ${vals} } ?item wdt:${p} ?tmdb .
    ?st pq:P1686 ?item . ?person p:P166 ?st . ?st ps:P166 ?award . OPTIONAL { ?st pq:P585 ?date }
    FILTER(?person != ?item)
    SERVICE wikibase:label { bd:serviceParam wikibase:language "pt-br,pt,en". } }`;
  const linhas = [...await sparql(proprio)];
  await sleep(1200);
  linhas.push(...await sparql(pessoas));
  const out = {};
  for (const b of linhas) {
    const tr = traduz(b.awardLabel?.value || '');
    if (!tr) continue;
    const e = { premio: tr.premio, cat: tr.cat, rot: b.awardLabel.value };
    const ano = b.date?.value ? Number(b.date.value.slice(0, 4)) : null;
    if (ano) e.ano = ano;
    if (b.personLabel?.value && !/^Q\d+$/.test(b.personLabel.value)) e.pessoa = b.personLabel.value;
    const k = kind + ':' + b.tmdb.value;
    const L = (out[k] ||= []);
    if (!L.some(x => x.rot === e.rot && x.ano === e.ano && x.pessoa === e.pessoa)) L.push(e);
  }
  return out;
}

export { traduz };
export async function atualizarPremiosHistoricos(sources) {
  const cache = existsSync(ARQ) ? JSON.parse(readFileSync(ARQ, 'utf8')) : { gerado: null, consultados: [], itens: {} };
  const semRotulo = Object.values(cache.itens || {}).some(L => L.some(e => !e.rot));
  const velho = semRotulo || !cache.gerado || Date.now() - Date.parse(cache.gerado) > 30 * 864e5;
  const todos = new Set();
  for (const k of ['filmes', 'streaming']) for (const it of sources[k]?.items || []) {
    const t = it.tmdb; if (t?.id && PROP[t.type]) todos.add(t.type + ':' + t.id);
  }
  const ja = new Set(velho ? [] : cache.consultados);
  const faltam = [...todos].filter(k => !ja.has(k));
  if (!faltam.length) return cache;
  const novos = velho ? {} : { ...cache.itens };
  const feitos = velho ? [] : [...cache.consultados];
  for (const kind of ['movie', 'tv']) {
    const ids = faltam.filter(k => k.startsWith(kind + ':')).map(k => k.split(':')[1]);
    for (let i = 0; i < ids.length; i += 50) {
      const lote = ids.slice(i, i + 50);
      try {
        Object.assign(novos, await consultar(kind, lote));
        feitos.push(...lote.map(id => kind + ':' + id));
      } catch (e) { console.error('Prêmios (Wikidata): ' + e.message); }
      await sleep(1200);
    }
  }
  for (const L of Object.values(novos)) L.sort((a, b) => (b.ano || 0) - (a.ano || 0));
  const res = { gerado: velho ? new Date().toISOString() : cache.gerado, consultados: feitos, itens: novos };
  writeFileSync(ARQ, JSON.stringify(res));
  return res;
}
