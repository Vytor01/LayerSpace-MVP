const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');

const LAYER_COLORS = ['#D7B995', '#D7A6AD', '#BBA9D8', '#A8D4B1', '#8EB6DA', '#E6C77B'];
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function createServer({ db, staticDir = path.join(__dirname, '..', 'public') }) {
  if (!db) throw new Error('A conexão com o banco de dados é obrigatória.');

  const statements = {
    localUser: db.prepare('SELECT id_usuario FROM usuario ORDER BY id_usuario LIMIT 1'),
    listProjects: db.prepare(`
      SELECT p.id_projeto AS id, p.nome AS name, p.descricao AS description,
             p.data_criacao AS createdAt, p.data_atualizacao AS updatedAt,
             COUNT(l.id_layer) AS layerCount
      FROM projeto p
      LEFT JOIN layer l ON l.id_projeto = p.id_projeto
      WHERE p.id_usuario = ?
        AND (? = '' OR p.nome LIKE ? OR p.descricao LIKE ?)
      GROUP BY p.id_projeto
      ORDER BY p.data_atualizacao DESC, p.id_projeto DESC
    `),
    getProject: db.prepare(`
      SELECT id_projeto AS id, nome AS name, descricao AS description,
             data_criacao AS createdAt, data_atualizacao AS updatedAt
      FROM projeto WHERE id_projeto = ?
    `),
    listLayers: db.prepare(`
      SELECT id_layer AS id, id_projeto AS projectId, nome AS name, cor AS color,
             world_x AS worldX, world_y AS worldY, world_z AS worldZ,
             editor_x AS editorX, editor_y AS editorY, editor_escala AS editorScale,
             world_definido AS worldDefined, editor_definido AS editorDefined,
             ref_world_x AS refWorldX, ref_world_y AS refWorldY, ref_world_z AS refWorldZ,
             ref_editor_x AS refEditorX, ref_editor_y AS refEditorY,
             ref_editor_escala AS refEditorScale,
             data_criacao AS createdAt, data_atualizacao AS updatedAt
      FROM layer
      WHERE id_projeto = ? AND (? = '' OR nome LIKE ?)
      ORDER BY world_z ASC, id_layer ASC
    `),
    getLayer: db.prepare(`
      SELECT id_layer AS id, id_projeto AS projectId, nome AS name, cor AS color,
             world_x AS worldX, world_y AS worldY, world_z AS worldZ,
             editor_x AS editorX, editor_y AS editorY, editor_escala AS editorScale,
             world_definido AS worldDefined, editor_definido AS editorDefined,
             ref_world_x AS refWorldX, ref_world_y AS refWorldY, ref_world_z AS refWorldZ,
             ref_editor_x AS refEditorX, ref_editor_y AS refEditorY,
             ref_editor_escala AS refEditorScale,
             data_criacao AS createdAt, data_atualizacao AS updatedAt
      FROM layer WHERE id_layer = ?
    `)
  };

  function sendJson(res, status, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(body);
  }

  function cleanText(value, maxLength) {
    if (typeof value !== 'string') return '';
    return value.trim().slice(0, maxLength);
  }

  function parseNumber(value, field) {
    const isBlank = value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
    if (isBlank || !['number', 'string'].includes(typeof value)) {
      const error = new Error(`O campo ${field} é obrigatório e precisa ser um número válido.`);
      error.status = 400;
      throw error;
    }
    const parsed = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(parsed)) {
      const error = new Error(`O campo ${field} precisa ser um número válido.`);
      error.status = 400;
      throw error;
    }
    return parsed;
  }

  function getLocalUserId() {
    return statements.localUser.get()?.id_usuario;
  }

  function touchProject(projectId) {
    db.prepare('UPDATE projeto SET data_atualizacao = CURRENT_TIMESTAMP WHERE id_projeto = ?').run(projectId);
  }

  function getOwnedProject(projectId) {
    const project = statements.getProject.get(projectId);
    if (!project) return null;
    const owner = db.prepare('SELECT id_usuario FROM projeto WHERE id_projeto = ?').get(projectId);
    return owner?.id_usuario === getLocalUserId() ? project : null;
  }

  function getOwnedLayer(layerId) {
    const layer = statements.getLayer.get(layerId);
    return layer && getOwnedProject(layer.projectId) ? layer : null;
  }

  async function readJson(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 100 * 1024) {
        const error = new Error('O corpo da requisição excede o limite de 100 KB.');
        error.status = 413;
        throw error;
      }
      chunks.push(chunk);
    }
    if (!chunks.length) return {};
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch {
      const error = new Error('O JSON enviado é inválido.');
      error.status = 400;
      throw error;
    }
  }

  function serveStatic(pathname, res) {
    const requestedPath = pathname === '/' ? '/index.html' : decodeURIComponent(pathname);
    const filePath = path.resolve(staticDir, `.${requestedPath}`);
    const root = path.resolve(staticDir) + path.sep;
    if (!filePath.startsWith(root)) return sendJson(res, 403, { error: 'Acesso negado.' });
    fs.readFile(filePath, (error, data) => {
      if (error) return sendJson(res, 404, { error: 'Arquivo não encontrado.' });
      const contentType = MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': data.length,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-cache'
      });
      res.end(data);
    });
  }

  async function handleApi(req, res, url) {
    const method = req.method;
    const parts = url.pathname.split('/').filter(Boolean);
    const body = ['POST', 'PATCH', 'PUT'].includes(method) ? await readJson(req) : {};

    if (method === 'GET' && url.pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, service: 'LayerSpace API' });
    }

    if (method === 'GET' && url.pathname === '/api/projects') {
      const search = cleanText(url.searchParams.get('search') || '', 80);
      const like = `%${search}%`;
      const projects = statements.listProjects.all(getLocalUserId(), search, like, like);
      return sendJson(res, 200, { projects });
    }

    if (method === 'POST' && url.pathname === '/api/projects') {
      const name = cleanText(body.name, 80);
      const description = cleanText(body.description, 300);
      if (!name) return sendJson(res, 400, { error: 'Informe um nome para o projeto.' });
      try {
        const result = db.prepare('INSERT INTO projeto (id_usuario, nome, descricao) VALUES (?, ?, ?)')
          .run(getLocalUserId(), name, description);
        return sendJson(res, 201, { project: statements.getProject.get(Number(result.lastInsertRowid)), message: 'Projeto criado com sucesso.' });
      } catch (error) {
        if (String(error.message).includes('UNIQUE constraint failed')) return sendJson(res, 409, { error: 'Já existe um projeto com esse nome.' });
        throw error;
      }
    }

    if (parts[0] === 'api' && parts[1] === 'projects' && parts[2]) {
      const projectId = Number(parts[2]);
      if (!Number.isInteger(projectId) || projectId <= 0) return sendJson(res, 400, { error: 'Identificador de projeto inválido.' });
      const project = getOwnedProject(projectId);
      if (!project) return sendJson(res, 404, { error: 'Projeto não encontrado.' });

      if (parts.length === 3 && method === 'GET') {
        return sendJson(res, 200, { project, layers: statements.listLayers.all(projectId, '', '%') });
      }
      if (parts.length === 3 && method === 'PATCH') {
        const name = cleanText(body.name, 80);
        const description = cleanText(body.description ?? project.description, 300);
        if (!name) return sendJson(res, 400, { error: 'O nome do projeto não pode ficar vazio.' });
        try {
          db.prepare('UPDATE projeto SET nome = ?, descricao = ?, data_atualizacao = CURRENT_TIMESTAMP WHERE id_projeto = ?').run(name, description, projectId);
          return sendJson(res, 200, { project: statements.getProject.get(projectId), message: 'Projeto atualizado.' });
        } catch (error) {
          if (String(error.message).includes('UNIQUE constraint failed')) return sendJson(res, 409, { error: 'Já existe um projeto com esse nome.' });
          throw error;
        }
      }
      if (parts.length === 3 && method === 'DELETE') {
        db.prepare('DELETE FROM projeto WHERE id_projeto = ?').run(projectId);
        return sendJson(res, 200, { message: 'Projeto e seus layers foram excluídos.' });
      }
      if (parts.length === 4 && parts[3] === 'layers' && method === 'GET') {
        const search = cleanText(url.searchParams.get('search') || '', 60);
        return sendJson(res, 200, { layers: statements.listLayers.all(projectId, search, `%${search}%`) });
      }
      if (parts.length === 4 && parts[3] === 'layers' && method === 'POST') {
        const name = cleanText(body.name, 60);
        if (!name) return sendJson(res, 400, { error: 'Informe um nome para o layer.' });
        const count = db.prepare('SELECT COUNT(*) AS count FROM layer WHERE id_projeto = ?').get(projectId).count;
        if (count >= 100) return sendJson(res, 422, { error: 'O limite do MVP é de 100 layers por projeto.' });
        const color = LAYER_COLORS[count % LAYER_COLORS.length];
        try {
          const result = db.prepare('INSERT INTO layer (id_projeto, nome, cor) VALUES (?, ?, ?)').run(projectId, name, color);
          touchProject(projectId);
          return sendJson(res, 201, { layer: statements.getLayer.get(Number(result.lastInsertRowid)), message: 'Layer criado com sucesso.' });
        } catch (error) {
          if (String(error.message).includes('UNIQUE constraint failed')) return sendJson(res, 409, { error: 'Já existe um layer com esse nome neste projeto.' });
          throw error;
        }
      }
    }

    if (parts[0] === 'api' && parts[1] === 'layers' && parts[2]) {
      const layerId = Number(parts[2]);
      if (!Number.isInteger(layerId) || layerId <= 0) return sendJson(res, 400, { error: 'Identificador de layer inválido.' });
      const layer = getOwnedLayer(layerId);
      if (!layer) return sendJson(res, 404, { error: 'Layer não encontrado.' });

      if (parts.length === 3 && method === 'GET') return sendJson(res, 200, { layer });
      if (parts.length === 3 && method === 'DELETE') {
        db.prepare('DELETE FROM layer WHERE id_layer = ?').run(layerId);
        touchProject(layer.projectId);
        return sendJson(res, 200, { message: 'Layer excluído.' });
      }
      if (parts.length === 4 && parts[3] === 'define-world' && method === 'PATCH') {
        const x = parseNumber(body.x, 'X');
        const y = parseNumber(body.y, 'Y');
        const z = parseNumber(body.z, 'Z');
        db.prepare(`
          UPDATE layer SET world_x = ?, world_y = ?, world_z = ?, world_definido = 1,
            ref_world_x = ?, ref_world_y = ?, ref_world_z = ?, data_atualizacao = CURRENT_TIMESTAMP
          WHERE id_layer = ?
        `).run(x, y, z, x, y, z, layerId);
        touchProject(layer.projectId);
        return sendJson(res, 200, { layer: statements.getLayer.get(layerId), message: 'Valores de World definidos e salvos.' });
      }
      if (parts.length === 4 && parts[3] === 'define-editor' && method === 'PATCH') {
        const x = parseNumber(body.x, 'X');
        const y = parseNumber(body.y, 'Y');
        const scale = parseNumber(body.scale, 'Escala');
        if (scale <= 0) return sendJson(res, 400, { error: 'A escala precisa ser maior que zero.' });
        db.prepare(`
          UPDATE layer SET editor_x = ?, editor_y = ?, editor_escala = ?, editor_definido = 1,
            ref_editor_x = ?, ref_editor_y = ?, ref_editor_escala = ?, data_atualizacao = CURRENT_TIMESTAMP
          WHERE id_layer = ?
        `).run(x, y, scale, x, y, scale, layerId);
        touchProject(layer.projectId);
        return sendJson(res, 200, { layer: statements.getLayer.get(layerId), message: 'Valores de Editor definidos e salvos.' });
      }
      if (parts.length === 4 && parts[3] === 'name' && method === 'PATCH') {
        const name = cleanText(body.name, 60);
        if (!name) return sendJson(res, 400, { error: 'O nome do layer não pode ficar vazio.' });
        try {
          db.prepare('UPDATE layer SET nome = ?, data_atualizacao = CURRENT_TIMESTAMP WHERE id_layer = ?').run(name, layerId);
          touchProject(layer.projectId);
          return sendJson(res, 200, { layer: statements.getLayer.get(layerId), message: 'Nome do layer atualizado.' });
        } catch (error) {
          if (String(error.message).includes('UNIQUE constraint failed')) return sendJson(res, 409, { error: 'Já existe um layer com esse nome neste projeto.' });
          throw error;
        }
      }
    }

    return sendJson(res, 404, { error: 'Rota da API não encontrada.' });
  }

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
      if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: 'Método não permitido.' });
      serveStatic(url.pathname, res);
    } catch (error) {
      const status = Number.isInteger(error.status) ? error.status : 500;
      if (status >= 500) console.error(error);
      sendJson(res, status, { error: status === 500 ? 'Ocorreu um erro interno. Tente novamente.' : error.message });
    }
  });
}

module.exports = { createServer };
