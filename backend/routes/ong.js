// ============================================================================
// routes/ong.js
// Rota extra, só para alimentar os "cartões de estatística" do painel da ONG
// (total de pets, quantos disponíveis, quantos adotados, etc.).
// Responde em /api/ong/...
// ============================================================================

const express = require("express");
const db = require("../db/database");
const { autenticar, apenasOng } = require("../middleware/auth");

const router = express.Router();

// ============================================================================
// GET /api/ong/estatisticas  →  números resumidos para o painel da ONG logada
// ============================================================================
router.get("/estatisticas", autenticar, apenasOng, (req, res) => {
  const ongId = req.usuario.id;

  // Cada linha abaixo faz uma contagem (COUNT) simples no banco.
  // .get(ongId).n pega o valor da coluna "n" da única linha que o COUNT retorna.
  const totalPets = db.prepare("SELECT COUNT(*) AS n FROM pets WHERE ong_id = ?").get(ongId).n;
  const disponiveis = db.prepare("SELECT COUNT(*) AS n FROM pets WHERE ong_id = ? AND status = 'disponivel'").get(ongId).n;
  const emProcesso = db.prepare("SELECT COUNT(*) AS n FROM pets WHERE ong_id = ? AND status = 'em_processo'").get(ongId).n;
  const adotados = db.prepare("SELECT COUNT(*) AS n FROM pets WHERE ong_id = ? AND status = 'adotado'").get(ongId).n;

  // Aqui juntamos duas tabelas (JOIN) para contar solicitações pendentes
  // relacionadas apenas aos pets DESTA ong.
  const solicitacoesPendentes = db.prepare(`
    SELECT COUNT(*) AS n FROM solicitacoes_adocao s JOIN pets p ON p.id = s.pet_id
    WHERE p.ong_id = ? AND s.status IN ('pendente','em_analise')
  `).get(ongId).n;

  // Devolve tudo num único objeto JSON, pronto para o frontend exibir nos cartões.
  res.json({ totalPets, disponiveis, emProcesso, adotados, solicitacoesPendentes });
});

module.exports = router;
