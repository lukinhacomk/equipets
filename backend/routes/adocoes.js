// ============================================================================
// routes/adocoes.js
// Rotas do "coração" do sistema: solicitações de adoção. Um adotante solicita
// um pet, o score de compatibilidade é calculado automaticamente, e a ONG
// aprova ou recusa. Responde em /api/adocoes/...
// ============================================================================

const express = require("express");
const db = require("../db/database");
const { autenticar, apenasOng } = require("../middleware/auth");
const { calcularScore } = require("../utils/compatibilidade");

const router = express.Router();

// ============================================================================
// POST /api/adocoes  →  adotante envia uma solicitação de adoção para um pet
// ============================================================================
router.post("/", autenticar, (req, res) => {
  // Só quem tem papel "adotante" pode solicitar (ONGs não solicitam adoção).
  if (req.usuario.papel !== "adotante") {
    return res.status(403).json({ erro: "Apenas adotantes podem enviar solicitações de adoção." });
  }

  const { pet_id, mensagem } = req.body;
  if (!pet_id) return res.status(400).json({ erro: "Informe o pet desejado." });

  const pet = db.prepare("SELECT * FROM pets WHERE id = ?").get(pet_id);
  if (!pet) return res.status(404).json({ erro: "Pet não encontrado." });

  // Só faz sentido solicitar um pet que ainda está "disponivel".
  if (pet.status !== "disponivel") {
    return res.status(400).json({ erro: "Este pet não está mais disponível para adoção." });
  }

  // Evita que a mesma pessoa mande duas solicitações em aberto para o mesmo pet.
  const jaSolicitou = db.prepare(`
    SELECT id FROM solicitacoes_adocao WHERE pet_id = ? AND adotante_id = ? AND status IN ('pendente','em_analise')
  `).get(pet_id, req.usuario.id);
  if (jaSolicitou) {
    return res.status(409).json({ erro: "Você já possui uma solicitação em aberto para este pet." });
  }

  // Busca os dados completos do adotante (precisa deles para calcular o score).
  const adotante = db.prepare("SELECT * FROM usuarios WHERE id = ?").get(req.usuario.id);
  const { score } = calcularScore(adotante, pet); // veja utils/compatibilidade.js

  // Cria a solicitação já com o score calculado.
  const info = db.prepare(`
    INSERT INTO solicitacoes_adocao (pet_id, adotante_id, mensagem, score_compatibilidade)
    VALUES (?, ?, ?, ?)
  `).run(pet_id, req.usuario.id, mensagem || null, score);

  // Assim que alguém solicita, o pet muda de status para "em_processo",
  // para não aparecer mais como disponível para outras pessoas solicitarem.
  db.prepare("UPDATE pets SET status = 'em_processo' WHERE id = ?").run(pet_id);

  const solicitacao = db.prepare("SELECT * FROM solicitacoes_adocao WHERE id = ?").get(Number(info.lastInsertRowid));
  res.status(201).json(solicitacao);
});

// ============================================================================
// GET /api/adocoes/minhas  →  adotante vê a lista das próprias solicitações
// ============================================================================
router.get("/minhas", autenticar, (req, res) => {
  // JOIN junta informações de 3 tabelas (solicitações + pets + usuários/ONG)
  // para devolver tudo pronto num único resultado, sem o frontend precisar
  // fazer várias requisições separadas.
  const lista = db.prepare(`
    SELECT s.*, p.nome AS pet_nome, p.foto_url, p.especie, u.nome_instituicao
    FROM solicitacoes_adocao s
    JOIN pets p ON p.id = s.pet_id
    JOIN usuarios u ON u.id = p.ong_id
    WHERE s.adotante_id = ?
    ORDER BY s.criado_em DESC
  `).all(req.usuario.id);
  res.json(lista);
});

// ============================================================================
// GET /api/adocoes/recebidas  →  ONG vê as solicitações recebidas para seus pets
// ============================================================================
router.get("/recebidas", autenticar, apenasOng, (req, res) => {
  const lista = db.prepare(`
    SELECT s.*, p.nome AS pet_nome, p.foto_url,
           a.nome AS adotante_nome, a.telefone AS adotante_telefone, a.email AS adotante_email,
           a.tipo_moradia, a.rotina, a.experiencia_com_pets, a.outros_animais
    FROM solicitacoes_adocao s
    JOIN pets p ON p.id = s.pet_id
    JOIN usuarios a ON a.id = s.adotante_id
    WHERE p.ong_id = ?
    ORDER BY s.score_compatibilidade DESC, s.criado_em ASC
  `).all(req.usuario.id);
  // Ordenamos pelo score de compatibilidade (do mais compatível para o menos),
  // e em caso de empate, pela ordem que a solicitação chegou.
  res.json(lista);
});

// ============================================================================
// PUT /api/adocoes/:id/status  →  ONG aprova ou recusa uma solicitação
// ============================================================================
router.put("/:id/status", autenticar, apenasOng, (req, res) => {
  const { status } = req.body;
  // Só aceitamos alguns valores específicos de status (evita dado inválido no banco).
  if (!["em_analise", "aprovado", "recusado"].includes(status)) {
    return res.status(400).json({ erro: "Status inválido." });
  }

  // Buscamos a solicitação junto com o ong_id do pet relacionado,
  // para conferir se quem está tentando mudar o status é realmente a ONG dona do pet.
  const solicitacao = db.prepare(`
    SELECT s.*, p.ong_id FROM solicitacoes_adocao s JOIN pets p ON p.id = s.pet_id WHERE s.id = ?
  `).get(req.params.id);

  if (!solicitacao) return res.status(404).json({ erro: "Solicitação não encontrada." });
  if (solicitacao.ong_id !== req.usuario.id) {
    return res.status(403).json({ erro: "Você não tem permissão sobre esta solicitação." });
  }

  // Atualiza o status e registra quando isso aconteceu.
  db.prepare(`
    UPDATE solicitacoes_adocao SET status = ?, atualizado_em = datetime('now') WHERE id = ?
  `).run(status, solicitacao.id);

  if (status === "aprovado") {
    // Se aprovou, o pet passa a constar como "adotado".
    db.prepare("UPDATE pets SET status = 'adotado' WHERE id = ?").run(solicitacao.pet_id);
    // E automaticamente recusamos qualquer outra solicitação que ainda estivesse
    // em aberto para o MESMO pet (já que ele acabou de ser adotado por outra pessoa).
    db.prepare(`
      UPDATE solicitacoes_adocao SET status = 'recusado', atualizado_em = datetime('now')
      WHERE pet_id = ? AND id != ? AND status IN ('pendente','em_analise')
    `).run(solicitacao.pet_id, solicitacao.id);
  } else if (status === "recusado") {
    // Se recusou, só volta o pet para "disponivel" se não houver NENHUMA outra
    // solicitação ainda em aberto para ele (senão ficaria disponível "à toa").
    const outra = db.prepare(`
      SELECT id FROM solicitacoes_adocao WHERE pet_id = ? AND status IN ('pendente','em_analise')
    `).get(solicitacao.pet_id);
    if (!outra) db.prepare("UPDATE pets SET status = 'disponivel' WHERE id = ?").run(solicitacao.pet_id);
  }

  const atualizada = db.prepare("SELECT * FROM solicitacoes_adocao WHERE id = ?").get(solicitacao.id);
  res.json(atualizada);
});

module.exports = router;
