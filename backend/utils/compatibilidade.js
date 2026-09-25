// ============================================================================
// utils/compatibilidade.js
// Calcula um "score" (nota de 0 a 100) de compatibilidade entre o perfil do
// adotante e as características do pet. É só um APOIO para a ONG decidir —
// nunca substitui a avaliação humana. Inspirado no diferencial de triagem
// citado na análise comparativa do TCC (sistema "AdoteJá").
// ============================================================================

function calcularScore(adotante, pet) {
  let pontos = 0;           // vamos somando pontos conforme cada critério
  const max = 100;          // nota máxima possível
  const motivos = [];       // lista de observações/alertas para mostrar à ONG

  // ---- Critério 1: porte do pet x tipo de moradia ----
  // Pet grande em apartamento sem área externa pode ser mais desafiador.
  if (pet.porte === "grande") {
    if (adotante.tipo_moradia === "apartamento" && !adotante.tem_area_externa) {
      pontos += 5; // pontuação baixa nesse critério
      motivos.push("Pet de porte grande em espaço reduzido: pode exigir mais passeios.");
    } else {
      pontos += 20; // porte grande, mas moradia compatível: pontuação cheia
    }
  } else {
    pontos += 20; // pets pequenos/médios não têm essa restrição
  }

  // ---- Critério 2: nível de energia do pet x rotina do adotante ----
  // Criamos uma "tabela" (objeto aninhado) com a pontuação de cada combinação
  // possível entre energia do pet (alto/moderado/baixo) e rotina do adotante.
  const energiaRotina = {
    alto:     { muito_tempo: 25, tempo_moderado: 15, pouco_tempo: 5  },
    moderado: { muito_tempo: 20, tempo_moderado: 22, pouco_tempo: 12 },
    baixo:    { muito_tempo: 18, tempo_moderado: 20, pouco_tempo: 22 },
  };
  const rotina = adotante.rotina || "tempo_moderado"; // valor padrão, caso não informado
  // O "?." (optional chaining) evita erro caso pet.nivel_energia não exista na tabela.
  // O "??" (nullish coalescing) usa 15 como valor padrão se o resultado for undefined/null.
  pontos += energiaRotina[pet.nivel_energia]?.[rotina] ?? 15;

  // ---- Critério 3: experiência prévia, importante para pets idosos/com deficiência ----
  const precisaExperiencia = pet.possui_deficiencia || (pet.idade_anos && pet.idade_anos >= 8);
  if (precisaExperiencia) {
    if (adotante.experiencia_com_pets === "muita") {
      pontos += 25;
    } else if (adotante.experiencia_com_pets === "pouca") {
      pontos += 12;
      motivos.push("Pet idoso ou com necessidades especiais: experiência prévia é recomendada.");
    } else {
      pontos += 4;
      motivos.push("Pet idoso ou com necessidades especiais: pouca experiência do adotante.");
    }
  } else {
    pontos += 20; // pet sem essas necessidades especiais: não penaliza tanto
  }

  // ---- Critério 4: já possui outros animais em casa (apenas informativo) ----
  pontos += adotante.outros_animais ? 15 : 20;

  // ---- Critério 5: gatos se adaptam bem sem precisar de área externa ----
  if (pet.especie === "gato") pontos += 5;

  // Garante que o score final fique sempre entre 0 e 100,
  // mesmo que algum cálculo acima "escape" um pouco desse intervalo.
  const scoreFinal = Math.max(0, Math.min(max, Math.round(pontos)));

  return { score: scoreFinal, observacoes: motivos };
}

// Exporta a função para ser usada em routes/adocoes.js
module.exports = { calcularScore };
