// ============================================================================
// middleware/upload.js
// Configura o "multer", biblioteca que sabe processar uploads de arquivo
// (formulários com <input type="file">, enviados como multipart/form-data —
// diferente do JSON que usamos no resto da API). Usado nas rotas de cadastro
// e edição de pet, para permitir enviar a foto de verdade em vez de só uma URL.
// ============================================================================

const fs = require("fs");
const path = require("path");
const multer = require("multer");

// Pasta onde as fotos enviadas ficam salvas (backend/uploads/).
const pastaUploads = path.join(__dirname, "..", "uploads");

// Garante que a pasta existe antes do servidor tentar salvar algo nela
// (útil na primeira vez que o projeto é clonado, já que pastas vazias
// geralmente não são versionadas no Git).
if (!fs.existsSync(pastaUploads)) {
  fs.mkdirSync(pastaUploads, { recursive: true });
}

// "diskStorage" diz ao multer PARA ONDE e COM QUE NOME salvar cada arquivo.
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // cb(erro, valor) é o padrão de "callback" do multer: primeiro parâmetro
    // é um erro (null se deu tudo certo), segundo é o resultado.
    cb(null, pastaUploads);
  },
  filename: (req, file, cb) => {
    // Gera um nome de arquivo único, para duas fotos com o mesmo nome
    // original (ex: "foto.jpg") nunca sobrescreverem uma à outra.
    const extensao = path.extname(file.originalname).toLowerCase();
    const nomeUnico = `${Date.now()}-${Math.round(Math.random() * 1e9)}${extensao}`;
    cb(null, nomeUnico);
  },
});

// Lista de tipos de imagem que aceitamos.
const tiposPermitidos = ["image/jpeg", "image/png", "image/webp", "image/gif"];

// fileFilter roda ANTES de salvar o arquivo, e decide se ele é aceito ou não.
function fileFilter(req, file, cb) {
  if (tiposPermitidos.includes(file.mimetype)) {
    cb(null, true); // aceita o arquivo
  } else {
    cb(new Error("Formato de imagem não suportado. Envie JPG, PNG, WEBP ou GIF.")); // rejeita
  }
}

// Monta a configuração final do multer: onde salvar, quais tipos aceitar,
// e um limite de tamanho (5MB) para não deixar alguém mandar um arquivo gigante.
const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 * 1024 * 1024 bytes = 5 megabytes
});

// Exportamos o "upload" pronto para ser usado como middleware nas rotas,
// por exemplo: router.post("/", upload.single("foto"), (req, res) => {...})
// upload.single("foto") processa UM arquivo, do campo de formulário chamado "foto",
// e disponibiliza os dados dele em req.file dentro da rota.
module.exports = upload;
