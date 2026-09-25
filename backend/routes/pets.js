// ============================================================================
// routes/pets.js
// Rotas para listar, ver detalhes, cadastrar, editar e excluir pets —
// agora incluindo upload real de foto (via multer), no lugar de só aceitar
// uma URL de imagem.
// ============================================================================

const express = require("express");
const fs = require("fs");
const path = require("path");
const db = require("../db/database");
const { autenticar, apenasOng } = require("../middleware/auth");
const upload = require("../middleware/upload");

const router = express.Router();

// ---------- Funções auxiliares ----------

// Converte valores que podem chegar como boolean (true/false, quando vêm de
// JSON) OU como string (quando vêm de um formulário multipart/form-data,
// usado no upload de foto) para 0 ou 1, que é como o SQLite guarda booleanos.
function paraBit(valor) {
  if (valor === undefined || valor === null) return 0;
  if (typeof valor === "boolean") return valor ? 1 : 0;
  return valor === "1" || valor === "true" || valor === "on" ? 1 : 0;
}

// Quando o campo de foto vem vazio (usuário não escolheu nenhum arquivo),
// o navegador ainda assim manda um "arquivo" de tamanho 0 dentro do formulário.
// Esta função detecta esse caso, apaga esse arquivo vazio do disco (para não
// acumular lixo na pasta uploads/) e retorna null, como se nada tivesse sido enviado.
function arquivoRecebido(req) {
  if (!req.file) return null;
  if (req.file.size === 0) {
    fs.unlink(req.file.path, () => {}); // apaga em segundo plano; ignora erro
    return null;
  }
  return req.file;
}

// ============================================================================
// GET /api/pets  →  lista pública de pets, com filtros opcionais via query
// string, e agora também com PAGINAÇÃO (para catálogos maiores).
// Exemplos de uso: /api/pets?especie=cachorro&pagina=2
// ============================================================================
router.get("/", (req, res) => {
  const { especie, porte, sexo, srd, status, cidade } = req.query;

  // ---- Paginação ----
  // porPagina: quantos pets mostrar por página (padrão 9). Limitamos entre
  // 1 e 50 para impedir que alguém peça "porPagina=999999" e sobrecarregue o servidor.
  const porPagina = Math.min(Math.max(Number(req.query.porPagina) || 9, 1), 50);
  // pagina: qual página o cliente está pedindo (a primeira página é a "1", não "0").
  const pagina = Math.max(Number(req.query.pagina) || 1, 1);
  // offset = quantas linhas "pular" antes de começar a trazer resultados.
  // Ex: página 1 → offset 0 (não pula nada); página 2 com 9 por página → offset 9.
  const offset = (pagina - 1) * porPagina;

  // Montamos as condições do WHERE separado do SELECT, porque vamos
  // reaproveitar as MESMAS condições em duas consultas: uma para contar o
  // total de pets (sem LIMIT) e outra para buscar só os da página atual.
  let condicoes = " WHERE 1=1";
  const params = [];

  condicoes += " AND p.status = ?";
  params.push(status || "disponivel");

  if (especie) { condicoes += " AND p.especie = ?"; params.push(especie); }
  if (porte)   { condicoes += " AND p.porte = ?";   params.push(porte);   }
  if (sexo)    { condicoes += " AND p.sexo = ?";    params.push(sexo);    }
  if (srd === "1") { condicoes += " AND p.srd = 1"; }
  if (cidade)  { condicoes += " AND u.cidade LIKE ?"; params.push(`%${cidade}%`); }

  // Primeiro descobrimos quantos pets EXISTEM NO TOTAL com esses filtros
  // (sem limitar a página), para o frontend saber quantas páginas mostrar.
  const total = db.prepare(`
    SELECT COUNT(*) AS n FROM pets p JOIN usuarios u ON u.id = p.ong_id ${condicoes}
  `).get(...params).n;

  // Agora buscamos só os pets DA PÁGINA ATUAL.
  // LIMIT ? OFFSET ? é o comando SQL que faz a "paginação" de verdade:
  // LIMIT = quantas linhas trazer, OFFSET = a partir de qual linha.
  const pets = db.prepare(`
    SELECT p.*, u.nome_instituicao, u.cidade AS ong_cidade, u.estado AS ong_estado
    FROM pets p
    JOIN usuarios u ON u.id = p.ong_id
    ${condicoes}
    ORDER BY p.criado_em DESC
    LIMIT ? OFFSET ?
  `).all(...params, porPagina, offset);

  // Math.ceil arredonda pra cima: se tem 10 pets e 9 por página, dá 2 páginas
  // (a segunda com só 1 pet). Math.max(..., 1) garante que sempre existe pelo
  // menos 1 página, mesmo com 0 resultados (evita "página 0 de 0" estranho).
  const totalPaginas = Math.max(Math.ceil(total / porPagina), 1);

  // Note que agora devolvemos um OBJETO (com metadados de paginação), e não
  // mais só um array de pets como antes. O frontend (js/cartoes-pets.js)
  // já está preparado para ler esse novo formato.
  res.json({ pets, total, pagina, porPagina, totalPaginas });
});

// ============================================================================
// GET /api/pets/ong/meus  →  pets da ONG logada (painel)
// ============================================================================
router.get("/ong/meus", autenticar, apenasOng, (req, res) => {
  const pets = db.prepare("SELECT * FROM pets WHERE ong_id = ? ORDER BY criado_em DESC").all(req.usuario.id);
  res.json(pets);
});

