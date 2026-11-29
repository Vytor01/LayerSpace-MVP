const state = {
  projects: [],
  currentProject: null,
  layers: [],
  selectedLayerId: null,
  projectModalMode: 'create'
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Erro HTTP ${response.status}`);
  return data;
}

function toast(message, type = 'success') {
  const item = document.createElement('div');
  item.className = `toast ${type}`;
  item.textContent = message;
  $('#toastRegion').append(item);
  window.setTimeout(() => item.remove(), 3600);
}

function formatDate(value) {
  if (!value) return 'Agora';
  const normalized = value.includes('T') ? value : value.replace(' ', 'T') + 'Z';
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return 'Agora';
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(date);
}

function showView(view) {
  $('#homeView').classList.toggle('hidden', view !== 'home');
  $('#editorView').classList.toggle('hidden', view !== 'editor');
}

async function loadProjects(search = '') {
  const data = await api(`/api/projects?search=${encodeURIComponent(search)}`);
  state.projects = data.projects;
  renderProjects();
}

function renderProjects() {
  const grid = $('#projectGrid');
  const empty = $('#homeEmpty');
  const searchEmpty = $('#searchEmpty');
  const hasSearch = $('#projectSearch').value.trim().length > 0;
  $('#projectCount').textContent = `${state.projects.length} ${state.projects.length === 1 ? 'projeto' : 'projetos'}`;
  grid.innerHTML = state.projects.map((project, index) => `
    <article class="project-card" role="button" tabindex="0" data-action="open-project" data-id="${project.id}" aria-label="Abrir projeto ${escapeHtml(project.name)}">
      <div class="project-card-top">
        <div class="project-symbol">${String.fromCharCode(65 + (index % 26))}</div>
        <span class="card-arrow">↗</span>
      </div>
      <h3>${escapeHtml(project.name)}</h3>
      <p>${escapeHtml(project.description || 'Sem descrição adicionada.')}</p>
      <div class="project-meta"><strong>${project.layerCount} ${project.layerCount === 1 ? 'layer' : 'layers'}</strong><span>Atualizado em ${formatDate(project.updatedAt)}</span></div>
    </article>
  `).join('');
  empty.classList.toggle('hidden', state.projects.length > 0 || hasSearch);
  searchEmpty.classList.toggle('hidden', state.projects.length > 0 || !hasSearch);
  grid.classList.toggle('hidden', state.projects.length === 0);
}

async function openProject(projectId) {
  try {
    const data = await api(`/api/projects/${projectId}`);
    state.currentProject = data.project;
    state.layers = data.layers;
    state.selectedLayerId = state.layers[0]?.id ?? null;
    $('#layerSearch').value = '';
    $('#editorProjectName').textContent = state.currentProject.name;
    showView('editor');
    renderEditor();
  } catch (error) { toast(error.message, 'error'); }
}

function selectedLayer() {
  return state.layers.find((layer) => layer.id === state.selectedLayerId) || null;
}

function renderEditor() {
  if (!state.currentProject) return;
  $('#editorProjectName').textContent = state.currentProject.name;
  $('#depthLayerCount').textContent = state.layers.length;
  renderDepthTrack();
  renderLayerList();
  renderProperties();
}

function renderDepthTrack() {
  const track = $('#depthTrack');
  if (!state.layers.length) {
    track.innerHTML = `
      <div class="track-camera" aria-label="Câmera fixa">
        <svg viewBox="0 0 48 40"><path d="M4 7h25a3 3 0 0 1 3 3v20a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3V10a3 3 0 0 1 3-3Zm29 8 12-7v24l-12-7V15Z"/></svg>
      </div><span class="track-camera-label">CÂMERA</span><div class="track-empty">Adicione um layer para visualizar a profundidade</div>`;
    return;
  }
  const sorted = [...state.layers].sort((a, b) => a.worldZ - b.worldZ || a.id - b.id);
  const zs = sorted.map((layer) => Number(layer.worldZ));
  const min = Math.min(...zs);
  const max = Math.max(...zs);
  const camera = `
    <div class="track-camera" title="Câmera fixa - sem posição armazenada">
      <svg viewBox="0 0 48 40"><path d="M4 7h25a3 3 0 0 1 3 3v20a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3V10a3 3 0 0 1 3-3Zm29 8 12-7v24l-12-7V15Z"/></svg>
    </div><span class="track-camera-label">CÂMERA</span>`;
  const markers = sorted.map((layer, index) => {
    let normalized;
    if (sorted.length === 1) normalized = 0.45;
    else if (max === min) normalized = index / (sorted.length - 1);
    else normalized = (Number(layer.worldZ) - min) / (max - min);
    const left = 23 + normalized * 70;
    const selected = layer.id === state.selectedLayerId;
    return `<button class="track-marker ${selected ? 'selected' : ''}" style="left:${left}%" data-action="select-layer" data-id="${layer.id}" title="${escapeHtml(layer.name)} · Z ${layer.worldZ}" aria-label="Selecionar ${escapeHtml(layer.name)}">
      <span class="track-marker-bar" style="background:${escapeHtml(layer.color)}"></span><span class="track-marker-label">${escapeHtml(layer.name)}</span>
    </button>`;
  }).join('');
  track.innerHTML = camera + markers;
}

function renderLayerList() {
  const list = $('#layerList');
  const search = $('#layerSearch').value.trim().toLocaleLowerCase('pt-BR');
  const layers = state.layers.filter((layer) => layer.name.toLocaleLowerCase('pt-BR').includes(search));
  if (!layers.length) {
    list.innerHTML = `<div class="layer-list-empty">${state.layers.length ? 'Nenhum layer corresponde à busca.' : 'Este projeto ainda não tem layers.<br>Use Adicionar para criar o primeiro.'}</div>`;
    return;
  }
  list.innerHTML = layers.map((layer) => `
    <button class="layer-list-item ${layer.id === state.selectedLayerId ? 'selected' : ''}" data-action="select-layer" data-id="${layer.id}">
      <span class="layer-color-dot" style="background:${escapeHtml(layer.color)}"></span>
      <span class="layer-list-name">${escapeHtml(layer.name)}</span>
      <span class="layer-list-z">Z ${Number(layer.worldZ).toLocaleString('pt-BR')}</span>
    </button>
  `).join('');
}

function renderProperties() {
  const layer = selectedLayer();
  $('#noLayerSelected').classList.toggle('hidden', Boolean(layer));
  $('#layerProperties').classList.toggle('hidden', !layer);
  if (!layer) return;

  $('#selectedLayerTitle').textContent = layer.name;
  $('#layerName').value = layer.name;
  $('#worldX').value = layer.worldX;
  $('#worldY').value = layer.worldY;
  $('#worldZ').value = layer.worldZ;
  $('#editorX').value = layer.editorX;
  $('#editorY').value = layer.editorY;
  $('#editorScale').value = layer.editorScale;
  const worldStatus = $('#worldStatus');
  const editorStatus = $('#editorStatus');
  worldStatus.textContent = layer.worldDefined ? '✓ Referência World definida e salva' : 'Referência World ainda não definida';
  worldStatus.classList.toggle('is-defined', Boolean(layer.worldDefined));
  editorStatus.textContent = layer.editorDefined ? '✓ Referência Editor definida e salva' : 'Referência Editor ainda não definida';
  editorStatus.classList.toggle('is-defined', Boolean(layer.editorDefined));
}

async function refreshCurrentProject(keepSelection = true) {
  if (!state.currentProject) return;
  const previousId = keepSelection ? state.selectedLayerId : null;
  const data = await api(`/api/projects/${state.currentProject.id}`);
  state.currentProject = data.project;
  state.layers = data.layers;
  state.selectedLayerId = state.layers.some((layer) => layer.id === previousId)
    ? previousId
    : (state.layers[0]?.id ?? null);
  renderEditor();
}

function openProjectModal(mode = 'create') {
  state.projectModalMode = mode;
  const editing = mode === 'edit';
  $('#projectModalTitle').textContent = editing ? 'Editar projeto' : 'Novo projeto';
  $('#projectSubmit').textContent = editing ? 'Salvar alterações' : 'Criar projeto';
  $('#projectName').value = editing ? state.currentProject.name : '';
  $('#projectDescription').value = editing ? state.currentProject.description : '';
  $('#projectModal').classList.remove('hidden');
  $('#projectName').focus();
}

function openLayerModal() {
  if (!state.currentProject) return;
  $('#newLayerName').value = '';
  $('#layerModal').classList.remove('hidden');
  $('#newLayerName').focus();
}

function closeModals() { $$('.modal').forEach((modal) => modal.classList.add('hidden')); }

function numericInput(id) {
  const value = $(id).value.trim();
  if (value === '') throw new Error('Preencha todos os campos antes de definir.');
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error('Todos os valores precisam ser números válidos.');
  return number;
}

async function handleWorldDefine(event) {
  event.preventDefault();
  const layer = selectedLayer();
  if (!layer) return;
  try {
    const payload = { x: numericInput('#worldX'), y: numericInput('#worldY'), z: numericInput('#worldZ') };
    const data = await api(`/api/layers/${layer.id}/define-world`, { method: 'PATCH', body: JSON.stringify(payload) });
    await refreshCurrentProject();
    toast(data.message);
  } catch (error) { toast(error.message, 'error'); }
}

async function handleEditorDefine(event) {
  event.preventDefault();
  const layer = selectedLayer();
  if (!layer) return;
  try {
    const payload = { x: numericInput('#editorX'), y: numericInput('#editorY'), scale: numericInput('#editorScale') };
    if (payload.scale <= 0) throw new Error('A escala precisa ser maior que zero.');
    const data = await api(`/api/layers/${layer.id}/define-editor`, { method: 'PATCH', body: JSON.stringify(payload) });
    await refreshCurrentProject();
    toast(data.message);
  } catch (error) { toast(error.message, 'error'); }
}

async function handleAction(action, target) {
  const id = Number(target.dataset.id);
  switch (action) {
    case 'go-home':
      state.currentProject = null;
      state.layers = [];
      state.selectedLayerId = null;
      $('#projectSearch').value = '';
      showView('home');
      await loadProjects();
      break;
    case 'new-project': openProjectModal('create'); break;
    case 'open-project': await openProject(id); break;
    case 'edit-project': openProjectModal('edit'); break;
    case 'new-layer': openLayerModal(); break;
    case 'select-layer':
      state.selectedLayerId = id;
      renderEditor();
      break;
    case 'delete-layer': {
      const layer = selectedLayer();
      if (!layer || !window.confirm(`Excluir o layer "${layer.name}"? Esta ação não pode ser desfeita.`)) break;
      try {
        await api(`/api/layers/${layer.id}`, { method: 'DELETE' });
        state.selectedLayerId = null;
        await refreshCurrentProject(false);
        toast('Layer excluído.');
      } catch (error) { toast(error.message, 'error'); }
      break;
    }
    case 'delete-project':
      if (!state.currentProject || !window.confirm(`Excluir o projeto "${state.currentProject.name}" e todos os seus layers?`)) break;
      try {
        await api(`/api/projects/${state.currentProject.id}`, { method: 'DELETE' });
        state.currentProject = null;
        state.layers = [];
        state.selectedLayerId = null;
        showView('home');
        await loadProjects();
        toast('Projeto excluído.');
      } catch (error) { toast(error.message, 'error'); }
      break;
    case 'close-modal': closeModals(); break;
    case 'help': $('#helpModal').classList.remove('hidden'); break;
  }
}

$('#projectForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = $('#projectName').value.trim();
  const description = $('#projectDescription').value.trim();
  try {
    if (!name) throw new Error('Informe um nome para o projeto.');
    if (state.projectModalMode === 'edit') {
      const data = await api(`/api/projects/${state.currentProject.id}`, { method: 'PATCH', body: JSON.stringify({ name, description }) });
      state.currentProject = data.project;
      $('#editorProjectName').textContent = data.project.name;
      closeModals();
      toast(data.message);
      await loadProjects();
    } else {
      const data = await api('/api/projects', { method: 'POST', body: JSON.stringify({ name, description }) });
      closeModals();
      $('#projectSearch').value = '';
      await loadProjects();
      toast(data.message);
      await openProject(data.project.id);
    }
  } catch (error) { toast(error.message, 'error'); }
});

$('#layerForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = $('#newLayerName').value.trim();
  try {
    if (!name) throw new Error('Informe um nome para o layer.');
    const data = await api(`/api/projects/${state.currentProject.id}/layers`, { method: 'POST', body: JSON.stringify({ name }) });
    closeModals();
    await refreshCurrentProject(false);
    state.selectedLayerId = data.layer.id;
    renderEditor();
    toast(data.message);
  } catch (error) { toast(error.message, 'error'); }
});

$('#layerNameForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const layer = selectedLayer();
  if (!layer) return;
  const name = $('#layerName').value.trim();
  try {
    const data = await api(`/api/layers/${layer.id}/name`, { method: 'PATCH', body: JSON.stringify({ name }) });
    await refreshCurrentProject();
    toast(data.message);
  } catch (error) { toast(error.message, 'error'); }
});

$('#worldForm').addEventListener('submit', handleWorldDefine);
$('#editorForm').addEventListener('submit', handleEditorDefine);
$('#projectSearch').addEventListener('input', async (event) => {
  try { await loadProjects(event.target.value.trim()); }
  catch (error) { toast(error.message, 'error'); }
});
$('#layerSearch').addEventListener('input', renderLayerList);

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  handleAction(target.dataset.action, target);
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeModals();
  if (event.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName) && $('#homeView').classList.contains('hidden') === false) {
    event.preventDefault(); $('#projectSearch').focus();
  }
  const card = event.target.closest?.('.project-card');
  if (card && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault(); openProject(Number(card.dataset.id));
  }
});

(async function init() {
  try {
    await api('/api/health');
    await loadProjects();
  } catch (error) {
    toast(`Não foi possível iniciar a aplicação: ${error.message}`, 'error');
  }
})();
