// ============================================================================
// app.js
// Aqui montamos a aplicação Express inteira (middlewares + rotas), mas SEM
// chamar app.listen(). Isso separa "montar o app" de "ligar o servidor",
// o que traz uma vantagem importante: os testes automatizados (tests/api.test.js)
// podem importar só o "app" e colocá-lo para rodar numa porta temporária,
// sem duplicar toda essa configuração.
// Quem realmente "liga" o servidor é o server.js, que importa este arquivo.
// ============================================================================

const express = require("express");
const cors = require("cors");
const path = require("path");

const authRoutes = require("./routes/auth");
const petsRoutes = require("./routes/pets");
const adocoesRoutes = require("./routes/adocoes");
const ongRoutes = require("./routes/ong");

const app = express();

app.use(cors());
app.use(express.json());

// Serve o frontend estático (html/css/js).
app.use(express.static(path.join(__dirname, "..", "frontend")));

// Serve as fotos de pets enviadas por upload (ver middleware/upload.js).
// Qualquer arquivo salvo em backend/uploads/nome.jpg fica acessível
// publicamente em http://localhost:3000/uploads/nome.jpg
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ---------- Rotas da API ----------
app.use("/api/auth", authRoutes);
app.use("/api/pets", petsRoutes);
app.use("/api/adocoes", adocoesRoutes);
app.use("/api/ong", ongRoutes);

app.get("/api/saude", (req, res) => {
  res.json({ status: "ok", sistema: "EquiPets API" });
});

// ---------- Tratamento de erros genérico ----------
// Traduz os erros mais comuns do multer (upload de arquivos) para mensagens
// mais amigáveis, antes de cair no erro genérico 500.
function traduzErroMulter(err) {
  if (err.code === "LIMIT_FILE_SIZE") return "A imagem enviada é muito grande (máximo 5MB).";
  return "Não foi possível processar o arquivo enviado.";
}

app.use((err, req, res, next) => {
  if (err && err.name === "MulterError") {
    return res.status(400).json({ erro: traduzErroMulter(err) });
  }
  if (err && typeof err.message === "string" && err.message.includes("Formato de imagem")) {
    return res.status(400).json({ erro: err.message });
  }
  console.error(err);
  res.status(500).json({ erro: "Erro interno no servidor." });
});

// Exporta o app "pronto", mas ainda "desligado" (sem escutar nenhuma porta).
module.exports = app;
