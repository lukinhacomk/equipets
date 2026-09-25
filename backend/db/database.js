// ============================================================================
// db/database.js
// Aqui é onde a gente:
//   1) abre (ou cria, se não existir) o arquivo do banco SQLite;
//   2) define a estrutura das tabelas (schema) do sistema.
// Todo outro arquivo do backend que precisa "conversar" com o banco importa
// o "db" exportado aqui no final do arquivo.
// ============================================================================

const path = require("path");

// "node:sqlite" é um módulo que já vem DENTRO do Node.js (a partir da v22),
// então não precisamos instalar nenhuma biblioteca externa para usar SQLite.
// DatabaseSync = versão síncrona (mais simples de usar, roda linha a linha,
// sem precisar de "await" - ótimo para um projeto didático como este).
const { DatabaseSync } = require("node:sqlite");

// Monta o caminho completo até o arquivo do banco (ele vai ficar dentro da
// pasta db/, com o nome equipets.sqlite). __dirname é sempre a pasta onde
// o arquivo atual está.
// Se a variável de ambiente DB_PATH estiver definida, usamos ela no lugar —
// é assim que os testes automatizados (tests/api.test.js) usam um banco
// separado (":memory:", só na memória) sem mexer no banco real.
const dbPath = process.env.DB_PATH || path.join(__dirname, "equipets.sqlite");

// Abre a conexão com o banco. Se o arquivo equipets.sqlite não existir ainda,
// o SQLite cria ele automaticamente aqui.
const db = new DatabaseSync(dbPath);

// PRAGMAs são configurações especiais do SQLite (não são tabelas nem dados).
// journal_mode = WAL: melhora a performance e permite leituras/escritas simultâneas.
// (Não se aplica a bancos em memória, usados nos testes — por isso o "if".)
if (dbPath !== ":memory:") {
  db.exec("PRAGMA journal_mode = WAL;");
}
// foreign_keys = ON: faz o SQLite respeitar as regras de chave estrangeira
// (ex: não deixar cadastrar um pet com um ong_id que não existe).
db.exec("PRAGMA foreign_keys = ON;");

// ---------- Criação das tabelas ----------
// db.exec() roda um comando SQL "puro", sem parâmetros. Usamos "IF NOT EXISTS"
// para que, toda vez que o servidor iniciar, ele só crie a tabela se ela ainda
// não existir (assim não perdemos os dados já salvos).

db.exec(`
CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,       -- identificador único, gerado automaticamente
  nome TEXT NOT NULL,                         -- nome da pessoa ou da ONG
  email TEXT NOT NULL UNIQUE,                 -- e-mail (não pode repetir entre usuários)
  senha_hash TEXT NOT NULL,                   -- senha JÁ CRIPTOGRAFADA (nunca guardamos senha em texto puro)
  papel TEXT NOT NULL CHECK (papel IN ('adotante', 'ong')), -- define o "tipo" de conta
  telefone TEXT,
  cidade TEXT,
  estado TEXT,
  -- campos específicos de ONG/protetor (ficam vazios/NULL se o papel for 'adotante')
  nome_instituicao TEXT,
  cnpj TEXT,
  descricao TEXT,
  -- campos específicos de adotante, usados depois para calcular o score de compatibilidade
  tipo_moradia TEXT,         -- casa, apartamento, chacara
  tem_area_externa INTEGER,  -- 0 (não) ou 1 (sim) — SQLite não tem tipo boolean nativo
  rotina TEXT,               -- pouco_tempo, tempo_moderado, muito_tempo
  experiencia_com_pets TEXT, -- nenhuma, pouca, muita
  outros_animais INTEGER,    -- 0 ou 1
  criado_em TEXT NOT NULL DEFAULT (datetime('now')) -- data/hora de criação, preenchida automaticamente
);

CREATE TABLE IF NOT EXISTS pets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ong_id INTEGER NOT NULL,                    -- de qual ONG (usuário) este pet pertence
  nome TEXT NOT NULL,
  especie TEXT NOT NULL CHECK (especie IN ('cachorro', 'gato', 'outro')),
  raca TEXT DEFAULT 'SRD',                    -- se não informar, assume "sem raça definida"
  srd INTEGER NOT NULL DEFAULT 1,             -- 1 = é SRD, 0 = tem raça definida
  idade_anos INTEGER,
  porte TEXT CHECK (porte IN ('pequeno', 'medio', 'grande')),
  sexo TEXT CHECK (sexo IN ('macho', 'femea')),
  castrado INTEGER DEFAULT 0,
  vacinado INTEGER DEFAULT 0,
  possui_deficiencia INTEGER DEFAULT 0,
  nivel_energia TEXT DEFAULT 'moderado',      -- baixo, moderado, alto (usado no score de compatibilidade)
  descricao TEXT,
  foto_url TEXT,
  status TEXT NOT NULL DEFAULT 'disponivel' CHECK (status IN ('disponivel', 'em_processo', 'adotado')),
  criado_em TEXT NOT NULL DEFAULT (datetime('now')),
  -- FOREIGN KEY: garante que ong_id sempre aponta para um usuário que realmente existe.
  -- ON DELETE CASCADE: se a ONG for apagada, os pets dela também são apagados automaticamente.
  FOREIGN KEY (ong_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS solicitacoes_adocao (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pet_id INTEGER NOT NULL,                    -- qual pet está sendo solicitado
  adotante_id INTEGER NOT NULL,               -- quem está solicitando
  mensagem TEXT,                              -- mensagem que o adotante escreveu
  score_compatibilidade INTEGER,              -- calculado automaticamente (veja utils/compatibilidade.js)
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'em_analise', 'aprovado', 'recusado', 'cancelado')),
  criado_em TEXT NOT NULL DEFAULT (datetime('now')),
  atualizado_em TEXT,                         -- preenchido quando a ONG aprova/recusa
  FOREIGN KEY (pet_id) REFERENCES pets(id) ON DELETE CASCADE,
  FOREIGN KEY (adotante_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

-- Índices deixam as buscas mais rápidas quando a tabela cresce muito.
-- Aqui criamos índices nas colunas que mais usamos em cláusulas WHERE.
CREATE INDEX IF NOT EXISTS idx_pets_ong ON pets(ong_id);
CREATE INDEX IF NOT EXISTS idx_pets_status ON pets(status);
CREATE INDEX IF NOT EXISTS idx_solicitacoes_pet ON solicitacoes_adocao(pet_id);
CREATE INDEX IF NOT EXISTS idx_solicitacoes_adotante ON solicitacoes_adocao(adotante_id);
`);

// Exporta a conexão "db" já configurada, para outros arquivos poderem
// fazer db.prepare(...).run/get/all(...) sem precisar abrir o banco de novo.
module.exports = db;
