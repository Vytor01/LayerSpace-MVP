const fs = require('node:fs');
const path = require('node:path');
const sqlite = require('node:sqlite');

// Database é a classe atual do Node 26. DatabaseSync mantém compatibilidade com Node 22.
const SqliteDatabase = sqlite.Database || sqlite.DatabaseSync;

function createDatabase(dbPath = path.join(__dirname, '..', 'data', 'layerspace.sqlite')) {
  const absolutePath = dbPath === ':memory:' ? dbPath : path.resolve(dbPath);
  if (absolutePath !== ':memory:') fs.mkdirSync(path.dirname(absolutePath), { recursive: true });

  const db = new SqliteDatabase(absolutePath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  const schemaPath = path.join(__dirname, '..', 'database', 'schema.sql');
  db.exec(fs.readFileSync(schemaPath, 'utf8'));

  const localUser = db.prepare('SELECT id_usuario FROM usuario ORDER BY id_usuario LIMIT 1').get();
  if (!localUser) db.prepare("INSERT INTO usuario (nome) VALUES ('Perfil local')").run();

  return db;
}

module.exports = { createDatabase };
