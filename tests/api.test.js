const test = require('node:test');
const assert = require('node:assert/strict');
const { createDatabase } = require('../src/db');
const { createServer } = require('../src/app');

async function withServer(callback) {
  const db = createDatabase(':memory:');
  const server = createServer({ db });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const request = async (path, options = {}) => {
    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
    });
    const body = await response.json();
    return { status: response.status, body };
  };
  try { await callback({ db, request, baseUrl }); }
  finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
}

test('health check e arquivos da interface respondem', async () => {
  await withServer(async ({ request, baseUrl }) => {
    const health = await request('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.ok, true);
    const home = await fetch(`${baseUrl}/`);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /LayerSpace/);
  });
});

test('cria projetos, impede nome vazio/duplicado e permite pesquisa', async () => {
  await withServer(async ({ request }) => {
    assert.equal((await request('/api/projects', { method: 'POST', body: JSON.stringify({ name: '   ' }) })).status, 400);
    const created = await request('/api/projects', { method: 'POST', body: JSON.stringify({ name: '  Cena da floresta  ', description: 'Teste local' }) });
    assert.equal(created.status, 201);
    assert.equal(created.body.project.name, 'Cena da floresta');
    assert.equal((await request('/api/projects', { method: 'POST', body: JSON.stringify({ name: 'cena da FLORESTA' }) })).status, 409);
    const listing = await request('/api/projects?search=floresta');
    assert.equal(listing.body.projects.length, 1);
    assert.equal(listing.body.projects[0].name, 'Cena da floresta');
  });
});

test('cada projeto mantém seus próprios layers; referências World e Editor são persistidas', async () => {
  await withServer(async ({ db, request }) => {
    const first = await request('/api/projects', { method: 'POST', body: JSON.stringify({ name: 'Projeto A' }) });
    const second = await request('/api/projects', { method: 'POST', body: JSON.stringify({ name: 'Projeto B' }) });
    const projectA = first.body.project.id;
    const projectB = second.body.project.id;

    assert.equal((await request(`/api/projects/${projectA}/layers`, { method: 'POST', body: JSON.stringify({ name: '' }) })).status, 400);
    const layerResponse = await request(`/api/projects/${projectA}/layers`, { method: 'POST', body: JSON.stringify({ name: 'Personagem' }) });
    assert.equal(layerResponse.status, 201);
    const layerId = layerResponse.body.layer.id;
    assert.equal(layerResponse.body.layer.worldDefined, 0);
    assert.equal((await request(`/api/projects/${projectA}/layers`, { method: 'POST', body: JSON.stringify({ name: 'personagem' }) })).status, 409);

    assert.equal((await request(`/api/layers/${layerId}/define-world`, { method: 'PATCH', body: JSON.stringify({ x: '', y: 0, z: 24 }) })).status, 400);
    const world = await request(`/api/layers/${layerId}/define-world`, { method: 'PATCH', body: JSON.stringify({ x: 2.5, y: -1, z: 24 }) });
    assert.equal(world.status, 200);
    assert.equal(world.body.layer.worldX, 2.5);
    assert.equal(world.body.layer.refWorldZ, 24);
    assert.equal(world.body.layer.worldDefined, 1);

    assert.equal((await request(`/api/layers/${layerId}/define-editor`, { method: 'PATCH', body: JSON.stringify({ x: 0, y: 0, scale: 0 }) })).status, 400);
    const editor = await request(`/api/layers/${layerId}/define-editor`, { method: 'PATCH', body: JSON.stringify({ x: 15, y: -8, scale: 125 }) });
    assert.equal(editor.status, 200);
    assert.equal(editor.body.layer.editorScale, 125);
    assert.equal(editor.body.layer.refEditorScale, 125);
    assert.equal(editor.body.layer.editorDefined, 1);

    const projectALayers = await request(`/api/projects/${projectA}/layers`);
    const projectBLayers = await request(`/api/projects/${projectB}/layers`);
    assert.equal(projectALayers.body.layers.length, 1);
    assert.equal(projectBLayers.body.layers.length, 0);

    const tableNames = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((row) => row.name);
    assert.ok(!tableNames.includes('camera'), 'A câmera não deve ter uma tabela nem dados persistidos.');
  });
});

test('renomeia e exclui layers; excluir projeto remove seus layers', async () => {
  await withServer(async ({ db, request }) => {
    const project = await request('/api/projects', { method: 'POST', body: JSON.stringify({ name: 'Projeto Exclusão' }) });
    const projectId = project.body.project.id;
    const layer = await request(`/api/projects/${projectId}/layers`, { method: 'POST', body: JSON.stringify({ name: 'Layer 1' }) });
    const layerId = layer.body.layer.id;
    assert.equal((await request(`/api/layers/${layerId}/name`, { method: 'PATCH', body: JSON.stringify({ name: 'Plano de fundo' }) })).status, 200);
    assert.equal((await request(`/api/layers/${layerId}`)).body.layer.name, 'Plano de fundo');
    assert.equal((await request(`/api/layers/${layerId}`, { method: 'DELETE' })).status, 200);
    assert.equal((await request(`/api/projects/${projectId}/layers`)).body.layers.length, 0);

    await request(`/api/projects/${projectId}/layers`, { method: 'POST', body: JSON.stringify({ name: 'Layer 2' }) });
    assert.equal((await request(`/api/projects/${projectId}`, { method: 'DELETE' })).status, 200);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM layer WHERE id_projeto = ?').get(projectId).count, 0);
  });
});
