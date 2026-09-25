// ============================================================================
// js/api.js
// Este arquivo é carregado em TODAS as páginas do site (veja a tag <script>
// no final de cada .html). Ele cuida de duas coisas:
//   1) Sessao: guardar/ler quem está logado, usando o localStorage do navegador
//      (uma "gaveta" onde o navegador guarda dados mesmo depois de fechar a aba).
//   2) apiFetch: uma função para conversar com o backend (fazer requisições HTTP).
// ============================================================================

// Prefixo usado em toda chamada à API. Como o frontend é servido pelo MESMO
// servidor Express que a API, não precisamos colocar "http://localhost:3000"
// aqui — só o caminho relativo já funciona.
const API_URL = "/api";

// "Sessao" é um objeto comum do JavaScript, usado aqui como um pequeno
// "gerenciador de login" reaproveitado em todas as páginas.
const Sessao = {
  // Salva o usuário e o token no localStorage, depois de um login/cadastro bem-sucedido.
  // localStorage só guarda texto, por isso usamos JSON.stringify para converter
  // o objeto "usuario" em uma string antes de salvar.
  salvar(usuario, token) {
    localStorage.setItem("equipets_token", token);
    localStorage.setItem("equipets_usuario", JSON.stringify(usuario));
  },
  // Lê o usuário salvo (ou null, se ninguém estiver logado).
  usuario() {
    const raw = localStorage.getItem("equipets_usuario");
    // JSON.parse faz o processo inverso do stringify: transforma a string de volta em objeto.
    return raw ? JSON.parse(raw) : null;
  },
  // Lê o token salvo.
  token() {
    return localStorage.getItem("equipets_token");
  },
  // Retorna true/false: existe um token salvo?
  logado() {
    return !!this.token(); // "!!" transforma qualquer valor em true/false
  },
  // Retorna true se o usuário logado for do tipo "ong".
  ehOng() {
    const u = this.usuario();
    return u?.papel === "ong";
  },
  // Remove os dados de login (usado no botão "Sair").
  sair() {
    localStorage.removeItem("equipets_token");
    localStorage.removeItem("equipets_usuario");
  },
};

// ---------- Função central para chamar a API ----------
// "async function" significa que essa função pode usar "await" dentro dela,
// para esperar operações demoradas (como uma requisição de rede) terminarem
// sem travar o restante da página.
async function apiFetch(caminho, opcoes = {}) {
  // Quando o corpo da requisição é um FormData (usado no upload de fotos de
  // pets), NÃO podemos definir manualmente o Content-Type: o navegador
  // precisa gerar sozinho um cabeçalho especial com um "boundary" (um
  // separador único entre os campos do formulário). Se a gente forçar
  // "application/json" nesse caso, o upload quebra silenciosamente.
  const usaFormData = opcoes.body instanceof FormData;

  const headers = {
    ...(usaFormData ? {} : { "Content-Type": "application/json" }),
    ...(opcoes.headers || {}),
  };

  // Se existir um token salvo, anexamos no cabeçalho Authorization.
  // É assim que o backend (middleware "autenticar") sabe quem está fazendo a requisição.
  if (Sessao.token()) headers["Authorization"] = `Bearer ${Sessao.token()}`;

  // fetch() é a função nativa do navegador para fazer requisições HTTP.
  // "await" pausa a execução aqui até a resposta do servidor chegar.
  const resposta = await fetch(`${API_URL}${caminho}`, { ...opcoes, headers });

  // Tentamos converter a resposta para JSON. Se der erro (ex: resposta vazia),
  // usamos um objeto vazio no lugar, para não quebrar o código.
  const dados = await resposta.json().catch(() => ({}));

  // resposta.ok é true para códigos de status 200-299 (sucesso).
  // Se não for "ok", lançamos um erro com a mensagem que o backend mandou
  // (ou uma mensagem genérica, se não tiver).
  if (!resposta.ok) {
    // Status 401 = "não autorizado". Se ISSO aconteceu numa requisição que
    // mandou um token (ou seja, a pessoa estava logada), o motivo mais provável
    // é que o token expirou (passaram os 7 dias) ou ficou inválido de outra forma.
    // Sem esse tratamento, o usuário continuaria "logado" na tela (o nome dele
    // ainda apareceria na navbar), mas toda ação continuaria falhando — bem confuso.
    // Aqui a gente limpa a sessão automaticamente e manda a pessoa para o login.
    if (resposta.status === 401 && Sessao.logado()) {
      Sessao.sair();
      const paginaAtual = window.location.pathname;
      // Evita um "loop" de redirecionamento se o próprio login/cadastro
      // devolver 401 por outro motivo (ex: senha errada).
      if (!paginaAtual.includes("/login.html") && !paginaAtual.includes("/cadastro.html")) {
        window.location.href = "/pages/login.html";
      }
    }
    throw new Error(dados.erro || "Ocorreu um erro ao comunicar com o servidor.");
  }
  return dados;
}

// ---------- Monta a barra de navegação conforme o usuário está logado ou não ----------
function montarNavbar() {
  // Cada página tem uma <div id="nav-area-usuario"></div> vazia no HTML.
  // Aqui a gente PREENCHE ela dinamicamente via JavaScript.
  const area = document.getElementById("nav-area-usuario");
  if (!area) return; // se a página não tiver essa div, não faz nada

  if (Sessao.logado()) {
    const u = Sessao.usuario();
    // Se for ONG, mostra link para o painel da ONG; se for adotante, mostra
    // link para "minhas solicitações".
    const painelLink = u.papel === "ong"
      ? `<a href="/pages/ong-dashboard.html" class="hover:text-emerald-600">Painel da ONG</a>`
      : `<a href="/pages/minhas-solicitacoes.html" class="hover:text-emerald-600">Minhas solicitações</a>`;

    // template string (crase `) permite montar HTML como texto, interpolando
    // variáveis com ${...}. innerHTML substitui o conteúdo da div por esse HTML.
    area.innerHTML = `
      <span class="text-sm text-gray-600 hidden sm:inline">Olá, ${u.nome.split(" ")[0]}</span>
      ${painelLink}
      <button id="btn-sair" class="text-sm text-white bg-gray-800 hover:bg-gray-900 px-3 py-1.5 rounded-lg">Sair</button>
    `;

    // Como o botão "Sair" acabou de ser criado dinamicamente, precisamos
    // buscar ele de novo no DOM e "escutar" o clique nele.
    document.getElementById("btn-sair").addEventListener("click", () => {
      Sessao.sair();
      window.location.href = "/index.html"; // redireciona para a home
    });
  } else {
    // Se ninguém estiver logado, mostra links de Entrar/Criar conta.
    area.innerHTML = `
      <a href="/pages/login.html" class="hover:text-emerald-600">Entrar</a>
      <a href="/pages/cadastro.html" class="text-sm text-white bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 rounded-lg">Criar conta</a>
    `;
  }
}

// "DOMContentLoaded" dispara assim que o HTML da página termina de carregar
// (sem precisar esperar imagens etc.). É aqui que chamamos montarNavbar()
// automaticamente em toda página que incluir este arquivo.
document.addEventListener("DOMContentLoaded", montarNavbar);
