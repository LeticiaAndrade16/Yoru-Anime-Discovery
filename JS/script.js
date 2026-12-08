/* =========================================================
   CONFIGURAÇÃO
   ========================================================= */

const API = 'https://api.tenrai.org/v1';

// Imagem usada quando o anime não tem capa ou a capa falha ao carregar
const SEM_CAPA = 'https://placehold.co/190x254/151515/ffffff?text=Sem+capa';

// Texto mostrado quando o anime não tem sinopse
const SEM_SINOPSE = 'Sem sinopse disponível.';

// Limpa traduções antigas que ficaram salvas no navegador (o recurso foi removido)
try { localStorage.removeItem('yoru:traducoes'); } catch { /* sem acesso ao armazenamento */ }


/* =========================================================
   ELEMENTOS DA PÁGINA
   Este arquivo é usado em várias páginas, então qualquer um
   destes pode ser null. Cada função abaixo confere antes de usar.
   ========================================================= */

const formBusca = document.getElementById('busca-anime');
const resultado = document.getElementById('resultado');
const topAnime = document.getElementById('top-anime');
const topFilme = document.getElementById('top-filme');
const recomendacoes = document.getElementById('recomendacoes');
const lancamentos = document.getElementById('lancamentos');       // lista da home
const destaques = document.getElementById('destaques');           // carrossel do topo da home
const paginaDetalhes = document.getElementById('detalhes');          // página anime.html
const proximasEstreias = document.getElementById('proximas-estreias');   // lista dentro do <aside> da home
const listaFavoritos = document.getElementById('lista-favoritos');    // página favoritos.html
const contagemFavoritos = document.getElementById('contagem-favoritos');
const noticias = document.getElementById('lista-noticias');       // lista da página de notícias
const formNoticias = document.getElementById('busca-noticias');
const subtituloNoticias = document.getElementById('subtitulo-noticias');
const botaoCalendario = document.getElementById('botao_calendario');
const botaoNoticias = document.getElementById('botao_noticias');

// Calendário semanal (página calendario.html)
const diasBotoes = document.querySelectorAll('#dias-calendario .dia');
const listaDia = document.getElementById('lista-animes-dia');

// Filtros da busca (cada <select> da home)
const filtros = {
  'Gênero': document.getElementById('genero'),
  'Tema': document.getElementById('tema'),
  'Temporada': document.getElementById('temporada'),
  'Tipo': document.getElementById('tipo'),
  'Status': document.getElementById('status'),
};


/* =========================================================
   FUNÇÕES AUXILIARES
   ========================================================= */

/**
 * Cria um elemento HTML já com classe e texto.
 * Usa textContent, então títulos com aspas ou "<" não quebram a página.
 */
function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

// Guarda os pedidos já feitos: a mesma URL não é pedida duas vezes (poupa o limite da API)
const cacheRequisicoes = new Map();


// Controla a fila de requisições
let filaRequisicoes = Promise.resolve();
let ultimaRequisicao = 0;

// Intervalo mínimo entre requisições
const INTERVALO_REQUISICOES = 800;

