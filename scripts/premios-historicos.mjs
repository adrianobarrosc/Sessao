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
  for (let t = 0; t < 3; t++) {
    let r;
    try { r = await fetch(ENDPOINT, {
      signal: AbortSignal.timeout(75000),
      method: 'POST',
      headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'query=' + encodeURIComponent(query),
    }); } catch (e) { await sleep(5000); continue; }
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

// ---------------- Livros e jogos ----------------
// Sem ID externo confiável: casa pelo título (rótulo em pt/pt-br/en) e confere autor (livros) ou ano de lançamento (jogos).
const PREMIOS_LJ = [
  [/^Hugo Award for (.+)$/, 'Prêmio Hugo'],
  [/^Nebula Award for (.+)$/, 'Prêmio Nebula'],
  [/^Locus Award for (.+)$/, 'Prêmio Locus'],
  [/^World Fantasy Award(?: for |[ —–-]+)(.+)$/, 'World Fantasy Award'],
  [/^British Fantasy Award for (.+)$/, 'British Fantasy Award'],
  [/^Mythopoeic (?:Fantasy )?Award(?: for (.+))?$/, 'Mythopoeic Award'],
  [/^Bram Stoker Award for (.+)$/, 'Bram Stoker Award'],
  [/^Arthur C\. Clarke Award$/, 'Arthur C. Clarke Award', 'Melhor Romance de Ficção Científica'],
  [/^Philip K\. Dick Award$/, 'Philip K. Dick Award', 'Vencedor'],
  [/^Prometheus Award$/, 'Prometheus Award', 'Vencedor'],
  [/^Edgar Awards?(?: for (.+))?$/, 'Edgar Award'],
  [/^Pulitzer Prize for (.+)$/, 'Pulitzer'],
  [/^(?:Man )?Booker Prize$/, 'Booker Prize', 'Vencedor'],
  [/^(?:Man Booker |)International Booker Prize$/, 'International Booker Prize', 'Vencedor'],
  [/^National Book Award for (.+)$/, 'National Book Award'],
  [/^National Book Critics Circle Award(?: for (.+))?$/, 'National Book Critics Circle'],
  [/^Women's Prize for (.+)$/, "Women's Prize"],
  [/^(?:Costa|Whitbread) (?:Book )?Awards?(?: for (.+))?$/, 'Costa Book Awards'],
  [/^Goodreads Choice Awards?(?: for (.+))?$/, 'Goodreads Choice Awards'],
  [/^Prix Goncourt$/, 'Prix Goncourt', 'Vencedor'],
  [/^Prêmio Jabuti|^Jabuti (?:Prize|Award)/, 'Prêmio Jabuti'],
  [/^Premio Planeta/, 'Prêmio Planeta', 'Vencedor'],
  [/^Carnegie Medal/, 'Medalha Carnegie', 'Vencedor'],
  [/^Newbery Medal$/, 'Medalha Newbery', 'Vencedor'],
  [/^Eisner Award for (.+)$/, 'Eisner Award'],
  [/^Harvey Award for (.+)$/, 'Harvey Award'],
  [/^Kirkus Prize(?: for (.+))?$/, 'Kirkus Prize'],
  [/^Andrew Carnegie Medal for Excellence in (.+)$/, 'Andrew Carnegie Medal'],
  [/^Orwell Prize(?: for (.+))?$/, 'Orwell Prize'],
  [/^Baillie Gifford Prize/, 'Baillie Gifford Prize', 'Não Ficção'],
  [/^Samuel Johnson Prize/, 'Samuel Johnson Prize', 'Não Ficção'],
  [/^Royal Society (?:Science )?Book Prize|^Royal Society Insight Investment/, 'Royal Society Science Book Prize', 'Vencedor'],
  [/^Prix Femina/, 'Prix Femina', 'Vencedor'],
  [/^Ignotus Award/, 'Prêmio Ignotus', 'Vencedor'],
  [/^Seiun Award/, 'Prêmio Seiun', 'Vencedor'],
  [/^Gemmell (?:Legend )?Award/, 'Gemmell Award', 'Vencedor'],
  [/^Dagger Award|^CWA .*Dagger/, 'Dagger (CWA)', 'Vencedor'],
  [/^The Game Award for (.+)$/, 'The Game Awards'],
  [/^(?:BAFTA Games Award|British Academy Games Award) for (.+)$/, 'BAFTA Games'],
  [/^D\.I\.C\.E\. Award for (.+)$/, 'D.I.C.E. Awards'],
  [/^Golden Joystick Award(?:s)? for (.+)$/, 'Golden Joystick'],
  [/^Game Developers Choice Award for (.+)$/, 'GDC Awards'],
  [/^Spike Video Game Award for (.+)$/, 'Spike VGA'],
  [/^Japan Game Awards?(?:[ :–-]+(.+))?$/, 'Japan Game Awards'],
  [/^Independent Games Festival (?:Award|Grand Prize)(?: for (.+))?$/, 'IGF'],
  [/^Seumas McNally Grand Prize$/, 'IGF', 'Grande Prêmio Seumas McNally'],
  [/^Nebula Award for Game Writing$/, 'Prêmio Nebula', 'Melhor Roteiro de Jogo'],
];
const CAT_LJ = [
  ['Annual Work Category ', ''], ['Excellence Award', 'Prêmio de Excelência'], ['Grand Prize', 'Grande Prêmio'], [' Japanese Work Category', ' (obra japonesa)'],
  ['Best Game or Interactive Work', 'Melhor Jogo ou Obra Interativa'], ['Best Comics-Related Book', 'Melhor Livro sobre Quadrinhos'],
  ['Best History & Biography', 'Melhor História e Biografia'], ['Best Nonfiction', 'Melhor Não Ficção'], ['Best Science & Technology', 'Melhor Ciência e Tecnologia'],
  ['Best Game Direction', 'Melhor Direção de Jogo'], ['Best Narrative', 'Melhor Narrativa'],
  ['Best Art Direction', 'Melhor Direção de Arte'], ['Best Score and Music', 'Melhor Trilha e Música'], ['Best Score/Music', 'Melhor Trilha e Música'],
  ['Best Audio Design', 'Melhor Design de Áudio'], ['Best Performance', 'Melhor Atuação'], ['Best Independent Game', 'Melhor Jogo Independente'],
  ['Best Debut Indie Game', 'Melhor Estreia Independente'], ['Best Action/Adventure Game', 'Melhor Jogo de Ação e Aventura'], ['Best Action Game', 'Melhor Jogo de Ação'],
  ['Best Role Playing Game', 'Melhor RPG'], ['Best Role-Playing Game', 'Melhor RPG'], ['Best Family Game', 'Melhor Jogo para a Família'],
  ['Best Sports/Racing Game', 'Melhor Jogo de Esporte/Corrida'], ['Best Fighting Game', 'Melhor Jogo de Luta'], ['Best Strategy Game', 'Melhor Jogo de Estratégia'],
  ['Best Multiplayer Game', 'Melhor Multijogador'], ['Best Mobile Game', 'Melhor Jogo de Celular'], ['Best Ongoing Game', 'Melhor Jogo Contínuo'],
  ['Games for Impact', 'Jogos de Impacto'], ['Innovation in Accessibility', 'Inovação em Acessibilidade'], ['Best Sim/Strategy Game', 'Melhor Simulação/Estratégia'],
  ['Outstanding Achievement in Game Design', 'Excelência em Design de Jogo'], ['Outstanding Achievement in Story', 'Excelência em História'],
  ['Outstanding Achievement in Art Direction', 'Excelência em Direção de Arte'], ['Outstanding Achievement in Audio Design', 'Excelência em Design de Áudio'],
  ['Outstanding Achievement in Original Music Composition', 'Excelência em Trilha Original'], ['Outstanding Achievement in Animation', 'Excelência em Animação'],
  ['Outstanding Achievement in Game Direction', 'Excelência em Direção de Jogo'], ['Outstanding Technical Achievement', 'Excelência Técnica'],
  ['Outstanding Achievement in Character', 'Excelência em Personagem'], ['Adventure Game of the Year', 'Jogo de Aventura do Ano'],
  ['Action Game of the Year', 'Jogo de Ação do Ano'], ['Role-Playing Game of the Year', 'RPG do Ano'], ['Family Game of the Year', 'Jogo para a Família do Ano'],
  ['Ultimate Game of the Year', 'Jogo do Ano'], ['Game of the Year', 'Jogo do Ano'], ['Best Game', 'Melhor Jogo'], ['Artistic Achievement', 'Conquista Artística'], ['Game Design', 'Design de Jogo'], ['Original Property', 'Propriedade Original'],
  ['Audio Achievement', 'Conquista em Áudio'], ['Music', 'Música'], ['Narrative', 'Narrativa'], ['Debut Game', 'Jogo de Estreia'], ['Technical Achievement', 'Conquista Técnica'],
  ['Game Beyond Entertainment', 'Jogo Além do Entretenimento'], ['Performer in a Leading Role', 'Atuação Principal'], ['Performer in a Supporting Role', 'Atuação Coadjuvante'],
  ['Best Visual Design', 'Melhor Design Visual'], ['Best Audio', 'Melhor Áudio'], ['Best Storytelling', 'Melhor Narrativa'], ['Best Indie Game', 'Melhor Jogo Independente'],
  ['Ultimate Game of the Year', 'Jogo do Ano'], ['Studio of the Year', 'Estúdio do Ano'], ['Best Game Expansion', 'Melhor Expansão'],
  ['Best Novella', 'Melhor Novela'], ['Best Novelette', 'Melhor Noveleta'], ['Best Novel', 'Melhor Romance'], ['Best Short Story', 'Melhor Conto'],
  ['Best Graphic Story', 'Melhor História em Quadrinhos'], ['Best Related Work', 'Melhor Obra Relacionada'], ['Best Fantasy Novel', 'Melhor Romance de Fantasia'],
  ['Best Science Fiction Novel', 'Melhor Romance de Ficção Científica'], ['Best Horror Novel', 'Melhor Romance de Terror'], ['Best First Novel', 'Melhor Romance de Estreia'],
  ['Best Young Adult Book', 'Melhor Livro Juvenil'], ['Best Nonfiction', 'Melhor Não Ficção'], ['Best Collection', 'Melhor Coletânea'], ['Best Anthology', 'Melhor Antologia'],
  ['Superior Achievement in a Novel', 'Melhor Romance'], ['Best Mystery Novel', 'Melhor Romance Policial'], ['Best Fact Crime', 'Melhor True Crime'],
  ['General Nonfiction', 'Não Ficção'], ['General Non-Fiction', 'Não Ficção'], ['Fiction', 'Ficção'], ['Nonfiction', 'Não Ficção'], ['Non-Fiction', 'Não Ficção'],
  ['History', 'História'], ['Biography or Autobiography', 'Biografia'], ['Biography', 'Biografia'], ['Memoir or Autobiography', 'Memórias'], ['Poetry', 'Poesia'],
  ['Evolving Game', 'Jogo em Evolução'], ['New Intellectual Property', 'Nova Propriedade Intelectual'], ['Game Innovation', 'Inovação em Jogos'],
  ['British Game', 'Jogo Britânico'], ['Family', 'Família'], ['Sports', 'Esporte'], ['Story', 'História'], ['Award for Excellence', 'Prêmio de Excelência'],
  ['Grand Award', 'Grande Prêmio'], ['Best Sales Award', 'Prêmio de Vendas'], ['Global Award', 'Prêmio Global'], ['Minister of Economy, Trade and Industry Award', 'Prêmio do Ministro da Economia'],
  ['Young People\'s Literature', 'Literatura Juvenil'], ['Criticism', 'Crítica'], ['Best ', 'Melhor '],
];
function traduzLJ(rotulo) {
  for (const [re, premio, fixo] of PREMIOS_LJ) {
    const m = rotulo.match(re);
    if (!m) continue;
    let c = m[1] || '';
    for (const [a, b] of CAT_LJ) c = c.split(a).join(b);
    c = c.trim();
    const cat = fixo ? (c ? `${fixo} – ${c}` : fixo) : (c || 'Vencedor');
    return { premio, cat: cat.charAt(0).toUpperCase() + cat.slice(1) };
  }
  return null;
}
export { traduzLJ };

const fold = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’‘`´]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const variantes = t => {
  const base = t.replace(/[™®©]/g, '').replace(/\s*\((?:\d{4}|Netflix|Amazon|free tiers|Apple Arcade)\)\s*/gi, ' ').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
  const semEd = base.replace(/[:\s–-]+(?:Definitive|Complete|Game of the Year|GOTY|Deluxe|Champion|Valhalla|Remastered|Classic|Special|Enhanced|Director'?s Cut)(?: Edition)?$/i, '').replace(/\s+(?:Remastered|Classic|Deluxe|CE|HD|DX)$/i, '').trim();
  const v = new Set([t, base, semEd, base.split(':')[0].trim(), t.split(' – ')[0].trim(), t.split(' - ')[0].trim()]);
  return [...v].filter(x => x && x.length > 1);
};
const esc = s => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
const CLASSES_LIVRO = ['Q7725634', 'Q47461344', 'Q571', 'Q8261', 'Q49084', 'Q725377', 'Q1667921', 'Q112075077', 'Q5185279', 'Q35760', 'Q1279564', 'Q14406742', 'Q277759'];

async function consultarLJ(tipo, lote) {
  const tit = [...new Set(lote.flatMap(x => variantes(x.title).concat(x.original ? variantes(x.original) : [])))];
  const vals = tit.flatMap(t => ['en', 'pt', 'pt-br'].map(l => `"${esc(t)}"@${l}`)).join(' ');
  const filtro = tipo === 'games'
    ? '?item wdt:P31 ?cls . VALUES ?cls { wd:Q7889 wd:Q21125433 wd:Q865493 } OPTIONAL { ?item wdt:P577 ?pub }'
    : `?item wdt:P31 ?cls . VALUES ?cls { ${CLASSES_LIVRO.map(q => 'wd:' + q).join(' ')} } OPTIONAL { ?item wdt:P50 ?autor }`;
  const q = `SELECT DISTINCT ?l ?item ?awardLabel ?date ?pub ?autorLabel WHERE {
    VALUES ?l { ${vals} }
    ?item rdfs:label ?l .
    ${filtro}
    ?item p:P166 ?st . ?st ps:P166 ?award . OPTIONAL { ?st pq:P585 ?date }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en,pt-br,pt". } }`;
  return sparql(q);
}

const STOP = new Set(['o','a','os','as','de','do','da','dos','das','e','um','uma','the','of','and','an','in','no','na','em']);
const toks = t => fold(t).split(' ').filter(w => w && !STOP.has(w));
function parecido(a, b) {
  const A = new Set(toks(a)), B = new Set(toks(b));
  if (!A.size || !B.size) return false;
  let i = 0; for (const w of A) if (B.has(w)) i++;
  return i / Math.max(A.size, B.size) >= 0.75;
}
async function consultarLivrosPorAutor(lote) {
  const nomes = [...new Set(lote.flatMap(it => (it.creator || '').split(/,| e | & /).map(n => n.trim()).filter(n => n.length > 2)))];
  if (!nomes.length) return [];
  const vals = nomes.flatMap(n => ['en', 'pt', 'pt-br'].map(l => `"${esc(n)}"@${l}`)).join(' ');
  const q = `SELECT DISTINCT ?al ?item ?lab ?tit ?awardLabel ?date WHERE {
    VALUES ?al { ${vals} }
    { ?autor rdfs:label ?al } UNION { ?autor skos:altLabel ?al }
    ?item wdt:P50 ?autor .
    ?item p:P166 ?st . ?st ps:P166 ?award . OPTIONAL { ?st pq:P585 ?date }
    OPTIONAL { ?item rdfs:label ?lab . FILTER(LANG(?lab) IN ("pt", "pt-br", "en")) }
    OPTIONAL { ?item wdt:P1476 ?tit }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }`;
  return sparql(q);
}

export async function atualizarPremiosLivrosJogos(sources) {
  const ARQ2 = 'scripts/premios-livros-jogos.json';
  const cache = existsSync(ARQ2) ? JSON.parse(readFileSync(ARQ2, 'utf8')) : { gerado: null, consultados: [], itens: {} };
  const velho = cache.versao !== 2 || !cache.gerado || Date.now() - Date.parse(cache.gerado) > 30 * 864e5;
  const ja = new Set(velho ? [] : cache.consultados);
  const itens = velho ? {} : { ...cache.itens };
  const feitos = velho ? [] : [...cache.consultados];
  const limite = Date.now() + 8 * 60e3; // no máximo 8 minutos por execução; o resto fica para a próxima
  for (const tipo of ['leitura', 'games']) {
    const faltam = (sources[tipo]?.items || []).filter(it => !ja.has(tipo + '|' + it.title));
    for (let i = 0; i < faltam.length && Date.now() < limite; i += 25) {
      const lote = faltam.slice(i, i + 25);
      try {
        const linhas = await consultarLJ(tipo, lote);
        const porAutor = tipo === 'leitura' ? await consultarLivrosPorAutor(lote) : [];
        for (const it of lote) {
          const vs = new Set(variantes(it.title).concat(it.original ? variantes(it.original) : []).map(fold));
          const sobrenomes = (it.creator || '').split(/,| e | & /).map(n => fold(n).split(' ').pop()).filter(x => x && x.length > 2);
          const ano = Number((it.game?.released || '').slice(0, 4)) || null;
          const cand = linhas.filter(b => vs.has(fold(b.l.value)));
          // por item da Wikidata, confere autor (livros) ou ano (jogos)
          const porItem = new Map();
          for (const b of cand) { const k = b.item.value; if (!porItem.has(k)) porItem.set(k, []); porItem.get(k).push(b); }
          const L = [];
          for (const [, bs] of porItem) {
            if (tipo === 'leitura') {
              const autores = bs.map(b => fold(b.autorLabel?.value)).filter(Boolean);
              if (!sobrenomes.length || !autores.some(a => sobrenomes.some(s => a.split(' ').includes(s)))) continue;
            } else {
              const anos = bs.map(b => Number((b.pub?.value || '').slice(0, 4))).filter(Boolean);
              if (ano && anos.length && !anos.some(a => Math.abs(a - ano) <= 1)) continue;
            }
            for (const b of bs) {
              const rot = b.awardLabel?.value || '';
              if (!traduzLJ(rot)) continue;
              const e = { rot };
              const a = b.date?.value ? Number(b.date.value.slice(0, 4)) : null;
              if (a) e.ano = a;
              if (!L.some(x => x.rot === e.rot && x.ano === e.ano)) L.push(e);
            }
          }
          if (tipo === 'leitura') {
            const meus = new Set((it.creator || '').split(/,| e | & /).map(n => fold(n.trim())));
            const titulos = variantes(it.title).concat(it.original ? variantes(it.original) : []);
            const porObra = new Map();
            for (const b of porAutor) { if (!meus.has(fold(b.al.value))) continue; const k = b.item.value; if (!porObra.has(k)) porObra.set(k, []); porObra.get(k).push(b); }
            for (const [, bs] of porObra) {
              const nomes = [...new Set(bs.flatMap(b => [b.lab?.value, b.tit?.value]).filter(Boolean))];
              if (!nomes.some(n => titulos.some(t => fold(n) === fold(t) || parecido(n, t)))) continue;
              for (const b of bs) {
                const rot = b.awardLabel?.value || '';
                if (!traduzLJ(rot)) continue;
                const e = { rot }; const a = b.date?.value ? Number(b.date.value.slice(0, 4)) : null; if (a) e.ano = a;
                if (!L.some(x => x.rot === e.rot && x.ano === e.ano)) L.push(e);
              }
            }
          }
          if (L.length) itens[tipo + '|' + it.title] = L.sort((x, y) => (y.ano || 0) - (x.ano || 0)); else delete itens[tipo + '|' + it.title];
          feitos.push(tipo + '|' + it.title);
        }
      } catch (e) { console.error('Prêmios livros/jogos (Wikidata): ' + e.message); }
      await sleep(1500);
    }
  }
  const res = { versao: 2, gerado: velho ? new Date().toISOString() : cache.gerado, consultados: feitos, itens };
  writeFileSync(ARQ2, JSON.stringify(res));
  return res;
}
