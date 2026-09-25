// ============================================================================
// tests/api.test.js
// Testes automatizados das principais rotas da API. Usamos o test runner que
// já vem DENTRO do Node.js ("node:test"), então não é preciso instalar Jest,
// Mocha ou qualquer outra biblioteca extra de testes.
//
// Rodar com: npm test
//
// Cada teste sobe uma cópia do app Express numa porta temporária, usando um
// banco SQLite EM MEMÓRIA (":memory:") — ou seja, os dados somem assim que os
// testes terminam, e o banco real (equipets.sqlite) nunca é tocado.
// ============================================================================

const { test, before, after, describe } = require("node:test");
const assert = require("node:assert/strict");

// IMPORTANTE: estas duas linhas precisam rodar ANTES de importar "../app",
// porque database.js lê essas variáveis de ambiente assim que é carregado
// pela primeira vez (e o Node "guarda em cache" os módulos já carregados).
process.env.DB_PATH = ":memory:";
process.env.JWT_SECRET = "chave_de_teste_nao_usar_em_producao";

const app = require("../app");

let servidor; // referência ao servidor HTTP, para conseguirmos fechá-lo depois
let baseUrl;  // ex: "http://localhost:54321"

// "before" roda UMA VEZ, antes de todos os testes deste arquivo.
before(async () => {
  // Passar 0 como porta pede ao sistema operacional para escolher uma porta
  // livre qualquer — assim não corremos o risco de conflitar com a porta 3000
  // (que pode já estar em uso pelo "npm start" rodando em outro terminal).
  await new Promise((resolve) => {
    servidor = app.listen(0, () => {
      const { port } = servidor.address();
      baseUrl = `http://localhost:${port}`;
      resolve();
    });
  });
});

// "after" roda UMA VEZ, depois de todos os testes — fecha o servidor de teste
// para o processo do Node conseguir terminar sozinho.
after(async () => {
  await new Promise((resolve) => servidor.close(resolve));
});

// Função auxiliar para chamar a API nos testes — bem parecida com o apiFetch()
// que existe no frontend (js/api.js), só que mais simples.
async function chamar(caminho, opcoes = {}) {
  const resposta = await fetch(`${baseUrl}${caminho}`, {
    ...opcoes,
    headers: { "Content-Type": "application/json", ...(opcoes.headers || {}) },
  });
  const dados = await resposta.json().catch(() => ({}));
  return { status: resposta.status, dados };
}

// ============================================================================
// Bloco de testes: autenticação (cadastro e login)
// ============================================================================
describe("Autenticação", () => {
  test("cadastra um adotante com sucesso", async () => {
    const { status, dados } = await chamar("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        nome: "Adotante Teste",
        email: "adotante.teste@ex.com",
        senha: "123456",
        papel: "adotante",
      }),
    });
    assert.equal(status, 201);
    assert.ok(dados.token, "deveria retornar um token de acesso");
    assert.equal(dados.usuario.papel, "adotante");
  });

  test("não permite cadastro com e-mail repetido", async () => {
    const { status } = await chamar("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        nome: "Duplicado",
        email: "adotante.teste@ex.com", // mesmo e-mail do teste anterior
        senha: "123456",
        papel: "adotante",
      }),
    });
    assert.equal(status, 409); // 409 = conflito
  });

  test("recusa login com senha errada", async () => {
    const { status } = await chamar("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "adotante.teste@ex.com", senha: "senha-errada" }),
    });
    assert.equal(status, 401);
  });

  test("login com senha correta retorna token", async () => {
    const { status, dados } = await chamar("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "adotante.teste@ex.com", senha: "123456" }),
    });
    assert.equal(status, 200);
    assert.ok(dados.token);
  });
});