// ============================================================================
// GET /api/pets/:id  →  detalhes de um único pet
// ============================================================================
router.get("/:id", (req, res) => {
  const pet = db.prepare(`
    SELECT p.*, u.nome_instituicao, u.cidade AS ong_cidade, u.estado AS ong_estado,
           u.telefone AS ong_telefone, u.email AS ong_email
    FROM pets p JOIN usuarios u ON u.id = p.ong_id
    WHERE p.id = ?
  `).get(req.params.id);

  if (!pet) return res.status(404).json({ erro: "Pet não encontrado." });
  res.json(pet);
});

// ============================================================================
// POST /api/pets  →  cadastra um novo pet (só ONG)
// upload.single("foto") processa o arquivo enviado no campo "foto" do
// formulário ANTES da nossa função rodar, deixando os dados prontos em
// req.file (o arquivo) e req.body (os demais campos de texto).
// ============================================================================
router.post("/", autenticar, apenasOng, upload.single("foto"), (req, res) => {
  const { nome, especie, raca, idade_anos, porte, sexo, nivel_energia, descricao } = req.body;

  if (!nome || !especie) {
    return res.status(400).json({ erro: "Nome e espécie do pet são obrigatórios." });
  }

  const arquivo = arquivoRecebido(req);
  const foto_url = arquivo ? `/uploads/${arquivo.filename}` : null;

  const info = db.prepare(`
    INSERT INTO pets (
      ong_id, nome, especie, raca, srd, idade_anos, porte, sexo,
      castrado, vacinado, possui_deficiencia, nivel_energia, descricao, foto_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.usuario.id,
    nome, especie,
    raca || "SRD",
    paraBit(req.body.srd),
    idade_anos ? Number(idade_anos) : null,
    porte || null,
    sexo || null,
    paraBit(req.body.castrado),
    paraBit(req.body.vacinado),
    paraBit(req.body.possui_deficiencia),
    nivel_energia || "moderado",
    descricao || null,
    foto_url
  );

  const pet = db.prepare("SELECT * FROM pets WHERE id = ?").get(Number(info.lastInsertRowid));
  res.status(201).json(pet);
});

// ============================================================================
// PUT /api/pets/:id  →  atualiza um pet já existente (só a ONG dona)
// Aceita tanto campos de texto quanto uma NOVA foto (opcional). Se uma nova
// foto for enviada, a antiga (se salva localmente em /uploads) é apagada do
// disco, para não acumular arquivos "órfãos".
// ============================================================================
router.put("/:id", autenticar, apenasOng, upload.single("foto"), (req, res) => {
  const pet = db.prepare("SELECT * FROM pets WHERE id = ?").get(req.params.id);
  if (!pet) return res.status(404).json({ erro: "Pet não encontrado." });
  if (pet.ong_id !== req.usuario.id) {
    return res.status(403).json({ erro: "Você não tem permissão para editar este pet." });
  }

  // Campos "de texto" simples: só atualiza se vier preenchido (não vazio).
  const camposTexto = ["nome", "especie", "raca", "porte", "sexo", "nivel_energia", "descricao", "status"];
  // Campos booleanos: tratamos separado, porque mesmo "0" (desmarcado) é um
  // valor válido que precisamos salvar (diferente de "não veio no formulário").
  const camposBit = ["srd", "castrado", "vacinado", "possui_deficiencia"];

  const sets = [];    // pedaços tipo "nome = ?" que vão entrar no UPDATE
  const valores = []; // valores correspondentes, na mesma ordem

  for (const campo of camposTexto) {
    if (req.body[campo] !== undefined && req.body[campo] !== "") {
      sets.push(`${campo} = ?`);
      valores.push(req.body[campo]);
    }
  }

  if (req.body.idade_anos !== undefined && req.body.idade_anos !== "") {
    sets.push("idade_anos = ?");
    valores.push(Number(req.body.idade_anos));
  }

  for (const campo of camposBit) {
    if (req.body[campo] !== undefined) {
      sets.push(`${campo} = ?`);
      valores.push(paraBit(req.body[campo]));
    }
  }

  // Se uma nova foto foi enviada de verdade (arquivo não vazio), troca a
  // foto_url e agenda a exclusão do arquivo antigo do disco.
  const arquivo = arquivoRecebido(req);
  if (arquivo) {
    sets.push("foto_url = ?");
    valores.push(`/uploads/${arquivo.filename}`);

    if (pet.foto_url && pet.foto_url.startsWith("/uploads/")) {
      const caminhoAntigo = path.join(__dirname, "..", pet.foto_url);
      fs.unlink(caminhoAntigo, () => {}); // apaga em segundo plano; ignora erro se não existir
    }
  }

  if (sets.length > 0) {
    valores.push(pet.id); // o "?" do WHERE id = ? fica sempre por último
    db.prepare(`UPDATE pets SET ${sets.join(", ")} WHERE id = ?`).run(...valores);
  }

  const atualizado = db.prepare("SELECT * FROM pets WHERE id = ?").get(pet.id);
  res.json(atualizado);
});

// ============================================================================
// DELETE /api/pets/:id  →  remove um pet (só a ONG dona)
// Também apaga a foto do pet do disco, se ela tiver sido enviada por upload.
// ============================================================================
router.delete("/:id", autenticar, apenasOng, (req, res) => {
  const pet = db.prepare("SELECT * FROM pets WHERE id = ?").get(req.params.id);
  if (!pet) return res.status(404).json({ erro: "Pet não encontrado." });
  if (pet.ong_id !== req.usuario.id) {
    return res.status(403).json({ erro: "Você não tem permissão para excluir este pet." });
  }

  db.prepare("DELETE FROM pets WHERE id = ?").run(pet.id);

  if (pet.foto_url && pet.foto_url.startsWith("/uploads/")) {
    const caminho = path.join(__dirname, "..", pet.foto_url);
    fs.unlink(caminho, () => {});
  }

  res.json({ ok: true });
});

module.exports = router;
