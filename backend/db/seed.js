// ============================================================================
// db/seed.js
// "Seed" = semente. Este script planta alguns dados de exemplo no banco
// (uma ONG, um adotante e 3 pets), para você não precisar cadastrar tudo
// manualmente toda vez que for testar ou apresentar o projeto.
// Rodar com: npm run seed
// ============================================================================

const bcrypt = require("bcryptjs"); // biblioteca para criptografar (fazer hash) das senhas
const db = require("./database");   // nossa conexão com o banco, já com as tabelas criadas

// Gera o hash da senha "123456" UMA VEZ, e reaproveita para os 2 usuários de exemplo.
// bcrypt.hashSync(senha, custoDeProcessamento) — 10 é um valor padrão seguro.
const senhaHash = bcrypt.hashSync("123456", 10);

// Antes de inserir, verificamos se o e-mail já existe, para não criar duplicado
// toda vez que rodarmos "npm run seed" de novo.
const jaExiste = db.prepare("SELECT id FROM usuarios WHERE email = ?").get("ong@equipets.com");

let ongId; // vamos guardar aqui o id da ONG, para usar depois nos pets

if (!jaExiste) {
  // db.prepare(sql) "compila" o comando SQL uma vez.
  // Os "?" são placeholders: evitam que a gente monte SQL colando texto direto
  // (o que abriria brecha para um ataque chamado "SQL Injection").
  const insertOng = db.prepare(`
    INSERT INTO usuarios (nome, email, senha_hash, papel, telefone, cidade, estado, nome_instituicao, descricao)
    VALUES (?, ?, ?, 'ong', ?, ?, ?, ?, ?)
  `);
  // .run(...) executa o INSERT, passando os valores na MESMA ORDEM dos "?" acima.
  const info = insertOng.run(
    "Associação Amigos de Patas",
    "ong@equipets.com",
    senhaHash,
    "(14) 99999-0000",
    "Lins",
    "SP",
    "Amigos de Patas",
    "ONG dedicada ao resgate e reabilitação de cães e gatos abandonados na região de Lins/SP."
  );
  // info.lastInsertRowid é o ID que o SQLite gerou automaticamente para essa linha.
  // Number(...) garante que vira um número normal do JavaScript.
  ongId = Number(info.lastInsertRowid);
  console.log("ONG de exemplo criada. login: ong@equipets.com senha: 123456");
} else {
  ongId = jaExiste.id; // se já existia, só reaproveitamos o id que já estava salvo
  console.log("ONG de exemplo já existia.");
}

// Mesma lógica acima, agora para o adotante de exemplo.
const adotanteExiste = db.prepare("SELECT id FROM usuarios WHERE email = ?").get("adotante@equipets.com");
if (!adotanteExiste) {
  db.prepare(`
    INSERT INTO usuarios (nome, email, senha_hash, papel, telefone, cidade, estado, tipo_moradia, tem_area_externa, rotina, experiencia_com_pets, outros_animais)
    VALUES (?, ?, ?, 'adotante', ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    "Maria Adotante",
    "adotante@equipets.com",
    senhaHash,
    "(14) 98888-0000",
    "Lins",
    "SP",
    "casa",
    1,             // tem_area_externa = sim
    "muito_tempo", // rotina
    "muita",       // experiência com pets
    0              // outros_animais = não
  );
  console.log("Adotante de exemplo criado. login: adotante@equipets.com senha: 123456");
}

// Só cadastra os pets de exemplo se essa ONG ainda não tiver nenhum pet cadastrado.
const petsExistentes = db.prepare("SELECT COUNT(*) AS total FROM pets WHERE ong_id = ?").get(ongId).total;

if (petsExistentes === 0) {
  // Preparamos o INSERT uma única vez fora do loop, para reaproveitar
  // (é mais rápido do que preparar um novo comando para cada pet).
  const insertPet = db.prepare(`
    INSERT INTO pets (
      ong_id, nome, especie, raca, srd, idade_anos, porte, sexo,
      castrado, vacinado, possui_deficiencia, nivel_energia, descricao, foto_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Um array de objetos com os dados de cada pet de exemplo.
  const pets = [
    {
      ong_id: ongId, nome: "Bolinha", especie: "cachorro", raca: "SRD", srd: 1,
      idade_anos: 2, porte: "medio", sexo: "macho", castrado: 1, vacinado: 1,
      possui_deficiencia: 0, nivel_energia: "alto",
      descricao: "Muito brincalhão, adora crianças e outros cães. Resgatado das ruas em 2024.",
      foto_url: ""
    },
    {
      ong_id: ongId, nome: "Mimosa", especie: "gato", raca: "SRD", srd: 1,
      idade_anos: 5, porte: "pequeno", sexo: "femea", castrado: 1, vacinado: 1,
      possui_deficiencia: 0, nivel_energia: "baixo",
      descricao: "Gata calma e independente, ideal para apartamento.",
      foto_url: ""
    },
    {
      ong_id: ongId, nome: "Thor", especie: "cachorro", raca: "SRD", srd: 1,
      idade_anos: 8, porte: "grande", sexo: "macho", castrado: 1, vacinado: 1,
      possui_deficiencia: 1, nivel_energia: "baixo",
      descricao: "Cão idoso, cego de um olho, muito dócil. Precisa de um lar tranquilo.",
      foto_url: ""
    }
  ];

  // "for...of" percorre cada pet do array e insere um por um no banco.
  for (const p of pets) {
    insertPet.run(
      p.ong_id, p.nome, p.especie, p.raca, p.srd, p.idade_anos, p.porte, p.sexo,
      p.castrado, p.vacinado, p.possui_deficiencia, p.nivel_energia, p.descricao, p.foto_url
    );
  }
  console.log(`${pets.length} pets de exemplo cadastrados.`);
} else {
  console.log("Pets de exemplo já existiam.");
}

console.log("Seed concluído.");
