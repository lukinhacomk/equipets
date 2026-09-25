// ============================================================================
// server.js
// Este é o arquivo que você realmente RODA (npm start / node server.js).
// Ele só faz duas coisas: carrega as variáveis de ambiente e liga o servidor
// na porta configurada. Toda a configuração do Express (rotas, middlewares)
// mora em app.js — assim os testes automatizados conseguem reaproveitar o
// mesmo app sem "ligar" um servidor de verdade.
// ============================================================================

require("dotenv").config();
const app = require("./app");

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`EquiPets rodando em http://localhost:${PORT}`);
});
