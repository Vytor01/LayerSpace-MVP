const path = require('node:path');
const { createDatabase } = require('./src/db');
const { createServer } = require('./src/app');

const PORT = Number(process.env.PORT) || 3000;
const DB_PATH = process.env.LAYERSPACE_DB || path.join(__dirname, 'data', 'layerspace.sqlite');

const db = createDatabase(DB_PATH);
const server = createServer({ db });

server.listen(PORT, '127.0.0.1', () => {
  console.log(`\nLayerSpace está rodando em http://localhost:${PORT}`);
  console.log(`Banco de dados: ${DB_PATH}`);
  console.log('Para encerrar, pressione Ctrl + C.\n');
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