// Aguarda determinado tempo
function aguardar(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Faz o fetch, controla a fila de requisições
 */
function buscarJSON(url) {

  // Se a URL já foi solicitada, reutiliza a promessa
  if (cacheRequisicoes.has(url)) {
    return cacheRequisicoes.get(url);
  }

  const requisicao = filaRequisicoes.then(async () => {

    // Evita iniciar várias requisições ao mesmo tempo
    const tempoDecorrido = Date.now() - ultimaRequisicao;
    const tempoEspera = Math.max(
      0,
      INTERVALO_REQUISICOES - tempoDecorrido
    );

    if (tempoEspera > 0) {
      await aguardar(tempoEspera);
    }

    let tentativa = 0;
    const maxTentativas = 3;

    while (true) {

      ultimaRequisicao = Date.now();

      const response = await fetch(url);

      // Tratamento de limite de requisições
      if (response.status === 429 && tentativa < maxTentativas) {

        const retryAfter = response.headers.get('Retry-After');

        let tempoRetry;

        if (retryAfter !== null) {
          const segundos = Number(retryAfter);

          tempoRetry = Number.isFinite(segundos)
            ? segundos * 1000
            : Math.max(0, Date.parse(retryAfter) - Date.now());
        } else {
          // Espera progressivamente mais tempo
          tempoRetry = 1500 * (2 ** tentativa);
        }

        tentativa++;

        console.warn(
          `API sobrecarregada. Nova tentativa ${tentativa}/${maxTentativas} em ${Math.ceil(tempoRetry / 1000)}s.`
        );

        await aguardar(tempoRetry);
        continue;
      }

      if (!response.ok) {
        throw new Error(`Erro ${response.status} ao consultar ${url}`);
      }

      return await response.json();
    }
  });

  // Mantém a fila funcionando mesmo se uma requisição falhar
  filaRequisicoes = requisicao.catch(() => {});

  // Guarda a requisição no cache
  cacheRequisicoes.set(url, requisicao);

  // Remove do cache se falhar, permitindo uma nova tentativa futura
  requisicao.catch(() => {
    if (cacheRequisicoes.get(url) === requisicao) {
      cacheRequisicoes.delete(url);
    }
  });

  return requisicao;
}




/** Faz o fetch e devolve o JSON, lançando erro se a resposta não for 2xx. */
function buscarJSON(url) {
  if (!cacheRequisicoes.has(url)) {
    const promessa = fetch(url).then(response => {
      if (!response.ok) throw new Error(`Erro ${response.status} ao consultar ${url}`);
      return response.json();
    });

    promessa.catch(() => cacheRequisicoes.delete(url)); // se falhar, deixa tentar de novo
    cacheRequisicoes.set(url, promessa);
  }
  return cacheRequisicoes.get(url);
}

/** Devolve a melhor capa disponível do anime. */
function pegarCapa(anime) {
  return anime.images?.jpg?.large_image_url
    ?? anime.images?.jpg?.image_url
    ?? SEM_CAPA;
}

/** Cria o <img> da capa, com imagem alternativa se der erro. */
function criarImagemCapa(anime) {
  const img = el('img', 'img-capa');
  img.src = pegarCapa(anime);
  img.alt = anime.title;
  img.loading = 'lazy';
  img.onerror = () => { img.src = SEM_CAPA; };
  return img;
}

/**
 * Endereço da página de detalhes. Funciona tanto da home (raiz do site)
 * quanto de dentro da pasta pages/.
 */
function linkDetalhes(id) {
  const dentroDePages = location.pathname.includes('/pages/');
  return `${dentroDePages ? '' : 'pages/'}anime.html?id=${id}`;
}

/** Transforma o card em link para a página de detalhes do anime. */
function tornarLink(card, anime) {
  if (anime.mal_id) card.href = linkDetalhes(anime.mal_id);
  return card;
}

/* ---- Esqueletos: blocos cinza animados enquanto os dados carregam ---- */

/** Cria "quantidade" cards vazios. classe: 'card-top' (compacto) ou 'card' (busca). */
function criarEsqueletoCards(quantidade, classe = 'card-top') {
  return Array.from({ length: quantidade }, () => {
    const card = el('div', `${classe} esqueleto`);
    card.setAttribute('aria-hidden', 'true');
    return card;
  });
}

/** Troca o conteúdo do container por cards de esqueleto. */
function mostrarEsqueleto(container, quantidade = 10, classe = 'card-top') {
  container.replaceChildren(...criarEsqueletoCards(quantidade, classe));
}

/** Bloco de esqueleto solto (linha de texto, caixa...). */
function criarBlocoEsqueleto(classe, largura, altura) {
  const bloco = el('div', `${classe} esqueleto`);
  if (largura) bloco.style.width = largura;
  if (altura) bloco.style.height = altura;
  bloco.setAttribute('aria-hidden', 'true');
  return bloco;
}

/**
 * A API pode devolver pares ({ entry: [animeA, animeB] }) ou lista simples.
 * Aceita os dois formatos e remove animes repetidos (pelo mal_id).
 */
function extrairAnimes(data) {
  const animes = data.flatMap(item => item.entry ?? [item]);

  const vistos = new Set();
  return animes.filter(anime => {
    const id = anime.mal_id ?? anime.title;
    if (vistos.has(id)) return false;
    vistos.add(id);
    return true;
  });
}


/* =========================================================
   CARD COMPACTO (Top 10, Recomendações, Lançamentos, Calendário)
   ========================================================= */

/**
 * Monta o card. "rotulo" é o texto da etiqueta da direita
 * (posição "#1", horário "23:30"...). Sem rotulo, a etiqueta não aparece.
 *
 * Estrutura gerada (igual à que o CSS .card-top espera):
 *
 * .card-top
 *   .content
 *     .back
 *       img.img-capa
 *       .front-content
 *         .topo (nota + rótulo)
 *         .description > .title > p > strong
 */
function montarCardTop(anime, rotulo, comCoracao = true) {
  const card = tornarLink(el('a', 'card-top'), anime);
  const content = el('div', 'content');
  const back = el('div', 'back');
  const frontContent = el('div', 'front-content');

  // Linha de cima: nota à esquerda, rótulo à direita
  const topo = el('div', 'topo');
  if (anime.score != null) {
    topo.append(el('small', 'badge', `★ ${anime.score}`));
  } else {
    topo.append(el('span')); // sem nota: o span vazio mantém o rótulo na direita
  }
  if (rotulo) topo.append(el('small', 'badge posicao', rotulo));

  // Título embaixo
  const description = el('div', 'description');
  const title = el('div', 'title');
  const p = el('p');
  p.append(el('strong', '', anime.title));
  title.append(p);
  description.append(title);

  frontContent.append(topo, description);
  back.append(criarImagemCapa(anime), frontContent);
  content.append(back);
  card.append(content);

  return envolverComCoracao(card, anime, comCoracao, 'card-envelope-top');
}

/**
 * Card com a posição (#1, #2...). Serve direto no .map():
 *   animes.map(criarCardTop)      -> com posição
 *   animes.map(a => criarCardTop(a)) -> sem posição
 */
function criarCardTop(anime, index) {
  return montarCardTop(anime, index !== undefined ? `#${index + 1}` : null);
}


/* =========================================================
   CARD DA BUSCA (vira no hover e mostra a sinopse)
   ========================================================= */

/** Remove créditos tipo "[Written by MAL Rewrite]" da sinopse. */
function limparSinopse(texto) {
  return (texto ?? SEM_SINOPSE)
    .replace(/\[Written by.*?\]/gi, '')
    .trim();
}

function criarCardBusca(anime) {
  const nota = anime.score ?? '—';

  // Ex.: "TV · 2011 · 24 eps"
  const infos = [
    anime.type,
    anime.year,
    anime.episodes ? `${anime.episodes} eps` : null,
  ].filter(Boolean).join(' · ');

  const card = tornarLink(el('a', 'card'), anime);
  const content = el('div', 'content');

  /* Lado de fora: capa, nota, nome, infos e gêneros */
  const back = el('div', 'back');
  const frontContent = el('div', 'front-content');
  const description = el('div', 'description');
  const title = el('div', 'title');
  const pTitulo = el('p');
  pTitulo.append(el('strong', '', anime.title));
  title.append(pTitulo, el('p', '', infos));

  // Até 3 gêneros como etiquetas
  const tags = el('div', 'tags');
  (anime.genres ?? []).slice(0, 3).forEach(g => {
    tags.append(el('span', 'tag', g.name));
  });

  description.append(title, tags);
  frontContent.append(el('small', 'badge', `★ ${nota}`), description);
  back.append(criarImagemCapa(anime), frontContent);

  /* Lado do hover: sinopse */
  const front = el('div', 'front');
  const sinopseBox = el('div', 'sinopse-box');
  const sinopseTexto = el('p', 'synopsis', limparSinopse(anime.synopsis));
  sinopseBox.append(el('strong', '', anime.title), sinopseTexto);
  front.append(sinopseBox);

  content.append(back, front);
  card.append(content);

  return envolverComCoracao(card, anime, true, 'card-envelope-busca');
}


/* =========================================================
   FILTROS (gênero, tema, temporada, tipo e status)
   Gênero e tema vêm de GET /genres/anime.
   Tipo e status têm valores fixos no HTML (veja os value dos <option>).
   Temporada é montada aqui, com as últimas 8.
   ========================================================= */

// Tradução dos nomes mais comuns (o que não estiver aqui fica em inglês)
const GENEROS_PT = {
  'Action': 'Ação', 'Adventure': 'Aventura', 'Comedy': 'Comédia', 'Drama': 'Drama',
  'Fantasy': 'Fantasia', 'Horror': 'Terror', 'Mystery': 'Mistério', 'Romance': 'Romance',
  'Sci-Fi': 'Ficção científica', 'Slice of Life': 'Cotidiano', 'Sports': 'Esportes',
  'Supernatural': 'Sobrenatural', 'Suspense': 'Suspense', 'Award Winning': 'Premiado',
  'Avant Garde': 'Vanguarda', 'Gourmet': 'Gastronomia', 'Boys Love': 'Boys Love',
  'Girls Love': 'Girls Love', 'Ecchi': 'Ecchi',
  'School': 'Escolar', 'Isekai': 'Isekai', 'Mecha': 'Mecha', 'Music': 'Música',
  'Military': 'Militar', 'Historical': 'Histórico', 'Psychological': 'Psicológico',
  'Samurai': 'Samurai', 'Space': 'Espaço', 'Vampire': 'Vampiro', 'Super Power': 'Superpoderes',
  'Harem': 'Harém', 'Martial Arts': 'Artes marciais', 'Parody': 'Paródia',
  'Time Travel': 'Viagem no tempo', 'Reincarnation': 'Reencarnação', 'Gore': 'Gore',
  'Idols (Female)': 'Idols (feminino)', 'Idols (Male)': 'Idols (masculino)',
  'Mythology': 'Mitologia', 'Detective': 'Detetive', 'Survival': 'Sobrevivência',
  'Workplace': 'Ambiente de trabalho', 'Iyashikei': 'Iyashikei', 'Love Polygon': 'Triângulo amoroso',
  'Shounen': 'Shounen', 'Shoujo': 'Shoujo', 'Seinen': 'Seinen', 'Josei': 'Josei', 'Kids': 'Infantil',
};

const ESTACOES_PT = { winter: 'Inverno', spring: 'Primavera', summer: 'Verão', fall: 'Outono' };

// A API devolve o status em inglês; o <select> usa valores curtos
const STATUS_API = {
  airing: 'Currently Airing',
  complete: 'Finished Airing',
  upcoming: 'Not yet aired',
};

/**
 * Preenche um <select>. Mantém a primeira opção (a que tem value="")
 * como "sem filtro" e troca o resto pelas opções novas.
 */
function preencherSelect(select, textoPadrao, opcoes) {
  if (!select) return;

  const primeira = select.options[0]?.value === ''
    ? select.options[0]
    : new Option(textoPadrao, '');

  select.replaceChildren(primeira, ...opcoes.map(o => new Option(o.texto, o.valor)));
}

/** Busca uma lista de /genres/anime (filter = genres ou themes), já ordenada. */
async function buscarListaGeneros(filtro) {
  const json = await buscarJSON(`${API}/genres/anime?filter=${filtro}`);

  return (json.data ?? [])
    .map(g => ({ valor: g.mal_id, texto: GENEROS_PT[g.name] ?? g.name }))
    .sort((a, b) => a.texto.localeCompare(b.texto, 'pt-BR'));
}

/** As últimas "qtd" temporadas, da atual para trás. Ex.: { valor: '2026/fall', texto: 'Outono 2026' } */
function listarTemporadas(qtd = 8) {
  const ordem = ['winter', 'spring', 'summer', 'fall'];
  const hoje = new Date();
  let ano = hoje.getFullYear();
  let i = Math.floor(hoje.getMonth() / 3); // jan-mar = 0 ... out-dez = 3

  const lista = [];
  for (let n = 0; n < qtd; n++) {
    const estacao = ordem[i];
    lista.push({ valor: `${ano}/${estacao}`, texto: `${ESTACOES_PT[estacao]} ${ano}` });

    i--;
    if (i < 0) { i = 3; ano--; }
  }
  return lista;
}

/** Lê o que está escolhido em todos os campos da busca. */
function lerFiltros() {
  return {
    q: document.getElementById('busca')?.value.trim() ?? '',
    genero: filtros['Gênero']?.value ?? '',
    tema: filtros['Tema']?.value ?? '',
    temporada: filtros['Temporada']?.value ?? '',
    tipo: filtros['Tipo']?.value ?? '',
    status: filtros['Status']?.value ?? '',
  };
}

/** Busca geral em /anime, com os filtros como parâmetros da URL. */
async function buscarPorFiltros({ q, genero, tema, tipo, status }) {
  const params = new URLSearchParams({ limit: '24', sfw: 'true' });

  if (q) params.set('q', q);

  const generos = [genero, tema].filter(Boolean); // tema também é um "genre" na API
  if (generos.length) params.set('genres', generos.join(','));

  if (tipo) params.set('type', tipo);
  if (status) params.set('status', status);

  // Sem texto digitado, mostra os mais populares primeiro
  if (!q) {
    params.set('order_by', 'members');
    params.set('sort', 'desc');
  }

  const json = await buscarJSON(`${API}/anime?${params}`);
  return json.data ?? [];
}

/**
 * A rota de temporada não aceita gênero, tipo nem status na URL,
 * então busca a temporada e filtra aqui no navegador.
 */
async function buscarPorTemporada({ q, genero, tema, temporada, tipo, status }) {
  const json = await buscarJSON(`${API}/seasons/${temporada}`);
  const ids = [genero, tema].filter(Boolean).map(Number);
  const texto = q.toLowerCase();

  return extrairAnimes(json.data ?? []).filter(anime => {
    const idsDoAnime = [...(anime.genres ?? []), ...(anime.themes ?? [])].map(g => g.mal_id);

    if (!ids.every(id => idsDoAnime.includes(id))) return false;
    if (tipo && anime.type?.toLowerCase() !== tipo) return false;
    if (status && anime.status !== STATUS_API[status]) return false;

    if (texto) {
      const titulos = `${anime.title} ${anime.title_english ?? ''}`.toLowerCase();
      if (!titulos.includes(texto)) return false;
    }
    return true;
  });
}

// Guarda qual foi a última busca, para ignorar respostas antigas
let numeroDaBusca = 0;

/** Busca usando o texto e todos os filtros ao mesmo tempo. */
async function buscarAnimes() {
  if (!resultado) return;

  const f = lerFiltros();
  const minhaBusca = ++numeroDaBusca;

  if (!f.q && !f.genero && !f.tema && !f.temporada && !f.tipo && !f.status) {
    resultado.textContent = 'Digite o nome de um anime ou escolha um filtro.';
    return;
  }

  mostrarEsqueleto(resultado, 8, 'card');

  try {
    const animes = f.temporada
      ? await buscarPorTemporada(f)
      : await buscarPorFiltros(f);

    if (minhaBusca !== numeroDaBusca) return; // o usuário já fez outra busca

    if (animes.length === 0) {
      resultado.textContent = 'Nenhum anime encontrado.';
      return;
    }

    resultado.replaceChildren(...animes.map(criarCardBusca));
  } catch (error) {
    console.error(error);
    if (minhaBusca === numeroDaBusca) {
      resultado.textContent = 'Não foi possível carregar os animes.';
    }
  }
}

async function iniciarFiltros() {
  // Qualquer filtro que mudar refaz a busca
  Object.values(filtros).forEach(select => {
    select?.addEventListener('change', buscarAnimes);
  });

  // Temporadas são montadas na hora, sem API
  preencherSelect(filtros['Temporada'], 'Temporada', listarTemporadas());

  // Gêneros e temas vêm da API (um de cada vez, por causa do limite de requisições)
  try {
    if (filtros['Gênero']) {
      preencherSelect(filtros['Gênero'], 'Gênero', await buscarListaGeneros('genres'));
    }
    if (filtros['Tema']) {
      preencherSelect(filtros['Tema'], 'Tema', await buscarListaGeneros('themes'));
    }
  } catch (error) {
    console.error(error); // os selects ficam só com a opção padrão
  }
}


/* =========================================================
   DESTAQUES (carrossel do topo da home)
   Precisa de <section id="destaques" class="destaques"></section> no HTML.
   Usa os animes da temporada atual, do mais popular para o menos.
   ========================================================= */

const TEMPO_DESTAQUE = 6000; // troca de slide a cada 6 segundos

/** Imagem larga (miniatura do trailer) se existir; senão a capa. */
function pegarFundoDestaque(anime) {
  return anime.trailer?.images?.maximum_image_url
    ?? anime.trailer?.images?.large_image_url
    ?? pegarCapa(anime);
}

function criarSlideDestaque(anime) {
  const slide = el('article', 'hero-slide');

  // Fundo: se a imagem larga falhar, troca pela capa (uma vez só)
  const fundo = el('img', 'hero-fundo');
  fundo.alt = '';
  fundo.src = pegarFundoDestaque(anime);
  fundo.onerror = () => {
    fundo.onerror = null;
    fundo.src = pegarCapa(anime);
  };

  const conteudo = el('div', 'hero-conteudo');

  // Etiquetas: nota, tipo e ano
  const badges = el('div', 'hero-badges');
  if (anime.score != null) badges.append(el('span', 'hero-badge', `★ ${anime.score}`));
  if (anime.type) badges.append(el('span', 'hero-badge', anime.type));
  if (anime.year) badges.append(el('span', 'hero-badge', String(anime.year)));

  const titulo = el('h2', 'hero-titulo', anime.title_english ?? anime.title);
  const sinopse = el('p', 'hero-sinopse', limparSinopse(anime.synopsis));

  // Botões: trailer (se tiver) e detalhes
  const botoes = el('div', 'hero-botoes');

  const trailer = linkSeguro(anime.trailer?.url);
  if (trailer) {
    const a = el('a', 'hero-btn hero-btn-principal', 'Ver trailer');
    a.href = trailer;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    botoes.append(a);
  }

  // Abre a página de detalhes do próprio site
  if (anime.mal_id) {
    const a = el('a', 'hero-btn', 'Detalhes');
    a.href = linkDetalhes(anime.mal_id);
    botoes.append(a);
  }

  conteudo.append(badges, titulo, sinopse, botoes);
  slide.append(fundo, conteudo);
  return slide;
}

/** Monta setas, bolinhas e a troca automática. */
function iniciarCarrossel(animes) {
  const slides = animes.map(criarSlideDestaque);
  const reduzirMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let atual = 0;
  let timer = null;

  // Bolinhas (a ativa fica comprida)
  const pontos = animes.map((anime, i) => {
    const ponto = el('button', 'hero-ponto');
    ponto.type = 'button';
    ponto.setAttribute('aria-label', `Ir para ${anime.title}`);
    ponto.addEventListener('click', () => { mostrar(i); reiniciarAuto(); });
    return ponto;
  });

  // Setas
  const seta = (texto, rotulo, passo) => {
    const b = el('button', 'hero-seta', texto);
    b.type = 'button';
    b.setAttribute('aria-label', rotulo);
    b.addEventListener('click', () => { mostrar(atual + passo); reiniciarAuto(); });
    return b;
  };
  const setas = el('div', 'hero-setas');
  setas.append(seta('‹', 'Anterior', -1), seta('›', 'Próximo', 1));

  const areaPontos = el('div', 'hero-pontos');
  areaPontos.append(...pontos);

  function mostrar(indice) {
    atual = (indice + slides.length) % slides.length;
    const metade = Math.floor(slides.length / 2);

    slides.forEach((slide, i) => {
      // Posição do slide em relação ao atual pelo caminho mais curto:
      // 0 = no centro, 1 = esperando à direita, -1 = saiu pela esquerda...
      const posicao = ((i - atual + slides.length + metade) % slides.length) - metade;

      slide.style.transform = `translateX(${posicao * 100}%)`;
      slide.classList.toggle('visivel', Math.abs(posicao) <= 1); // só o atual e os vizinhos aparecem
      slide.classList.toggle('ativo', posicao === 0);
      slide.inert = posicao !== 0; // slide fora do centro não recebe foco do teclado
    });
    pontos.forEach((ponto, i) => ponto.classList.toggle('ativo', i === atual));
  }

  function pararAuto() {
    clearInterval(timer);
    timer = null;
  }

  function iniciarAuto() {
    pararAuto();
    if (reduzirMovimento || slides.length < 2) return; // respeita quem desliga animações
    timer = setInterval(() => mostrar(atual + 1), TEMPO_DESTAQUE);
  }

  function reiniciarAuto() {
    iniciarAuto();
  }

  destaques.classList.remove('esqueleto');
  destaques.replaceChildren(...slides, setas, areaPontos);
  mostrar(0);
  iniciarAuto();

  // Pausa com o mouse em cima, com o teclado dentro ou com a aba escondida
  destaques.addEventListener('mouseenter', pararAuto);
  destaques.addEventListener('mouseleave', iniciarAuto);
  destaques.addEventListener('focusin', pararAuto);
  destaques.addEventListener('focusout', iniciarAuto);
  document.addEventListener('visibilitychange', () => {
    document.hidden ? pararAuto() : iniciarAuto();
  });

  // Arrastar o dedo no celular
  let inicioX = null;
  destaques.addEventListener('pointerdown', e => { inicioX = e.clientX; });
  destaques.addEventListener('pointerup', e => {
    if (inicioX === null) return;
    const diferenca = e.clientX - inicioX;
    inicioX = null;

    if (Math.abs(diferenca) > 50) {
      mostrar(atual + (diferenca < 0 ? 1 : -1));
      reiniciarAuto();
    }
  });
}

async function carregarDestaques() {
  if (!destaques) return;

  destaques.textContent = '';
  destaques.classList.add('esqueleto'); // brilho animado até o carrossel ficar pronto

  try {
    const json = await buscarJSON(`${API}/seasons/now`);

    const animes = extrairAnimes(json.data ?? [])
      .filter(a => a.synopsis && pegarCapa(a) !== SEM_CAPA)
      .sort((a, b) => (a.popularity || Infinity) - (b.popularity || Infinity)) // menor número = mais popular
      .slice(0, 8);

    if (animes.length === 0) {
      destaques.style.display = 'none';
      return;
    }

    iniciarCarrossel(animes);
  } catch (error) {
    console.error(error);
    destaques.style.display = 'none'; // sem destaques, a página segue normal
  }
}


/* =========================================================
   DETALHES DO ANIME (página anime.html?id=...)
   Mostra sinopse completa, trailer, personagens e recomendações.
   ========================================================= */

const STATUS_PT = {
  'Finished Airing': 'Finalizado',
  'Currently Airing': 'Em exibição',
  'Not yet aired': 'Em breve',
};

const PAPEL_PT = { Main: 'Principal', Supporting: 'Coadjuvante' };

/** Seção com título; o conteúdo é adicionado depois. */
function criarSecaoDetalhe(titulo) {
  const secao = el('section', 'det-secao');
  secao.append(el('h3', 'det-secao-titulo', titulo));
  return secao;
}

/** Linha "Rótulo: valor" da tabela de informações (não cria nada se não houver valor). */
function criarInfo(rotulo, valor) {
  if (!valor) return null;

  const linha = el('div', 'info-linha');
  linha.append(el('span', 'info-rotulo', rotulo), el('span', 'info-valor', String(valor)));
  return linha;
}

function listarNomes(lista) {
  return (lista ?? []).map(item => item.name).filter(Boolean).join(', ');
}

/** Parte de cima: capa, título, etiquetas, gêneros, sinopse e informações. */
function criarTopoDetalhes(anime) {
  const topo = el('section', 'det-topo');

  // Fundo: a própria capa, ampliada e borrada pelo CSS
  const fundo = el('img', 'det-fundo');
  fundo.alt = '';
  fundo.src = pegarCapa(anime);

  const conteudo = el('div', 'det-conteudo');

  const poster = criarImagemCapa(anime);
  poster.className = 'det-poster';

  const info = el('div', 'det-info');

  // Etiquetas: nota, tipo, ano, episódios e status
  const badges = el('div', 'det-badges');
  [
    anime.score != null ? `★ ${anime.score}` : null,
    anime.type,
    anime.year,
    anime.episodes ? `${anime.episodes} eps` : null,
    STATUS_PT[anime.status] ?? anime.status,
  ].filter(Boolean).forEach(texto => badges.append(el('span', 'det-badge', String(texto))));

  const nomePrincipal = anime.title_english ?? anime.title;
  const titulo = el('h2', 'det-titulo', nomePrincipal);

  const original = anime.title_japanese ?? anime.title;
  const subtitulo = original !== nomePrincipal ? el('p', 'det-subtitulo', original) : null;

  // Gêneros, temas e público-alvo
  const generos = el('div', 'det-generos');
  [...(anime.genres ?? []), ...(anime.themes ?? []), ...(anime.demographics ?? [])]
    .forEach(g => generos.append(el('span', 'det-genero', GENEROS_PT[g.name] ?? g.name)));

  const sinopse = el('p', 'det-sinopse', limparSinopse(anime.synopsis));

  // Botões
  const acoes = el('div', 'det-acoes');

  const voltar = el('button', 'filtro', '← Voltar');
  voltar.type = 'button';
  voltar.addEventListener('click', () => {
    if (history.length > 1) history.back();
    else location.href = '../index.html';
  });

  acoes.append(voltar, criarBotaoFavorito(anime));

  const linkMal = linkSeguro(anime.url);
  if (linkMal) {
    const a = el('a', 'filtro det-btn', 'Ver no MyAnimeList');
    a.href = linkMal;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    acoes.append(a);
  }

  // Tabela de informações (só entram as que a API trouxer)
  const grade = el('div', 'det-grade-info');
  grade.append(...[
    criarInfo('Estúdio', listarNomes(anime.studios)),
    criarInfo('Fonte', anime.source),
    criarInfo('Duração', anime.duration?.replace('per ep', 'por ep').replace(' hr', ' h')),
    criarInfo('Exibição', anime.aired?.string),
    criarInfo('Temporada', anime.season
      ? `${ESTACOES_PT[anime.season] ?? anime.season} ${anime.year ?? ''}`.trim()
      : null),
    criarInfo('Classificação', anime.rating),
    criarInfo('Ranking', anime.rank ? `#${anime.rank}` : null),
    criarInfo('Popularidade', anime.popularity ? `#${anime.popularity}` : null),
  ].filter(Boolean));

  info.append(badges, titulo);
  if (subtitulo) info.append(subtitulo);
  info.append(generos, sinopse, acoes, grade);

  conteudo.append(poster, info);
  topo.append(fundo, conteudo);
  return topo;
}

/** Trailer: mostra a miniatura e só carrega o vídeo do YouTube quando clicar. */
function criarSecaoTrailer(anime) {
  const embed = anime.trailer?.embed_url;
  if (!embed || !/^https:\/\/www\.youtube(-nocookie)?\.com\/embed\//.test(embed)) return null;

  const secao = criarSecaoDetalhe('Trailer');
  const caixa = el('div', 'trailer-caixa');

  const botao = el('button', 'trailer-botao');
  botao.type = 'button';
  botao.setAttribute('aria-label', `Reproduzir o trailer de ${anime.title}`);

  const miniatura = el('img');
  miniatura.alt = '';
  miniatura.src = anime.trailer?.images?.maximum_image_url
    ?? anime.trailer?.images?.large_image_url
    ?? pegarCapa(anime);
  miniatura.onerror = () => { miniatura.onerror = null; miniatura.src = pegarCapa(anime); };

  botao.append(miniatura, el('span', 'trailer-play', '▶'));

  botao.addEventListener('click', () => {
    const url = new URL(embed);
    url.searchParams.set('autoplay', '1');

    const iframe = el('iframe');
    iframe.src = url.href;
    iframe.title = `Trailer de ${anime.title}`;
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen = true;

    caixa.replaceChildren(iframe);
  });

  caixa.append(botao);
  secao.append(caixa);
  return secao;
}

/** Personagens: os principais primeiro, até 12. */
async function buscarPersonagens(id) {
  const json = await buscarJSON(`${API}/anime/${id}/characters`);

  return [...(json.data ?? [])]
    .sort((a, b) => (a.role === 'Main' ? 0 : 1) - (b.role === 'Main' ? 0 : 1))
    .slice(0, 12);
}

function criarCardPersonagem(item) {
  const personagem = item.character ?? {};
  const card = el('div', 'personagem');

  const img = el('img', 'personagem-img');
  img.src = personagem.images?.jpg?.image_url ?? SEM_CAPA;
  img.alt = personagem.name ?? '';
  img.loading = 'lazy';
  img.onerror = () => { img.onerror = null; img.src = SEM_CAPA; };

  const corpo = el('div', 'personagem-corpo');
  corpo.append(
    el('strong', 'personagem-nome', personagem.name ?? ''),
    el('small', 'personagem-papel', PAPEL_PT[item.role] ?? item.role ?? '')
  );

  const dublador = item.voice_actors?.find(v => v.language === 'Japanese')?.person?.name;
  if (dublador) corpo.append(el('small', 'personagem-dublador', `Voz: ${dublador}`));

  card.append(img, corpo);
  return card;
}

function criarSecaoPersonagens(lista) {
  const secao = criarSecaoDetalhe('Personagens');
  const grade = el('div', 'det-personagens');
  grade.append(...lista.map(criarCardPersonagem));
  secao.append(grade);
  return secao;
}

/** Animes parecidos, recomendados pelos usuários. */
async function buscarRecomendadosDoAnime(id) {
  const json = await buscarJSON(`${API}/anime/${id}/recommendations`);

  return (json.data ?? [])
    .map(r => r.entry)
    .filter(entrada => entrada?.mal_id)
    .slice(0, 12);
}

function criarSecaoRecomendados(animes) {
  const secao = criarSecaoDetalhe('Você também pode gostar');
  const grade = el('div', 'det-recomendados');
  grade.append(...animes.map(anime => montarCardTop(anime))); // cards clicáveis, sem posição
  secao.append(grade);
  return secao;
}

/* ---------- Onde assistir ---------- */

async function criarSecaoStreaming(id) {
  const json = await buscarJSON(`${API}/anime/${id}/streaming`);
  const servicos = (json.data ?? []).filter(item => linkSeguro(item.url));
  if (servicos.length === 0) return null;

  const secao = criarSecaoDetalhe('Onde assistir');
  const area = el('div', 'det-streaming');

  servicos.forEach(servico => {
    const a = el('a', 'det-stream', servico.name);
    a.href = servico.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    area.append(a);
  });

  secao.append(area, el('p', 'det-nota',
    'A lista não considera o seu país: confira se o catálogo do serviço inclui o Brasil.'));
  return secao;
}


/* ---------- Ordem para assistir ---------- */

const RELACAO_PT = {
  'Adaptation': 'Adaptação',
  'Alternative setting': 'Cenário alternativo',
  'Alternative version': 'Versão alternativa',
  'Character': 'Personagens em comum',
  'Full story': 'História completa',
  'Other': 'Outros',
  'Parent story': 'História principal',
  'Prequel': 'Prequela',
  'Sequel': 'Continuação',
  'Side story': 'História paralela',
  'Spin-off': 'Spin-off',
  'Summary': 'Resumo',
};

// Quantos títulos seguir para trás e para frente (cada um custa uma requisição)
const LIMITE_CADEIA = 5;

async function buscarRelacoes(id) {
  const json = await buscarJSON(`${API}/anime/${id}/relations`);
  return json.data ?? [];
}

/**
 * Segue a corrente de prequelas (ou continuações) a partir de um anime:
 * pega o anime ligado, depois o ligado a ele, e assim por diante.
 */
async function seguirCadeia(idInicial, tipoRelacao) {
  const lista = [];
  const visitados = new Set([Number(idInicial)]); // evita laço infinito
  let atual = idInicial;
  let truncada = false;

  for (let i = 0; i < LIMITE_CADEIA; i++) {
    let relacoes;
    try {
      relacoes = await buscarRelacoes(atual);
    } catch (error) {
      console.error(error); // para onde conseguiu chegar
      break;
    }

    const proximo = relacoes
      .find(r => r.relation === tipoRelacao)
      ?.entry?.find(e => e.type === 'anime' && !visitados.has(e.mal_id));

    if (!proximo) return { lista, truncada: false }; // fim da corrente

    lista.push(proximo);
    visitados.add(proximo.mal_id);
    atual = proximo.mal_id;

    if (i === LIMITE_CADEIA - 1) truncada = true; // parou no limite: pode haver mais
  }

  return { lista, truncada };
}

/** Um título citado em "relacionados": link se for anime, texto se for mangá/novel. */
function criarItemRelacionado(entrada) {
  if (entrada.type === 'anime') {
    const a = el('a', 'rel-link', entrada.name);
    a.href = linkDetalhes(entrada.mal_id);
    return a;
  }
  return el('span', 'rel-texto', `${entrada.name} (${entrada.type})`);
}

async function criarSecaoOrdem(anime) {
  const id = anime.mal_id;

  const relacoes = await buscarRelacoes(id);
  const anteriores = await seguirCadeia(id, 'Prequel');
  const seguintes = await seguirCadeia(id, 'Sequel');

  // Linha principal: prequelas (da mais antiga) + este anime + continuações
  const linhaPrincipal = [
    ...[...anteriores.lista].reverse(),
    { mal_id: id, name: anime.title_english ?? anime.title, atual: true },
    ...seguintes.lista,
  ];

  // Demais relações: história paralela, spin-off, adaptação...
  const outras = relacoes.filter(r =>
    r.relation !== 'Prequel' && r.relation !== 'Sequel' && (r.entry ?? []).length > 0);

  if (linhaPrincipal.length === 1 && outras.length === 0) return null; // anime sem franquia

  const secao = criarSecaoDetalhe('Ordem para assistir');

  if (linhaPrincipal.length > 1) {
    const ordem = el('ol', 'det-ordem');

    linhaPrincipal.forEach(item => {
      const li = el('li', item.atual ? 'ordem-item atual' : 'ordem-item');

      if (item.atual) {
        li.append(el('span', 'rel-texto', item.name), el('small', 'ordem-aqui', 'você está aqui'));
      } else {
        li.append(criarItemRelacionado({ ...item, type: 'anime' }));
      }
      ordem.append(li);
    });

    secao.append(ordem);

    if (anteriores.truncada || seguintes.truncada) {
      secao.append(el('p', 'det-nota', 'A franquia pode ter mais títulos além dos mostrados.'));
    }
  }

  if (outras.length > 0) {
    const grade = el('div', 'det-relacionados');

    outras.forEach(relacao => {
      const linha = el('div', 'rel-linha');
      linha.append(el('span', 'rel-rotulo', RELACAO_PT[relacao.relation] ?? relacao.relation));

      const itens = el('div', 'rel-itens');
      itens.append(...relacao.entry.map(criarItemRelacionado));

      linha.append(itens);
      grade.append(linha);
    });

    secao.append(grade);
  }

  return secao;
}


/* ---------- Episódios ---------- */

async function buscarEpisodios(id, pagina) {
  const json = await buscarJSON(`${API}/anime/${id}/episodes?page=${pagina}`);
  return {
    lista: json.data ?? [],
    temMais: Boolean(json.pagination?.has_next_page),
  };
}

function criarLinhaEpisodio(episodio) {
  const linha = el('li', 'episodio');

  const textos = el('div', 'ep-textos');
  textos.append(el('span', 'ep-titulo', episodio.title ?? `Episódio ${episodio.mal_id}`));

  const data = formatarData(episodio.aired);
  if (data) textos.append(el('small', 'ep-data', data));

  const etiquetas = el('div', 'ep-etiquetas');
  if (episodio.filler) etiquetas.append(el('span', 'ep-tag', 'Filler'));
  if (episodio.recap) etiquetas.append(el('span', 'ep-tag', 'Recap'));
  if (episodio.score != null) etiquetas.append(el('span', 'ep-nota', `★ ${episodio.score}`));

  linha.append(el('span', 'ep-num', String(episodio.mal_id)), textos, etiquetas);
  return linha;
}

async function criarSecaoEpisodios(anime) {
  const id = anime.mal_id;
  let pagina = 1;

  const primeira = await buscarEpisodios(id, pagina);
  if (primeira.lista.length === 0) return null; // filmes e especiais costumam vir vazios

  const titulo = anime.episodes ? `Episódios (${anime.episodes})` : 'Episódios';
  const secao = criarSecaoDetalhe(titulo);

  const lista = el('ol', 'det-episodios');
  lista.append(...primeira.lista.map(criarLinhaEpisodio));
  secao.append(lista);

  // "Carregar mais": busca a página seguinte (a API devolve até 100 por vez)
  if (primeira.temMais) {
    const botao = el('button', 'filtro det-mais', 'Carregar mais episódios');
    botao.type = 'button';

    botao.addEventListener('click', async () => {
      botao.disabled = true;
      botao.textContent = 'Carregando...';

      try {
        pagina++;
        const proxima = await buscarEpisodios(id, pagina);
        lista.append(...proxima.lista.map(criarLinhaEpisodio));

        if (proxima.temMais) {
          botao.disabled = false;
          botao.textContent = 'Carregar mais episódios';
        } else {
          botao.remove();
        }
      } catch (error) {
        console.error(error);
        pagina--; // tenta a mesma página no próximo clique
        botao.disabled = false;
        botao.textContent = 'Falha ao carregar. Tentar de novo';
      }
    });

    secao.append(botao);
  }

  return secao;
}


/* ---------- Esqueleto da página de detalhes ---------- */

function criarEsqueletoTopo() {
  const topo = el('section', 'det-topo');
  const conteudo = el('div', 'det-conteudo');

  const poster = criarBlocoEsqueleto('det-poster', null, '340px');

  const info = el('div', 'det-info');
  info.append(
    criarBlocoEsqueleto('esq-linha', '45%', '28px'),   // etiquetas
    criarBlocoEsqueleto('esq-linha', '75%', '48px'),   // título
    criarBlocoEsqueleto('esq-linha', '55%', '22px'),   // gêneros
    criarBlocoEsqueleto('esq-linha', '100%', '14px'),  // sinopse
    criarBlocoEsqueleto('esq-linha', '100%', '14px'),
    criarBlocoEsqueleto('esq-linha', '100%', '14px'),
    criarBlocoEsqueleto('esq-linha', '70%', '14px'),
    criarBlocoEsqueleto('esq-linha', '60%', '40px')    // botões
  );

  conteudo.append(poster, info);
  topo.append(conteudo);
  topo.setAttribute('aria-hidden', 'true');
  return topo;
}

/** Seção com título real e um bloco cinza no lugar do conteúdo. */
function criarSecaoEsqueleto(titulo, altura = 140) {
  const secao = criarSecaoDetalhe(titulo);
  secao.append(criarBlocoEsqueleto('esq-bloco', '100%', `${altura}px`));
  return secao;
}

/**
 * Busca o conteúdo de uma seção e troca o esqueleto por ele.
 * Se não houver conteúdo (ou der erro), a seção some: a página não quebra.
 */
async function preencherSecao(esqueleto, buscarSecao) {
  try {
    const secao = await buscarSecao();
    if (secao) esqueleto.replaceWith(secao);
    else esqueleto.remove();
  } catch (error) {
    console.error(error);
    esqueleto.remove();
  }
}

async function carregarDetalhes() {
  if (!paginaDetalhes) return;

  const id = new URLSearchParams(location.search).get('id');

  if (!id || !/^\d+$/.test(id)) {
    paginaDetalhes.textContent = 'Anime não encontrado. Volte e escolha um anime.';
    return;
  }

  paginaDetalhes.replaceChildren(criarEsqueletoTopo());

  // 1) Dados principais: sem eles a página não existe
  let anime;
  try {
    const json = await buscarJSON(`${API}/anime/${id}`);
    anime = json.data;
    if (!anime) throw new Error('A API não devolveu dados deste anime');
  } catch (error) {
    console.error(error);
    paginaDetalhes.textContent = 'Não foi possível carregar este anime.';
    return;
  }

  document.title = `${anime.title_english ?? anime.title} - Yoru`;

  // 2) Monta a página inteira já com esqueletos nas seções que ainda vão carregar
  const lugares = {
    streaming: criarSecaoEsqueleto('Onde assistir', 56),
    ordem: criarSecaoEsqueleto('Ordem para assistir'),
    episodios: criarSecaoEsqueleto('Episódios'),
    personagens: criarSecaoEsqueleto('Personagens'),
    recomendados: criarSecaoEsqueleto('Você também pode gostar'),
  };

  const trailer = criarSecaoTrailer(anime);

  paginaDetalhes.replaceChildren(
    criarTopoDetalhes(anime),
    lugares.streaming,
    ...(trailer ? [trailer] : []),
    lugares.ordem,
    lugares.episodios,
    lugares.personagens,
    lugares.recomendados
  );

  // 3) Uma seção de cada vez (respeita o limite de requisições da API)
  await preencherSecao(lugares.streaming, () => criarSecaoStreaming(id));
  await preencherSecao(lugares.ordem, () => criarSecaoOrdem(anime));
  await preencherSecao(lugares.episodios, () => criarSecaoEpisodios(anime));

  await preencherSecao(lugares.personagens, async () => {
    const lista = await buscarPersonagens(id);
    return lista.length > 0 ? criarSecaoPersonagens(lista) : null;
  });

  await preencherSecao(lugares.recomendados, async () => {
    const lista = await buscarRecomendadosDoAnime(id);
    return lista.length > 0 ? criarSecaoRecomendados(lista) : null;
  });
}


/* =========================================================
   FAVORITOS
   Ficam salvos no navegador (localStorage): não precisam de login,
   mas valem só neste navegador e neste computador.
   ========================================================= */

const CHAVE_FAVORITOS = 'yoru:favoritos';

const AVISO_ARMAZENAMENTO =
  'O navegador bloqueou o armazenamento do site, então não dá para salvar. ' +
  'Se você abriu o arquivo direto da pasta (endereço começando com file://), ' +
  'abra pelo Live Server do VS Code.';

function lerFavoritos() {
  try {
    const lista = JSON.parse(localStorage.getItem(CHAVE_FAVORITOS) ?? '[]');
    return Array.isArray(lista) ? lista : [];
  } catch {
    return []; // storage bloqueado ou conteúdo estragado
  }
}

/** Devolve true se conseguiu salvar. */
function salvarFavoritos(lista) {
  try {
    localStorage.setItem(CHAVE_FAVORITOS, JSON.stringify(lista));
    return true;
  } catch {
    return false; // aba anônima cheia ou storage bloqueado
  }
}

function ehFavorito(id) {
  return lerFavoritos().some(f => f.mal_id === Number(id));
}

function removerFavorito(id) {
  return salvarFavoritos(lerFavoritos().filter(f => f.mal_id !== Number(id)));
}

/** Liga ou desliga o favorito. Devolve true se conseguiu salvar. */
function alternarFavorito(anime) {
  const id = Number(anime.mal_id);

  if (ehFavorito(id)) return removerFavorito(id);

  const novo = {
    mal_id: id,
    title: anime.title_english ?? anime.title,
    score: anime.score ?? null,
    imagem: pegarCapa(anime),
  };
  return salvarFavoritos([novo, ...lerFavoritos()]);
}

function criarBotaoFavorito(anime) {
  const botao = el('button', 'filtro fav-botao');
  botao.type = 'button';

  const atualizar = () => {
    const favorito = ehFavorito(anime.mal_id);
    botao.classList.toggle('ativo', favorito);
    botao.setAttribute('aria-pressed', String(favorito));
    botao.textContent = favorito ? '♥ Favoritado' : '♡ Favoritar';
  };

  let aviso = null;

  botao.addEventListener('click', () => {
    if (alternarFavorito(anime)) {
      atualizar();
      aviso?.remove();
      aviso = null;
      return;
    }

    botao.textContent = 'Não foi possível salvar';
    console.warn(AVISO_ARMAZENAMENTO);

    if (!aviso) {
      aviso = el('p', 'det-nota', AVISO_ARMAZENAMENTO);
      botao.after(aviso);
    }
  });

  atualizar();
  return botao;
}

/** Coração pequeno que fica por cima do card (fora do link, para não abrir a página ao clicar). */
function criarCoracaoCard(anime) {
  const botao = el('button', 'fav-card');
  botao.type = 'button';

  const atualizar = () => {
    const favorito = ehFavorito(anime.mal_id);
    const nome = anime.title_english ?? anime.title;

    botao.classList.toggle('ativo', favorito);
    botao.setAttribute('aria-pressed', String(favorito));
    botao.setAttribute('aria-label', favorito
      ? `Remover ${nome} dos favoritos`
      : `Adicionar ${nome} aos favoritos`);
    botao.textContent = favorito ? '♥' : '♡';
  };

  botao.addEventListener('click', () => {
    if (alternarFavorito(anime)) {
      atualizar();
    } else {
      botao.textContent = '!';
      botao.title = AVISO_ARMAZENAMENTO;
      console.warn(AVISO_ARMAZENAMENTO);
    }
  });

  atualizar();
  return botao;
}

/** Coloca o card e o coração lado a lado dentro de um envelope. */
function envolverComCoracao(card, anime, comCoracao, classeExtra) {
  if (!comCoracao || !anime.mal_id) return card;

  const envelope = el('div', `card-envelope ${classeExtra}`);
  envelope.append(card, criarCoracaoCard(anime));
  return envelope;
}

/** Card de um favorito, com o botão de remover por cima. */
function criarItemFavorito(favorito, aoRemover) {
  const item = el('div', 'fav-item');

  // Reaproveita o card compacto: monta um "anime" com o que foi guardado
  const anime = {
    mal_id: favorito.mal_id,
    title: favorito.title,
    score: favorito.score,
    images: { jpg: { large_image_url: favorito.imagem } },
  };

  const remover = el('button', 'fav-remover', '✕');
  remover.type = 'button';
  remover.setAttribute('aria-label', `Remover ${favorito.title} dos favoritos`);
  remover.addEventListener('click', () => {
    if (!removerFavorito(favorito.mal_id)) return;
    item.remove();
    aoRemover();
  });

  item.append(montarCardTop(anime, undefined, false), remover);
  return item;
}

/** Página favoritos.html. */
function carregarFavoritos() {
  if (!listaFavoritos) return;

  const atualizar = () => {
    const total = listaFavoritos.querySelectorAll('.fav-item').length;

    if (contagemFavoritos) {
      contagemFavoritos.textContent = total === 1 ? '1 anime salvo' : `${total} animes salvos`;
    }

    if (total === 0) {
      const aviso = el('div', 'fav-vazio');
      aviso.append(el('p', '', 'Você ainda não favoritou nenhum anime.'));

      const a = el('a', 'filtro det-btn', 'Procurar animes');
      a.href = location.pathname.includes('/pages/') ? '../index.html' : 'index.html';
      aviso.append(a);

      listaFavoritos.replaceChildren(aviso);
    }
  };

  const favoritos = lerFavoritos();
  listaFavoritos.replaceChildren(...favoritos.map(f => criarItemFavorito(f, atualizar)));
  atualizar();
}


/* =========================================================
   PAINEL LATERAL (<aside class="painel-lateral"> da home)
   Precisa de <div id="proximas-estreias"></div> dentro do <aside>.
   Para criar outro bloco, copie carregarProximasEstreias e use
   criarItemPainel para montar cada linha.
   ========================================================= */

const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** Data de estreia em texto curto: "05 abr 2027", "abr 2027", "Outono 2027" ou "Data a anunciar". */
function formatarEstreia(anime) {
  const data = anime.aired?.prop?.from;

  if (data?.year) {
    const mes = data.month ? MESES_CURTOS[data.month - 1] : null;
    const dia = data.day && mes ? String(data.day).padStart(2, '0') : null;
    return [dia, mes, data.year].filter(Boolean).join(' ');
  }

  if (anime.season && anime.year) {
    return `${ESTACOES_PT[anime.season] ?? anime.season} ${anime.year}`;
  }
  return 'Data a anunciar';
}

/** Uma linha do painel: capinha, nome e data. */
function criarItemPainel(anime) {
  const item = tornarLink(el('a', 'painel-item'), anime);

  const capa = el('img', 'painel-capa');
  capa.src = pegarCapa(anime);
  capa.alt = '';
  capa.loading = 'lazy';
  capa.onerror = () => { capa.onerror = null; capa.src = SEM_CAPA; };

  const texto = el('div', 'painel-texto');
  texto.append(
    el('strong', 'painel-nome', anime.title_english ?? anime.title),
    el('small', 'painel-info', [formatarEstreia(anime), anime.type].filter(Boolean).join(' · '))
  );

  item.append(capa, texto);
  return item;
}

/** Próximas estreias: os 5 animes ainda não lançados com mais interessados. */
async function carregarProximasEstreias() {
  if (!proximasEstreias) return; // página sem painel

  // Esqueleto enquanto carrega
  proximasEstreias.replaceChildren(...Array.from({ length: 5 }, () =>
    criarBlocoEsqueleto('painel-item-esq', '100%', '68px')));

  try {
    const params = new URLSearchParams({
      status: 'upcoming',
      order_by: 'members',
      sort: 'desc',
      limit: '6',
      sfw: 'true',
    });

    const json = await buscarJSON(`${API}/anime?${params}`);
    const animes = (Array.isArray(json.data) ? json.data : []).slice(0, 5);

    if (animes.length === 0) {
      proximasEstreias.textContent = 'Nenhuma estreia encontrada.';
      return;
    }

    proximasEstreias.replaceChildren(...animes.map(criarItemPainel));
  } catch (error) {
    console.error('Erro ao buscar as próximas estreias:', error);
    proximasEstreias.textContent = 'Não foi possível carregar as estreias.';
  }
}


/* =========================================================
   RODAPÉ
   ========================================================= */

/** Escreve o ano atual onde houver <span data-ano></span>. */
function preencherAno() {
  document.querySelectorAll('[data-ano]').forEach(elemento => {
    elemento.textContent = new Date().getFullYear();
  });
}


/* =========================================================
   TOP 10 (home)
   ========================================================= */

async function carregarTop() {
  if (!topAnime) return;

  mostrarEsqueleto(topAnime, 10);

  try {
    const json = await buscarJSON(`${API}/top/anime`);
    topAnime.replaceChildren(...json.data.slice(0, 10).map(criarCardTop));
  } catch (error) {
    console.error(error);
    topAnime.textContent = 'Não foi possível carregar o top 10.';
  }
}

/* =========================================================
   TOP 10 FILMES (home)
   ========================================================= */
async function carregarTopFilme(){
  if (!topFilme) return;

  mostrarEsqueleto(topFilme, 10);

  try {
    const json = await buscarJSON(`${API}/top/anime?type=movie`);
    topFilme.replaceChildren(...json.data.slice(0, 10).map(criarCardTop));
  } catch (error) {
    console.error(error);
    topFilme.textContent = 'Não foi possível carregar o top 10 de filmes.';
  }
}



/* =========================================================
   RECOMENDAÇÕES (home)
   ========================================================= */

async function carregarRecomendacoes() {
  if (!recomendacoes) return;

  mostrarEsqueleto(recomendacoes, 10);

  try {
    const json = await buscarJSON(`${API}/recommendations/anime`);
    const animes = extrairAnimes(json.data).slice(0, 10);
    recomendacoes.replaceChildren(...animes.map(criarCardTop));
  } catch (error) {
    console.error(error);
    recomendacoes.textContent = 'Não foi possível carregar as recomendações.';
  }
}


/* =========================================================
   LANÇAMENTOS DA TEMPORADA (home, sem limite de quantidade)
   ========================================================= */

async function carregarTemporada() {
  if (!lancamentos) return;

  mostrarEsqueleto(lancamentos, 10);

  try {
    const json = await buscarJSON(`${API}/seasons/now`);
    const animes = extrairAnimes(json.data);

    // a => criarCardTop(a): sem posição, porque aqui não é ranking
    lancamentos.replaceChildren(...animes.map(a => criarCardTop(a)));
  } catch (error) {
    console.error(error);
    lancamentos.textContent = 'Não foi possível carregar os lançamentos.';
  }
}


/* =========================================================
   NOTÍCIAS (página news.html)
   Fonte principal: GET /news (notícias gerais do mundo dos animes).
   Se falhar ou vier vazio, usa /anime/{id}/news dos animes mais populares.
   ========================================================= */

const SUBTITULO_PADRAO = 'Últimas notícias do mundo dos animes';
const SUBTITULO_POPULARES = 'Últimas notícias dos animes mais populares';

/** Só deixa passar links http/https (o link vem da API). */
function linkSeguro(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url) ? url : null;
}

/** Ex.: "27 nov. 2026" */
function formatarData(texto) {
  const data = new Date(texto);
  if (Number.isNaN(data.getTime())) return '';
  return data.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function normalizarNoticia(n) {
  const primeiraTag = Array.isArray(n.tags) ? (n.tags[0]?.name ?? n.tags[0]) : null;

  return {
    titulo: n.title ?? n.headline ?? 'Sem título',
    url: n.url ?? n.link,
    data: n.date ?? n.published_at ?? n.published ?? n.created_at,
    resumo: n.excerpt ?? n.summary ?? n.description,
    imagem: n.images?.jpg?.image_url
      ?? n.images?.webp?.image_url
      ?? n.image_url
      ?? (typeof n.image === 'string' ? n.image : n.image?.url)
      ?? n.thumbnail,
    autor: n.author_username ?? n.author?.name ?? (typeof n.author === 'string' ? n.author : null),
    etiqueta: n.anime ?? (typeof primeiraTag === 'string' ? primeiraTag : null),
  };
}

/** Ordena da mais nova para a mais antiga (sem data vai para o fim). */
function ordenarPorData(lista) {
  const tempo = n => new Date(normalizarNoticia(n).data).getTime() || 0;
  return lista.sort((a, b) => tempo(b) - tempo(a));
}

function criarCardNoticia(noticiaBruta) {
  const noticia = normalizarNoticia(noticiaBruta);
  const card = el('article', 'noticia-card');

  // Imagem (se a notícia tiver)
  if (noticia.imagem) {
    const img = el('img', 'noticia-img');
    img.src = noticia.imagem;
    img.alt = '';
    img.loading = 'lazy';
    img.onerror = () => img.remove();
    card.append(img);
  }

  const corpo = el('div', 'noticia-corpo');

  if (noticia.etiqueta) corpo.append(el('span', 'noticia-anime', noticia.etiqueta));

  // Título (vira link para a notícia original)
  const titulo = el('h3', 'noticia-titulo');
  const url = linkSeguro(noticia.url);
  if (url) {
    const a = el('a', '', noticia.titulo);
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    titulo.append(a);
  } else {
    titulo.textContent = noticia.titulo;
  }

  corpo.append(titulo);
  if (noticia.resumo) corpo.append(el('p', 'noticia-resumo', noticia.resumo));

  // Rodapé: autor · data
  const rodape = [noticia.autor, formatarData(noticia.data)].filter(Boolean).join(' · ');
  if (rodape) corpo.append(el('small', 'noticia-rodape', rodape));

  card.append(corpo);
  return card;
}

/** Cards de notícia vazios enquanto carrega. */
function mostrarEsqueletoNoticias(quantidade = 6) {
  noticias.replaceChildren(...Array.from({ length: quantidade }, () => {
    const card = el('div', 'noticia-card');
    card.setAttribute('aria-hidden', 'true');

    const corpo = el('div', 'noticia-corpo');
    corpo.append(
      criarBlocoEsqueleto('esq-linha', '35%', '14px'),
      criarBlocoEsqueleto('esq-linha', '90%', '18px'),
      criarBlocoEsqueleto('esq-linha', '100%', '12px'),
      criarBlocoEsqueleto('esq-linha', '70%', '12px')
    );

    card.append(criarBlocoEsqueleto('esq-bloco', '100%', '160px'), corpo);
    return card;
  }));
}

function mostrarNoticias(lista, mensagemVazia) {
  if (lista.length === 0) {
    noticias.textContent = mensagemVazia;
    return;
  }
  noticias.replaceChildren(...lista.map(criarCardNoticia));
}

/** Notícias de um anime específico, marcadas com o nome dele. */
async function buscarNoticiasDoAnime(anime) {
  const json = await buscarJSON(`${API}/anime/${anime.mal_id}/news`);
  return (json.data ?? []).map(noticia => ({ ...noticia, anime: anime.title }));
}

/** Plano B: junta as notícias dos animes mais populares. */
async function carregarNoticiasPopulares() {
  if (subtituloNoticias) subtituloNoticias.textContent = SUBTITULO_POPULARES;

  const top = await buscarJSON(`${API}/top/anime`);
  const lista = [];

  // Um anime de cada vez, para não estourar o limite de requisições
  for (const anime of top.data.slice(0, 6)) {
    try {
      lista.push(...await buscarNoticiasDoAnime(anime));
    } catch (error) {
      console.error(error); // um anime falhou: segue com os outros
    }
  }

  mostrarNoticias(ordenarPorData(lista).slice(0, 30), 'Nenhuma notícia encontrada.');
}

/** Feed inicial da página. */
async function carregarNoticias() {
  if (!noticias) return;

  if (subtituloNoticias) subtituloNoticias.textContent = SUBTITULO_PADRAO;
  mostrarEsqueletoNoticias();

  // 1) Tenta o endpoint geral /news
  try {
    const json = await buscarJSON(`${API}/news`);
    console.log('Resposta do /news:', json); // útil para conferir os nomes dos campos

    const lista = Array.isArray(json.data) ? json.data : [];
    if (lista.length > 0) {
      mostrarNoticias(ordenarPorData(lista).slice(0, 30), 'Nenhuma notícia encontrada.');
      return;
    }
    console.warn('/news veio vazio: usando as notícias por anime');
  } catch (error) {
    console.error(error);
  }

  // 2) Plano B
  try {
    await carregarNoticiasPopulares();
  } catch (error) {
    console.error(error);
    noticias.textContent = `Não foi possível carregar as notícias. (${error.message})`;
  }
}

/** Busca pelo nome do anime e mostra as notícias do primeiro resultado. */
formNoticias?.addEventListener('submit', async (event) => {
  event.preventDefault();

  const busca = document.getElementById('busca-noticias-texto').value.trim();

  // Campo vazio: volta para o feed padrão
  if (!busca) {
    carregarNoticias();
    return;
  }

  mostrarEsqueletoNoticias();

  try {
    const json = await buscarJSON(`${API}/anime?q=${encodeURIComponent(busca)}&limit=1`);
    const anime = json.data?.[0];

    if (!anime) {
      noticias.textContent = 'Nenhum anime encontrado.';
      return;
    }

    if (subtituloNoticias) subtituloNoticias.textContent = `Notícias de ${anime.title}`;

    const lista = await buscarNoticiasDoAnime(anime);
    mostrarNoticias(ordenarPorData(lista), `Nenhuma notícia encontrada para ${anime.title}.`);
  } catch (error) {
    console.error(error);
    noticias.textContent = `Não foi possível buscar as notícias. (${error.message})`;
  }
});


/* =========================================================
   CALENDÁRIO SEMANAL (página calendario.html)
   Abas com os 7 dias; clicar em um dia mostra os animes dele.
   ========================================================= */

// Ordem usada pela API nos filtros (segunda = 0 ... domingo = 6)
const DIAS_API = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

// O horário vem no fuso do Japão (UTC+9). Brasília é UTC-3: são 12 horas de diferença.
// (O Brasil não tem mais horário de verão, então a diferença é fixa.)
const JAPAO_PARA_BRASILIA = 12 * 60; // em minutos
const MINUTOS_DIA = 24 * 60;
const MINUTOS_SEMANA = 7 * MINUTOS_DIA;

const doisDigitos = n => String(n).padStart(2, '0');

/**
 * Converte o dia e a hora de exibição (Japão) para o horário de Brasília.
 * Ex.: terça 00:30 no Japão -> segunda 12:30 em Brasília.
 * Se a API não informar o dia, usa o dia do filtro em que o anime apareceu.
 * Se não informar a hora, devolve só o dia.
 */
function converterParaBrasilia(anime, diaDoFiltro) {
  // broadcast.day vem tipo "Mondays": tira o "s" final e procura na lista
  const diaTexto = anime.broadcast?.day?.toLowerCase().replace(/s$/, '');
  let dia = DIAS_API.indexOf(diaTexto);
  if (dia === -1) dia = DIAS_API.indexOf(diaDoFiltro);

  const hora = anime.broadcast?.time; // "23:30"
  if (!hora) return { dia, hora: null };

  const [h, m] = hora.split(':').map(Number);

  // Posição do anime na semana em minutos, já descontando as 12 horas
  let minutos = dia * MINUTOS_DIA + h * 60 + m - JAPAO_PARA_BRASILIA;
  minutos = ((minutos % MINUTOS_SEMANA) + MINUTOS_SEMANA) % MINUTOS_SEMANA; // volta para 0..semana

  const diaBrasilia = Math.floor(minutos / MINUTOS_DIA);
  const resto = minutos % MINUTOS_DIA;

  return {
    dia: diaBrasilia,
    hora: `${doisDigitos(Math.floor(resto / 60))}:${doisDigitos(resto % 60)}`,
  };
}

/** Busca os 7 dias e devolve uma lista por dia de Brasília: [[seg], [ter], ...]. */
async function montarAgenda() {
  const porDia = [[], [], [], [], [], [], []];
  const vistos = new Set();
  let deuCerto = false;

  // Um dia de cada vez, para não estourar o limite de requisições da API
  for (const diaApi of DIAS_API) {
    try {
      const json = await buscarJSON(`${API}/schedules?filter=${diaApi}`);
      deuCerto = true;

      for (const anime of extrairAnimes(json.data)) {
        const id = anime.mal_id ?? anime.title;
        if (vistos.has(id)) continue; // mesmo anime em mais de uma lista
        vistos.add(id);

        const { dia, hora } = converterParaBrasilia(anime, diaApi);
        porDia[dia].push({ anime, hora });
      }
    } catch (error) {
      console.error(error); // um dia falhou: segue com os outros
    }
  }

  if (!deuCerto) throw new Error('Nenhum dia da agenda carregou');

  // Ordena pelo horário (quem não tem horário vai para o fim)
  porDia.forEach(lista => {
    lista.sort((a, b) => (a.hora ?? '99:99').localeCompare(b.hora ?? '99:99'));
  });

  return porDia;
}

// Guarda a agenda pronta (ou a busca em andamento) para não repetir
let agendaPromise = null;

function carregarAgenda() {
  agendaPromise ??= montarAgenda().catch(error => {
    agendaPromise = null; // permite tentar de novo no próximo clique
    throw error;
  });
  return agendaPromise;
}

/** Seleciona um dia: marca a aba e mostra os animes daquele dia. */
async function selecionarDia(botao) {
  diasBotoes.forEach(b => b.classList.toggle('ativo', b === botao));

  mostrarEsqueleto(listaDia, 10);

  try {
    const agenda = await carregarAgenda();

    // Se a pessoa clicou em outro dia enquanto carregava, ignora este resultado
    if (!botao.classList.contains('ativo')) return;

    const indice = [...diasBotoes].indexOf(botao);
    const itens = agenda[indice];

    if (itens.length === 0) {
      listaDia.textContent = 'Nenhum anime neste dia.';
      return;
    }

    // Etiqueta da direita = horário de Brasília
    listaDia.replaceChildren(
      ...itens.map(({ anime, hora }) => montarCardTop(anime, hora))
    );
  } catch (error) {
    console.error(error);
    listaDia.textContent = 'Não foi possível carregar os lançamentos.';
  }
}

function iniciarCalendario() {
  if (!listaDia || diasBotoes.length === 0) return;

  const hoje = new Date();
  const posicaoHoje = (hoje.getDay() + 6) % 7; // segunda = 0 ... domingo = 6

  // Segunda-feira desta semana
  const segunda = new Date(hoje);
  segunda.setDate(hoje.getDate() - posicaoHoje);

  diasBotoes.forEach((botao, i) => {
    // Escreve o número do dia (30, 1, 2...) dentro do <strong>
    const data = new Date(segunda);
    data.setDate(segunda.getDate() + i);
    botao.querySelector('strong').textContent = data.getDate();

    botao.addEventListener('click', () => selecionarDia(botao));
  });

  // Começa no dia de hoje
  selecionarDia(diasBotoes[posicaoHoje]);
}


/* =========================================================
   BUSCA (home)
   O formulário usa o texto digitado e os filtros escolhidos.
   ========================================================= */

formBusca?.addEventListener('submit', (event) => {
  event.preventDefault(); // evita recarregar a página
  buscarAnimes();
});


/* =========================================================
   NAVEGAÇÃO
   ========================================================= */

botaoCalendario?.addEventListener('click', () => {
  window.location.href = './pages/calendario.html';
});

botaoNoticias?.addEventListener('click', () => {
  window.location.href = './pages/news.html';
});


/* =========================================================
   INICIALIZAÇÃO
   Cada função confere sozinha se a página tem o que ela precisa.
   ========================================================= */

iniciarFiltros();
carregarDestaques();
carregarTop();
carregarTopFilme();
carregarRecomendacoes();
carregarTemporada();
iniciarCalendario();
carregarNoticias();
carregarDetalhes();
carregarFavoritos();
carregarProximasEstreias();
preencherAno();