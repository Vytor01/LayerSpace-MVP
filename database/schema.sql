-- LayerSpace MVP - SQLite
-- A camera e um marcador visual fixo e nao possui dados persistidos.
-- O perfil local e criado automaticamente: nao existe tela de login.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS usuario (
    id_usuario INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL DEFAULT 'Perfil local',
    data_criacao TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS projeto (
    id_projeto INTEGER PRIMARY KEY AUTOINCREMENT,
    id_usuario INTEGER NOT NULL,
    nome TEXT NOT NULL CHECK (length(trim(nome)) BETWEEN 1 AND 80),
    descricao TEXT NOT NULL DEFAULT '',
    data_criacao TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    data_atualizacao TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    UNIQUE (id_usuario, nome COLLATE NOCASE)
);

CREATE TABLE IF NOT EXISTS layer (
    id_layer INTEGER PRIMARY KEY AUTOINCREMENT,
    id_projeto INTEGER NOT NULL,
    nome TEXT NOT NULL CHECK (length(trim(nome)) BETWEEN 1 AND 60),
    cor TEXT NOT NULL DEFAULT '#D7B995',

    world_x REAL NOT NULL DEFAULT 0,
    world_y REAL NOT NULL DEFAULT 0,
    world_z REAL NOT NULL DEFAULT 10,
    editor_x REAL NOT NULL DEFAULT 0,
    editor_y REAL NOT NULL DEFAULT 0,
    editor_escala REAL NOT NULL DEFAULT 100 CHECK (editor_escala > 0),

    world_definido INTEGER NOT NULL DEFAULT 0 CHECK (world_definido IN (0, 1)),
    editor_definido INTEGER NOT NULL DEFAULT 0 CHECK (editor_definido IN (0, 1)),

    ref_world_x REAL,
    ref_world_y REAL,
    ref_world_z REAL,
    ref_editor_x REAL,
    ref_editor_y REAL,
    ref_editor_escala REAL CHECK (ref_editor_escala IS NULL OR ref_editor_escala > 0),

    data_criacao TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    data_atualizacao TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (id_projeto) REFERENCES projeto(id_projeto) ON DELETE CASCADE,
    UNIQUE (id_projeto, nome COLLATE NOCASE)
);

CREATE INDEX IF NOT EXISTS idx_projeto_usuario_atualizacao
    ON projeto(id_usuario, data_atualizacao DESC);
CREATE INDEX IF NOT EXISTS idx_layer_projeto_z
    ON layer(id_projeto, world_z);
