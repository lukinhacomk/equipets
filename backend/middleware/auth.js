// ============================================================================
// middleware/auth.js
// "Middleware" é uma função que roda NO MEIO do caminho de uma requisição,
// antes dela chegar na rota final. Aqui usamos middlewares para checar se
// o usuário está logado (autenticado) e se ele tem permissão (papel) certo.
// ============================================================================

const jwt = require("jsonwebtoken"); // biblioteca para criar/verificar tokens JWT

// JWT_SECRET é a "chave secreta" usada para assinar e conferir os tokens.
// Se alguém não souber essa chave, não consegue forjar um token válido.
// Pegamos do .env; se não existir, usamos uma chave padrão só para desenvolvimento.
const JWT_SECRET = process.env.JWT_SECRET || "chave_dev_equipets";

// ---------- Middleware: exige que o usuário esteja logado ----------
// Toda função de middleware no Express recebe (req, res, next).
// req  = dados da requisição (headers, body, params...)
// res  = usado para responder ao cliente
// next = função que, quando chamada, deixa a requisição seguir para a próxima etapa
function autenticar(req, res, next) {
  // O token normalmente chega no cabeçalho "Authorization: Bearer <token>".
  const header = req.headers["authorization"];
  // Se o header existir e começar com "Bearer ", pegamos só a parte do token
  // (removendo os 7 primeiros caracteres "Bearer ").
  const token = header && header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    // 401 = "não autorizado". Sem token, nem adianta continuar.
    return res.status(401).json({ erro: "Token não informado. Faça login novamente." });
  }

  try {
    // jwt.verify confere se o token é válido E não expirou, usando nossa chave secreta.
    // Se for válido, devolve o "payload" (os dados que colocamos dentro do token no login).
    const payload = jwt.verify(token, JWT_SECRET);
    // Guardamos os dados do usuário logado dentro de req.usuario, para as
    // próximas funções (as rotas) poderem usar sem precisar decodificar de novo.
    req.usuario = payload; // { id, papel, nome, email }
    next(); // libera a requisição para continuar até a rota de verdade
  } catch (err) {
    // Se o token for inválido ou tiver expirado, jwt.verify lança um erro.
    return res.status(401).json({ erro: "Sessão inválida ou expirada. Faça login novamente." });
  }
}

// ---------- Middleware: exige que o usuário logado seja uma ONG ----------
// Este middleware SEMPRE deve vir depois de "autenticar" na lista de middlewares
// de uma rota, porque ele depende de req.usuario já estar preenchido.
function apenasOng(req, res, next) {
  if (req.usuario?.papel !== "ong") {
    // 403 = "proibido". O usuário está logado, mas não tem permissão para isso.
    return res.status(403).json({ erro: "Apenas ONGs/protetores podem acessar este recurso." });
  }
  next();
}

// ---------- Middleware opcional ----------
// Usado em rotas que funcionam tanto para visitante quanto para usuário logado,
// mas que se comportam de forma diferente se souberem quem está acessando.
// Diferente de "autenticar", este NUNCA bloqueia a requisição: se não tiver
// token, ou se o token for inválido, ele simplesmente segue em frente sem
// preencher req.usuario.
function autenticarOpcional(req, res, next) {
  const header = req.headers["authorization"];
  const token = header && header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return next();
  try {
    req.usuario = jwt.verify(token, JWT_SECRET);
  } catch (_) {
    // ignora token inválido em rota opcional (não faz nada, só não preenche req.usuario)
  }
  next();
}

// Exportamos tudo que os outros arquivos (rotas) vão precisar importar.
module.exports = { autenticar, apenasOng, autenticarOpcional, JWT_SECRET };