// ============================================================================
// Bloco de testes: pets e o fluxo completo de uma solicitação de adoção
// ============================================================================
describe("Pets e solicitações de adoção", () => {
  // Variáveis compartilhadas entre os testes DESTE bloco (preenchidas no "before").
  let tokenOng, tokenAdotante, petId, solicitacaoId;

  before(async () => {
    // Cria uma ONG de teste.
    const ong = await chamar("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        nome: "ONG Teste", email: "ong.teste@ex.com", senha: "123456", papel: "ong",
        nome_instituicao: "ONG Teste",
      }),
    });
    tokenOng = ong.dados.token;

    // Cria um adotante de teste, já com perfil "compatível" (usado no cálculo do score).
    const adotante = await chamar("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        nome: "Fulano", email: "fulano.teste@ex.com", senha: "123456", papel: "adotante",
        tipo_moradia: "casa", tem_area_externa: true,
        rotina: "muito_tempo", experiencia_com_pets: "muita",
      }),
    });
    tokenAdotante = adotante.dados.token;
  });

  test("ONG consegue cadastrar um pet", async () => {
    const { status, dados } = await chamar("/api/pets", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenOng}` },
      body: JSON.stringify({ nome: "Rex", especie: "cachorro", porte: "medio" }),
    });
    assert.equal(status, 201);
    assert.equal(dados.nome, "Rex");
    assert.equal(dados.status, "disponivel");
    petId = dados.id; // guardamos para usar nos próximos testes
  });

  test("adotante NÃO consegue cadastrar pet (403 - proibido)", async () => {
    const { status } = await chamar("/api/pets", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdotante}` },
      body: JSON.stringify({ nome: "Outro", especie: "gato" }),
    });
    assert.equal(status, 403);
  });

  test("cadastro sem token retorna 401 (não autenticado)", async () => {
    const { status } = await chamar("/api/pets", {
      method: "POST",
      body: JSON.stringify({ nome: "SemToken", especie: "gato" }),
    });
    assert.equal(status, 401);
  });

  test("listagem pública mostra o pet cadastrado", async () => {
    // Desde que a paginação foi adicionada, GET /api/pets devolve um objeto
    // { pets, total, pagina, porPagina, totalPaginas } — não mais um array puro.
    const { status, dados } = await chamar("/api/pets");
    assert.equal(status, 200);
    assert.ok(Array.isArray(dados.pets), "a resposta deveria ter um array em 'pets'");
    assert.ok(dados.pets.some((p) => p.id === petId), "o pet recém-criado deveria aparecer na listagem");
    assert.ok(dados.total >= 1);
  });

  test("paginação: porPagina=1 traz só 1 pet por página", async () => {
    const { status, dados } = await chamar("/api/pets?porPagina=1&pagina=1");
    assert.equal(status, 200);
    assert.equal(dados.pets.length, 1);
    // Com 1 pet por página, o total de páginas é igual ao total de pets.
    assert.equal(dados.totalPaginas, dados.total);
  });

  test("adotante consegue solicitar adoção do pet", async () => {
    const { status, dados } = await chamar("/api/adocoes", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdotante}` },
      body: JSON.stringify({ pet_id: petId, mensagem: "Quero muito adotar!" }),
    });
    assert.equal(status, 201);
    // O score de compatibilidade precisa estar dentro da faixa esperada (0 a 100).
    assert.ok(dados.score_compatibilidade >= 0 && dados.score_compatibilidade <= 100);
    solicitacaoId = dados.id;
  });

  test("não é possível solicitar o mesmo pet duas vezes seguidas", async () => {
    const { status } = await chamar("/api/adocoes", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAdotante}` },
      body: JSON.stringify({ pet_id: petId, mensagem: "De novo!" }),
    });
    assert.equal(status, 400); // pet já não está mais "disponivel"
  });

  test("pet fica com status em_processo após a solicitação", async () => {
    const { dados } = await chamar(`/api/pets/${petId}`);
    assert.equal(dados.status, "em_processo");
  });

  test("ONG vê a solicitação recebida", async () => {
    const { status, dados } = await chamar("/api/adocoes/recebidas", {
      headers: { Authorization: `Bearer ${tokenOng}` },
    });
    assert.equal(status, 200);
    assert.ok(dados.some((s) => s.id === solicitacaoId));
  });

  test("ONG aprova a solicitação e o pet passa para adotado", async () => {
    const { status } = await chamar(`/api/adocoes/${solicitacaoId}/status`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${tokenOng}` },
      body: JSON.stringify({ status: "aprovado" }),
    });
    assert.equal(status, 200);

    const { dados: pet } = await chamar(`/api/pets/${petId}`);
    assert.equal(pet.status, "adotado");
  });

  test("estatísticas da ONG refletem 1 pet adotado", async () => {
    const { status, dados } = await chamar("/api/ong/estatisticas", {
      headers: { Authorization: `Bearer ${tokenOng}` },
    });
    assert.equal(status, 200);
    assert.equal(dados.adotados, 1);
    assert.equal(dados.totalPets, 1);
  });
});
