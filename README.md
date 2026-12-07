<h1 align="center">🌙 Yoru</h1>

<p align="center">
  Buscador de animes com filtros, calendário semanal, notícias e favoritos.<br>
  Projeto pessoal feito com HTML, CSS e JavaScript puro, consumindo uma API REST.
</p>

<p align="center">
  <img alt="HTML5" src="https://img.shields.io/badge/HTML5-E34F26?style=flat&logo=html5&logoColor=white">
  <img alt="CSS3" src="https://img.shields.io/badge/CSS3-1572B6?style=flat&logo=css3&logoColor=white">
  <img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-F7DF1E?style=flat&logo=javascript&logoColor=black">
</p>

---

## ✨ Funcionalidades

**Descobrir**
- Carrossel de destaques com os animes da temporada, com troca automática, setas e arraste no celular
- Top 10, recomendações e lançamentos da temporada
- Painel lateral com as próximas estreias
- Busca por nome com filtros de **gênero, tema, temporada, tipo e status**, usados em conjunto

**Acompanhar**
- Calendário semanal, com o dia de hoje já selecionado e horários convertidos para o **horário de Brasília**
- Página de notícias do mundo dos animes, com busca por anime

**Página de detalhes de cada anime**
- Sinopse completa, nota, gêneros, estúdio, duração e classificação
- Trailer (o vídeo só carrega quando você clica)
- Onde assistir
- **Ordem para assistir**, seguindo a corrente de prequelas e continuações
- Lista de episódios com paginação ("Carregar mais")
- Personagens, dubladores e animes recomendados

**Experiência de uso**
- Favoritos salvos no navegador, com página própria
- Carregamento com **esqueleto** (skeleton) em todas as listas
- Layout responsivo e respeito à preferência de menos animações do sistema

## 🛠️ Tecnologias utilizadas

- **HTML5:** estrutura das páginas.
- **CSS3:** estilização e responsividade.
- **JavaScript (ES6+):** lógica, interatividade e manipulação dinâmica do DOM.
- **Fetch API:** requisições HTTP e consumo de dados externos.
- **JSON:** processamento dos dados recebidos.
- **Tenrai API:** fonte dos dados de animes.
- **Bootstrap 5.3.8:** componentes e layout.
- **Git e GitHub:** versionamento do código.
- **Vercel:** hospedagem e publicação.

## 🧠 Decisões técnicas

- **Cache de requisições:** cada URL é pedida uma única vez, o que poupa o limite da API quando duas partes da página usam os mesmos dados.
- **Requisições em fila:** nos trechos que precisam de várias chamadas (calendário, ordem para assistir), elas são feitas uma de cada vez para respeitar o limite de requisições por segundo.
- **Falha parcial:** se uma seção da página falhar, ela some e o resto continua funcionando.
- **Segurança:** os elementos são criados com `createElement` e `textContent`, sem `innerHTML` com dados da API, e só links `http` e `https` são aceitos.
- **Fuso horário:** a API informa o horário de exibição no fuso do Japão. O cálculo para Brasília também acerta o dia, já que um anime das 00h30 de terça no Japão passa às 12h30 de segunda aqui.
- **Um único `script.js` para todas as páginas:** cada função confere se os elementos dela existem antes de rodar.

## 🚀 Como rodar localmente

Não precisa instalar nada. Só é preciso abrir por um servidor local, porque alguns navegadores bloqueiam `localStorage` e requisições quando o arquivo é aberto direto da pasta.

```bash
# 1. Clone o repositório
git clone https://github.com/SEU-USUARIO/yoru.git
cd yoru

# 2. Abra com um servidor local, por exemplo:
python -m http.server 5500
# e acesse http://localhost:5500
```

Se você usa o VS Code, a extensão **Live Server** faz o mesmo: clique com o botão direito no `index.html` e escolha *Open with Live Server*.

## 📁 Estrutura

```
yoru/
├── index.html
├── css/
│   └── style.css
├── JS/
│   └── script.js
├── img/
│   ├── logo-nav.png
│   └── favicon.png
└── pages/
    ├── anime.html        # detalhes de um anime (anime.html?id=...)
    ├── calendario.html
    ├── favoritos.html
    └── news.html
```

## ⚠️ Limitações

- Sinopses e notícias vêm em inglês, como na fonte dos dados.
- Os favoritos ficam salvos só no navegador em que foram criados.
- A lista de "onde assistir" não considera o país do usuário.
- Depende de uma API de terceiros não oficial, que pode mudar ou ficar fora do ar.

## 🗺️ Próximos passos

- [ ] Back-end próprio em **Python (FastAPI)** com banco de dados, para guardar os favoritos por usuário
- [ ] Salvar a busca e os filtros no endereço da página, para poder compartilhar o resultado
- [ ] Testes automatizados

## 📄 Créditos

- Dados e imagens: [MyAnimeList](https://myanimelist.net/), acessados pela [Tenrai API](https://api.tenrai.org/documentation). As capas e os trailers pertencem aos seus respectivos detentores.
- Projeto pessoal, sem fins comerciais e sem vínculo com o MyAnimeList.

## 👩‍💻 Autora

**Leticia Vitória**

[LinkedIn](https://www.linkedin.com/in/SEU-PERFIL) · [GitHub](https://github.com/SEU-USUARIO)

|---|---|---|
| ![](docs/home.png) | ![](docs/detalhes.png) | ![](docs/calendario.png) |

Um GIF curto (10 a 15 segundos) mostrando busca, detalhes e favoritos costuma chamar mais atenção que prints parados.
-->
