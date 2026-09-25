// ============================================================================
// js/cartoes-pets.js
// Funções para desenhar (renderizar) os "cards" de pets em uma grade,
// reaproveitadas na home (index.html) e na página de listagem (pets.html).
// ============================================================================

// Retorna um emoji conforme a espécie do pet, para usar como "imagem" quando
// o pet não tem foto cadastrada.
function iconeEspecie(especie) {
  if (especie === "cachorro") return "🐶";
  if (especie === "gato") return "🐱";
  return "🐾";
}

// Retorna o texto e a classe de cor (Tailwind) do "selinho" de status do pet.
function rotuloStatus(status) {
  const mapa = {
    disponivel:  { texto: "Disponível",   classe: "bg-emerald-100 text-emerald-700" },
    em_processo: { texto: "Em processo",  classe: "bg-amber-100 text-amber-700" },
    adotado:     { texto: "Adotado",      classe: "bg-gray-200 text-gray-600" },
  };
  // Se o status não estiver no mapa por algum motivo, cai no "disponivel" como padrão.
  return mapa[status] || mapa.disponivel;
}

// Recebe UM objeto "pet" (vindo da API) e devolve o HTML (como string) do card dele.
function cartaoPet(pet) {
  const statusInfo = rotuloStatus(pet.status);
  const idadeTexto = pet.idade_anos != null ? `${pet.idade_anos} ano(s)` : "idade não informada";

  // Se o pet tiver uma foto_url válida (não vazia), usamos ela; senão, "foto" = null
  // e mais abaixo mostramos o emoji no lugar.
  const foto = pet.foto_url && pet.foto_url.trim() !== "" ? pet.foto_url : null;

  // O card inteiro é um link <a> clicável que leva para a página de detalhe do pet,
  // passando o id dele como parâmetro na URL (?id=...).
  return `
    <a href="/pages/pet-detalhe.html?id=${pet.id}"
       class="block bg-white rounded-2xl shadow-sm hover:shadow-md transition overflow-hidden border border-gray-100">
      <div class="h-48 bg-emerald-50 flex items-center justify-center text-6xl">
        ${foto ? `<img src="${foto}" alt="${pet.nome}" class="h-full w-full object-cover">` : iconeEspecie(pet.especie)}
      </div>
      <div class="p-4">
        <div class="flex items-center justify-between mb-1">
          <h3 class="font-semibold text-lg text-gray-800">${pet.nome}</h3>
          <span class="text-xs px-2 py-1 rounded-full ${statusInfo.classe}">${statusInfo.texto}</span>
        </div>
        <p class="text-sm text-gray-500 mb-2">${pet.raca || "SRD"} · ${idadeTexto} · ${pet.porte || "porte não informado"}</p>
        <p class="text-sm text-gray-600 line-clamp-2">${pet.descricao || "Sem descrição."}</p>
        <p class="text-xs text-gray-400 mt-3">📍 ${pet.nome_instituicao || pet.ong_cidade || ""} ${pet.ong_cidade ? "- " + pet.ong_cidade : ""}</p>
      </div>
    </a>
  `;
}

// Função "principal" desse arquivo: busca os pets na API e preenche uma grade na tela.
// elementoId = id da <div> onde os cards vão entrar
// filtros    = objeto com filtros opcionais (ex: { especie: "gato", pagina: 2 })
// limite     = número máximo de pets a mostrar (usado na home, para não mostrar todos)
// Retorna o objeto de resposta da API (com total/pagina/totalPaginas), para
// quem chamou poder montar os controles de paginação, se precisar.
async function carregarPetsEmGrade(elementoId, filtros = {}, limite = null) {
  const container = document.getElementById(elementoId);
  if (!container) return null;

  // Enquanto os dados não chegam, mostramos uma mensagem de "carregando".
  container.innerHTML = `<p class="col-span-full text-center text-gray-400 py-10">Carregando pets...</p>`;

  // URLSearchParams transforma o objeto de filtros em uma string tipo
  // "especie=gato&pagina=2", pronta para colar na URL da API.
  const params = new URLSearchParams(filtros).toString();

  try {
    // A API agora devolve um OBJETO: { pets, total, pagina, porPagina, totalPaginas }
    // — não mais só um array de pets como antes.
    const resposta = await apiFetch(`/pets${params ? "?" + params : ""}`);
    let pets = resposta.pets;

    // Se foi passado um "limite" (usado na home), cortamos o array para
    // mostrar só os primeiros N pets da página atual.
    if (limite) pets = pets.slice(0, limite);

    if (pets.length === 0) {
      container.innerHTML = `<p class="col-span-full text-center text-gray-400 py-10">Nenhum pet encontrado com esses filtros.</p>`;
      return resposta;
    }

    // .map(cartaoPet) chama cartaoPet(pet) para CADA pet do array, gerando um
    // array de strings HTML. .join("") junta tudo em uma única string,
    // que finalmente colocamos dentro do container.
    container.innerHTML = pets.map(cartaoPet).join("");

    return resposta; // devolve os metadados de paginação para quem chamou
  } catch (err) {
    // Se apiFetch lançar um erro (ex: servidor fora do ar), mostramos a mensagem.
    container.innerHTML = `<p class="col-span-full text-center text-red-500 py-10">Erro ao carregar pets: ${err.message}</p>`;
    return null;
  }
}
