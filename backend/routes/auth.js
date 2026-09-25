// ============================================================================
// routes/auth.js
// Rotas relacionadas a autenticação: cadastro (register), login e consulta
// do perfil do usuário logado. Tudo aqui responde em /api/auth/...
// (o prefixo /api/auth é definido lá no server.js).
// ============================================================================

const express = require("express");
const bcrypt = require("bcryptjs");   // para criptografar/comparar senhas
const jwt = require("jsonwebtoken");  // para gerar o token de login
const db = require("../db/database"); // nossa conexão com o banco
const { JWT_SECRET, autenticar } = require("../middleware/auth");

// Criamos um "router": um mini-aplicativo Express só com as rotas deste arquivo.
const router = express.Router();

// ============================================================================
// POST /api/auth/register  →  cria uma nova conta (adotante ou ONG)
// ============================================================================
router.post("/register", (req, res) => {
  // Pegamos os campos enviados pelo frontend no corpo (body) da requisição.
  // A desestruturação abaixo é equivalente a fazer:
  //   const nome = req.body.nome; const email = req.body.email; etc.
  const {
    nome, email, senha, papel, telefone, cidade, estado,
    nome_instituicao, cnpj, descricao,
    tipo_moradia, tem_area_externa, rotina, experiencia_com_pets, outros_animais,
  } = req.body;

  // ---- Validações básicas ----
  if (!nome || !email || !senha || !papel) {
    // 400 = "requisição inválida" (o cliente mandou dados incompletos/errados)
    return res.status(400).json({ erro: "Nome, e-mail, senha e papel (adotante/ong) são obrigatórios." });
  }
  if (!["adotante", "ong"].includes(papel)) {
    return res.status(400).json({ erro: "Papel inválido. Use 'adotante' ou 'ong'." });
  }
  if (senha.length < 6) {
    return res.status(400).json({ erro: "A senha deve ter ao menos 6 caracteres." });
  }

  // Verifica se já existe alguém cadastrado com esse e-mail.
  const existente = db.prepare("SELECT id FROM usuarios WHERE email = ?").get(email);
  if (existente) {
    // 409 = "conflito" (o recurso já existe)
    return res.status(409).json({ erro: "Já existe uma conta com este e-mail." });
  }

  // NUNCA guardamos a senha em texto puro no banco!
  // bcrypt.hashSync transforma a senha em um "hash" irreversível.
  // No login, comparamos o hash, não a senha original.
  const senha_hash = bcrypt.hashSync(senha, 10);

  // Insere o novo usuário no banco. Os "?" recebem os valores na MESMA ORDEM
  // em que aparecem no .run(...) logo abaixo.
  const info = db.prepare(`
    INSERT INTO usuarios (
      nome, email, senha_hash, papel, telefone, cidade, estado,
      nome_instituicao, cnpj, descricao,
      tipo_moradia, tem_area_externa, rotina, experiencia_com_pets, outros_animais
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    nome, email, senha_hash, papel,
    telefone || null, cidade || null, estado || null,        // "|| null" evita salvar string vazia
    nome_instituicao || null, cnpj || null, descricao || null,
    tipo_moradia || null,
    tem_area_externa ? 1 : 0,   // SQLite não tem boolean, então convertemos para 1/0
    rotina || null,
    experiencia_com_pets || null,
    outros_animais ? 1 : 0
  );

  // Monta um objeto simples com os dados públicos do usuário recém-criado.
  const usuario = { id: Number(info.lastInsertRowid), nome, email, papel };

  // Gera um token JWT contendo esses dados, assinado com nossa chave secreta.
  // expiresIn: "7d" → o token some de validade depois de 7 dias.
  const token = jwt.sign(usuario, JWT_SECRET, { expiresIn: "7d" });

  // 201 = "criado com sucesso". Devolvemos o usuário e o token, para o
  // frontend já guardar e considerar a pessoa "logada" automaticamente.
  res.status(201).json({ usuario, token });
});

// ============================================================================
// POST /api/auth/login  →  autentica um usuário já cadastrado
// ============================================================================
router.post("/login", (req, res) => {
  const { email, senha } = req.body;
  if (!email || !senha) {
    return res.status(400).json({ erro: "Informe e-mail e senha." });
  }

  // Busca o usuário pelo e-mail.
  const registro = db.prepare("SELECT * FROM usuarios WHERE email = ?").get(email);

  // bcrypt.compareSync confere se a senha digitada, depois de criptografada,
  // bate com o hash salvo no banco. Se o usuário não existir OU a senha
  // estiver errada, negamos o acesso (sem dizer qual dos dois errou, por segurança).
  if (!registro || !bcrypt.compareSync(senha, registro.senha_hash)) {
    return res.status(401).json({ erro: "E-mail ou senha inválidos." });
  }

  const usuario = { id: registro.id, nome: registro.nome, email: registro.email, papel: registro.papel };
  const token = jwt.sign(usuario, JWT_SECRET, { expiresIn: "7d" });

  res.json({ usuario, token });
});

// ============================================================================
// GET /api/auth/perfil  →  retorna os dados do usuário atualmente logado
// ============================================================================
// Note o middleware "autenticar" no meio dos parâmetros: ele roda ANTES da
// função da rota, garantindo que só usuários com token válido cheguem até aqui.
// Se o token for válido, req.usuario.id já vem preenchido pelo middleware.
router.get("/perfil", autenticar, (req, res) => {
  const registro = db.prepare(`
    SELECT id, nome, email, papel, telefone, cidade, estado,
           nome_instituicao, cnpj, descricao,
           tipo_moradia, tem_area_externa, rotina, experiencia_com_pets, outros_animais
    FROM usuarios WHERE id = ?
  `).get(req.usuario.id);

  if (!registro) return res.status(404).json({ erro: "Usuário não encontrado." });
  res.json(registro);
});

// Exporta o router para ser "plugado" no server.js com app.use("/api/auth", authRoutes)
module.exports = router;
