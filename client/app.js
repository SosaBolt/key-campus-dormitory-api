const $ = (selector, root = document) => root.querySelector(selector);
const state = { token: localStorage.getItem('dormitoryToken'), user: null, rooms: [], stays: [], requests: [], users: [], auditLogs: [], authMode: 'login', roomAvailability: 'all', stayFilter: 'active', mapBuilding: 'all' };

async function api(path, options = {}) {
  const headers = { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}), ...options.headers };
  const response = await fetch(`/api${path}`, { ...options, headers });
  if (response.status === 204) return null;
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result?.error?.message || `Ошибка HTTP ${response.status}`);
  return result.data;
}
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const dateText = value => value ? new Date(value).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
function toast(text) { const el = $('#toast'); el.textContent = text; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 2800); }
function showError(id, message) {
  const target = $(id);
  if (target) target.textContent = message;
  else if (message) toast(message);
}

function showAuth(mode = 'login') {
  state.authMode = mode;
  $('#auth-view').classList.remove('hidden'); $('#dashboard').classList.add('hidden');
  $('#name-wrap').classList.toggle('hidden', mode !== 'register');
  $('#auth-title').textContent = mode === 'login' ? 'С возвращением' : 'Добро пожаловать';
  $('#auth-subtitle').textContent = mode === 'login' ? 'Войди, чтобы управлять своим проживанием.' : 'Создай аккаунт жильца, чтобы начать.';
  $('#auth-submit').textContent = mode === 'login' ? 'Войти в кабинет' : 'Создать аккаунт';
  document.querySelectorAll('.auth-tab').forEach(tab => tab.classList.toggle('selected', tab.dataset.mode === mode));
  showError('#auth-error', '');
}
function renderRooms() {
  const query = $('#room-search').value.trim().toLowerCase();
  const items = state.rooms.filter(r => {
    const matchesQuery = `${r.number} ${r.building}`.toLowerCase().includes(query);
    const freeBeds = r.beds - (r.stays?.length || 0);
    const matchesAvailability = state.roomAvailability === 'all' || (state.roomAvailability === 'available' ? freeBeds > 0 : freeBeds === 0);
    return matchesQuery && matchesAvailability;
  });
  const emptyText = state.roomAvailability === 'available' ? 'Свободных комнат по этому запросу не найдено.' : state.roomAvailability === 'full' ? 'Полных комнат по этому запросу не найдено.' : 'Комнаты пока не добавлены.';
  $('#rooms-empty').textContent = emptyText;
  $('#rooms-empty').classList.toggle('hidden', items.length > 0);
  $('#room-list').innerHTML = items.map(room => {
    const occupied = room.stays?.length || 0, free = Math.max(0, room.beds - occupied);
    return `<article class="room-card"><div class="room-symbol">⌂</div><div class="room-card-body"><div class="room-name">Комната ${esc(room.number)}</div><div class="room-meta">${esc(room.building)} · ${room.floor} этаж</div></div><div class="room-capacity"><strong>${occupied}/${room.beds}</strong><div class="room-free">${free ? `${free} свободно` : 'занята'}</div></div></article>`;
  }).join('');
  $('#stat-rooms').textContent = state.rooms.length;
}
function renderOccupancy() {
  const totalBeds = state.rooms.reduce((sum, room) => sum + room.beds, 0);
  const occupiedBeds = state.rooms.reduce((sum, room) => sum + Math.min(room.beds, room.stays?.length || 0), 0);
  const freeBeds = Math.max(0, totalBeds - occupiedBeds);
  const percent = totalBeds ? Math.round(occupiedBeds / totalBeds * 100) : 0;
  $('#occupancy-ring').style.setProperty('--occupancy', `${percent}%`);
  $('#occupancy-percent').textContent = `${percent}%`;
  $('#occupancy-beds').textContent = `${occupiedBeds} из ${totalBeds} мест`;
  $('#occupancy-free').textContent = `${freeBeds} свободно`;
  $('#occupancy-total').textContent = `${state.rooms.length} комнат`;

  const buildings = new Map();
  state.rooms.forEach(room => {
    const name = room.building || 'Корпус не указан';
    const item = buildings.get(name) || { beds: 0, occupied: 0, rooms: 0 };
    item.beds += room.beds;
    item.occupied += Math.min(room.beds, room.stays?.length || 0);
    item.rooms += 1;
    buildings.set(name, item);
  });
  $('#building-list').innerHTML = buildings.size ? [...buildings.entries()].map(([name, item]) => {
    const load = item.beds ? Math.round(item.occupied / item.beds * 100) : 0;
    const free = Math.max(0, item.beds - item.occupied);
    return `<button class="building-row" type="button" data-building="${esc(name)}" aria-label="Показать комнаты: ${esc(name)}"><span class="building-row-top"><strong>${esc(name)}</strong><span>${item.rooms} комн.</span></span><span class="building-progress"><span style="width:${load}%"></span></span><span class="building-row-bottom"><span>${item.occupied} из ${item.beds} мест занято</span><b>${free} свободно</b></span></button>`;
  }).join('') : '<div class="empty-state">Добавь комнаты, чтобы увидеть аналитику.</div>';
  document.querySelectorAll('[data-building]').forEach(button => button.addEventListener('click', () => {
    $('#room-filter').value = 'all';
    state.roomAvailability = 'all';
    $('#room-search').value = button.dataset.building;
    renderRooms();
    $('#rooms').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
}
function renderFloorMap() {
  const buildingSelect = $('#map-building');
  const buildings = [...new Set(state.rooms.map(room => room.building || 'Корпус не указан'))].sort((a, b) => a.localeCompare(b, 'ru'));
  buildingSelect.innerHTML = '<option value="all">Все корпуса</option>' + buildings.map(name => `<option value="${esc(name)}">${esc(name)}</option>`).join('');
  if (state.mapBuilding !== 'all' && !buildings.includes(state.mapBuilding)) state.mapBuilding = 'all';
  buildingSelect.value = state.mapBuilding;
  const selectedRooms = state.rooms.filter(room => state.mapBuilding === 'all' || (room.building || 'Корпус не указан') === state.mapBuilding);
  const groups = new Map();
  selectedRooms.forEach(room => {
    const building = room.building || 'Корпус не указан';
    const key = `${building}__${room.floor}`;
    const group = groups.get(key) || { building, floor: room.floor, rooms: [] };
    group.rooms.push(room);
    groups.set(key, group);
  });
  const floors = [...groups.values()].sort((a, b) => a.building.localeCompare(b.building, 'ru') || a.floor - b.floor);
  $('#floor-map-content').innerHTML = floors.length ? floors.map(group => `<section class="floor-row"><div class="floor-label"><strong>${esc(group.building)}</strong><span>${group.floor} этаж</span></div><div class="floor-rooms">${group.rooms.map(room => {
    const occupied = room.stays?.length || 0;
    const free = Math.max(0, room.beds - occupied);
    return `<button class="map-room ${free ? 'has-space' : 'is-full'}" type="button" data-floor-room="${esc(room.number)}" aria-label="Комната ${esc(room.number)}, свободно мест: ${free}"><strong>${esc(room.number)}</strong><span>${occupied}/${room.beds}</span></button>`;
  }).join('')}</div></section>`).join('') : '<div class="empty-state">Пока нет комнат для отображения на карте.</div>';
  document.querySelectorAll('[data-floor-room]').forEach(button => button.addEventListener('click', () => {
    $('#room-filter').value = 'all';
    state.roomAvailability = 'all';
    $('#room-search').value = button.dataset.floorRoom;
    renderRooms();
    $('#rooms').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
}
function renderUrgentRequests() {
  const urgent = state.requests.filter(request => request.priority === 'HIGH' && ['OPEN', 'IN_PROGRESS'].includes(request.status));
  $('#urgent-nav').classList.toggle('hidden', urgent.length === 0);
  $('#urgent-nav-count').textContent = urgent.length;
  $('#urgent-total').textContent = urgent.length;
  $('#urgent-alerts').classList.toggle('hidden', urgent.length === 0);
  $('#urgent-list').innerHTML = urgent.length ? urgent.slice(0, 5).map(request => `<button class="urgent-item" type="button" data-open-request="${esc(request.id)}"><span class="urgent-mark">!</span><span class="urgent-copy"><strong>${esc(request.title)}</strong><small>${esc(request.user?.fullName || 'Жилец')} · ${esc(request.stay?.room ? `Комната ${request.stay.room.number}` : 'Комната не указана')}</small></span><span class="urgent-state">${request.status === 'OPEN' ? 'Новая' : 'В работе'}</span></button>`).join('') : '';
  document.querySelectorAll('[data-open-request]').forEach(button => button.addEventListener('click', () => {
    const card = [...document.querySelectorAll('[data-request-card]')].find(item => item.dataset.requestCard === button.dataset.openRequest);
    card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }));
}
function renderResidents() {
  const query = $('#resident-search').value.trim().toLocaleLowerCase('ru-RU');
  const activeByUser = new Map(state.stays.filter(stay => stay.status === 'ACTIVE').map(stay => [stay.userId, stay]));
  const residents = state.users.filter(user => user.role === 'user').filter(user => {
    const stay = activeByUser.get(user.id);
    const room = stay?.room?.number || '';
    return `${user.fullName} ${user.email} ${room} ${stay?.room?.building || ''}`.toLocaleLowerCase('ru-RU').includes(query);
  });
  $('#resident-list').innerHTML = residents.length ? residents.map(user => {
    const stay = activeByUser.get(user.id);
    const stays = state.stays.filter(item => item.userId === user.id);
    const requests = state.requests.filter(item => item.userId === user.id);
    const openRequests = requests.filter(item => ['OPEN', 'IN_PROGRESS'].includes(item.status)).length;
    const history = stays.length ? stays.map(item => `<div class="resident-record"><span>${esc(item.room?.building || '')} · комната ${esc(item.room?.number || '—')}</span><small>${dateText(item.startsAt)}${item.endsAt ? ` — ${dateText(item.endsAt)}` : ' — по настоящее время'} · ${item.status === 'ACTIVE' ? 'Активно' : 'Завершено'}</small></div>`).join('') : '<p class="resident-empty">Записей о проживании пока нет.</p>';
    const requestHistory = requests.length ? requests.slice(0, 4).map(item => `<div class="resident-record"><span>${esc(item.title)}</span><small>${dateText(item.createdAt)} · ${item.status === 'OPEN' ? 'Новая' : item.status === 'IN_PROGRESS' ? 'В работе' : item.status === 'RESOLVED' ? 'Решена' : 'Отклонена'}</small></div>`).join('') : '<p class="resident-empty">Заявок пока нет.</p>';
    return `<article class="resident-card"><div class="resident-card-head"><span class="resident-avatar">${esc(user.fullName.trim().charAt(0).toUpperCase())}</span><div class="resident-identity"><strong>${esc(user.fullName)}</strong><span>${esc(user.email)}</span></div><span class="status-pill ${stay ? 'active' : 'neutral'}">${stay ? 'Проживает' : 'Без заселения'}</span></div><div class="resident-summary"><span>${stay ? `Комната ${esc(stay.room?.number)} · ${esc(stay.room?.building)}` : 'Место не назначено'}</span><span>${stays.length} засел. · ${openRequests} заявок в работе</span></div><details class="resident-details"><summary>История проживания и заявки</summary><div class="resident-detail-columns"><div><b>Проживания</b>${history}</div><div><b>Заявки</b>${requestHistory}</div></div></details></article>`;
  }).join('') : '<div class="empty-state">По этому запросу жильцы не найдены.</div>';
}
const auditActionNames = { RESIDENT_REGISTERED: 'Зарегистрирован жилец', ROOM_CREATED: 'Добавлена комната', ROOM_UPDATED: 'Изменена комната', ROOM_DELETED: 'Удалена комната', STAY_CREATED: 'Заселён жилец', RESIDENT_CHECKED_OUT: 'Выселен жилец', STAY_ROOM_CHANGED: 'Изменена комната проживания', STAY_UPDATED: 'Изменено проживание', STAY_DELETED: 'Удалено проживание', REQUEST_CREATED: 'Создана заявка', REQUEST_STATUS_CHANGED: 'Изменён статус заявки', REQUEST_UPDATED: 'Изменена заявка', REQUEST_DELETED: 'Удалена заявка' };
function renderAudit() {
  $('#audit-list').innerHTML = state.auditLogs.length ? state.auditLogs.map(log => {
    const details = log.details || {};
    const subject = details.resident || details.fullName || details.roomNumber || details.title || details.email || 'Запись обновлена';
    const place = [details.building, details.roomNumber ? `комната ${details.roomNumber}` : ''].filter(Boolean).join(' · ');
    const extra = details.status ? `Статус: ${details.status}` : details.priority ? `Приоритет: ${details.priority}` : '';
    return `<article class="audit-item"><span class="audit-dot ${log.action.includes('DELETED') ? 'danger' : log.action.includes('CHECKED_OUT') ? 'amber' : ''}"></span><div class="audit-copy"><strong>${esc(auditActionNames[log.action] || log.action)}</strong><span>${esc(subject)}${place ? ` · ${esc(place)}` : ''}${extra ? ` · ${esc(extra)}` : ''}</span><small>${esc(log.actor?.fullName || 'Администратор')} · ${new Date(log.createdAt).toLocaleString('ru-RU')}</small></div></article>`;
  }).join('') : '<div class="empty-state">Пока нет записанных действий. Они появятся после заселения, выселения или изменения заявки.</div>';
}
function renderStays() {
  const active = state.stays.filter(s => s.status === 'ACTIVE');
  $('#stat-stays').textContent = active.length;
  $('#stay-status').textContent = active.length ? `${active.length} активно` : 'Нет активного места';
  $('#stay-status').className = `status-pill ${active.length ? 'active' : 'neutral'}`;
  const statusNames = { ACTIVE: 'Активно', COMPLETED: 'Завершено', CANCELLED: 'Отменено' };
  $('#stay-filter').value = state.stayFilter;
  const visible = state.stays.filter(stay => state.stayFilter === 'all' || (state.stayFilter === 'active' ? stay.status === 'ACTIVE' : stay.status !== 'ACTIVE'));
  const emptyText = state.stayFilter === 'history' ? 'История проживания пока пуста.' : state.stayFilter === 'all' ? 'Записей о проживании пока нет.' : 'Активных заселений пока нет.';
  $('#stay-list').innerHTML = visible.length ? visible.map(s => `<article class="stay-card"><div class="stay-room"><strong>Комната ${esc(s.room?.number || '—')}</strong><span class="status-pill ${s.status === 'ACTIVE' ? 'active' : 'neutral'}">${statusNames[s.status] || esc(s.status)}</span></div><div class="stay-location">${esc(s.room?.building || '')} · ${s.room?.floor ?? '—'} этаж</div><div class="stay-date">С ${dateText(s.startsAt)}${s.endsAt ? ` по ${dateText(s.endsAt)}` : ''}</div>${state.user.role === 'admin' ? `<div class="request-meta">Жилец: ${esc(s.user?.fullName)} · ${esc(s.user?.email)}</div>` : ''}${state.user.role === 'admin' && s.status === 'ACTIVE' ? `<button class="secondary-button checkout-button" type="button" data-checkout-id="${esc(s.id)}">Выселить</button>` : ''}</article>`).join('') : `<div class="empty-state">${emptyText}</div>`;
  if (state.user.role === 'admin') document.querySelectorAll('[data-checkout-id]').forEach(button => button.addEventListener('click', async () => {
    if (!window.confirm('Завершить проживание этого жильца и освободить место?')) return;
    button.disabled = true;
    try {
      await api(`/stays/${button.dataset.checkoutId}`, { method: 'PATCH', body: JSON.stringify({ status: 'COMPLETED', endsAt: new Date().toISOString() }) });
      await refreshData();
      toast('Проживание завершено, место освобождено');
    } catch (error) { button.disabled = false; toast(error.message); }
  }));
}
function renderStayOptions() {
  const userSelect = $('#stay-user-select');
  const roomSelect = $('#stay-room-select');
  if (!userSelect || !roomSelect) return;
  const assigned = new Set(state.stays.filter(s => s.status === 'ACTIVE').map(s => s.userId));
  const availableUsers = state.users.filter(u => u.role === 'user' && !assigned.has(u.id));
  const availableRooms = state.rooms.map(room => {
    const occupied = room.stays?.length || 0;
    return { ...room, free: Math.max(0, room.beds - occupied) };
  }).filter(room => room.free > 0);
  userSelect.innerHTML = '<option value="">Выберите жильца</option>' + availableUsers.map(u => `<option value="${esc(u.id)}">${esc(u.fullName)} · ${esc(u.email)}</option>`).join('');
  roomSelect.innerHTML = '<option value="">Выберите свободную комнату</option>' + availableRooms.map(r => `<option value="${esc(r.id)}">${esc(r.number)} · ${esc(r.building)}, этаж ${r.floor} · свободно мест: ${r.free}</option>`).join('');
  if (!availableUsers.length) userSelect.innerHTML += '<option value="" disabled>Нет жильцов без активного заселения</option>';
  if (!availableRooms.length) roomSelect.innerHTML += '<option value="" disabled>Нет свободных мест</option>';
}
function renderRequests() {
  $('#request-count').textContent = state.requests.filter(r => ['OPEN', 'IN_PROGRESS'].includes(r.status)).length;
  $('#request-total').textContent = `${state.requests.length} заявок`;
  const open = state.requests.filter(r => ['OPEN', 'IN_PROGRESS'].includes(r.status)).length;
  $('#stat-open').textContent = open;
  $('#request-list').innerHTML = state.requests.length ? state.requests.map(r => `<article class="request-item" data-request-card="${esc(r.id)}"><span class="request-bullet" style="background:${r.status === 'RESOLVED' ? '#67a477' : r.priority === 'HIGH' ? '#c7795e' : '#d5ad5b'}"></span><div class="request-item-body"><div class="request-title">${esc(r.title)}</div><div class="request-desc">${esc(r.description)}</div><div class="request-meta">${esc(r.stay?.room ? `Комната ${r.stay.room.number} · ` : '')}${dateText(r.createdAt)} · ${esc(r.priority)}</div>${r.adminNote ? `<div class="request-meta">Комментарий: ${esc(r.adminNote)}</div>` : ''}</div>${state.user.role === 'admin' ? `<label class="request-admin"><select data-request-id="${esc(r.id)}" aria-label="Статус заявки"><option value="OPEN" ${r.status === 'OPEN' ? 'selected' : ''}>Новая</option><option value="IN_PROGRESS" ${r.status === 'IN_PROGRESS' ? 'selected' : ''}>В работе</option><option value="RESOLVED" ${r.status === 'RESOLVED' ? 'selected' : ''}>Решена</option><option value="REJECTED" ${r.status === 'REJECTED' ? 'selected' : ''}>Отклонена</option></select></label>` : `<span class="status-pill ${r.status === 'RESOLVED' ? 'active' : 'neutral'}">${esc(r.status)}</span>`}</article>`).join('') : '<div class="empty-state">Заявок пока нет. Если что-то понадобится — создай первую.</div>';
  if (state.user.role === 'admin') document.querySelectorAll('[data-request-id]').forEach(select => select.addEventListener('change', async event => {
    try { await api(`/requests/${event.target.dataset.requestId}`, { method: 'PATCH', body: JSON.stringify({ status: event.target.value }) }); await refreshData(); toast('Статус заявки обновлён'); }
    catch (error) { toast(error.message); await refreshData(); }
  }));
}
function renderDashboard() {
  const user = state.user;
  $('#auth-view').classList.add('hidden'); $('#dashboard').classList.remove('hidden');
  $('#profile-name').textContent = user.fullName; $('#welcome-name').textContent = user.fullName;
  $('#avatar').textContent = user.fullName.trim().charAt(0).toUpperCase() || 'Ж';
  $('#stat-role').textContent = user.role.toUpperCase(); $('#stat-email').textContent = user.email;
  $('#admin-panel').classList.toggle('hidden', user.role !== 'admin');
  $('#checkin-jump').classList.toggle('hidden', user.role !== 'admin');
  $('#residents').classList.toggle('hidden', user.role !== 'admin');
  $('#residents-nav').classList.toggle('hidden', user.role !== 'admin');
  $('#audit-log').classList.toggle('hidden', user.role !== 'admin');
  $('#audit-nav').classList.toggle('hidden', user.role !== 'admin');
  $('#request-form').classList.toggle('hidden', user.role === 'admin');
  renderRooms(); renderOccupancy(); renderFloorMap(); renderStays(); renderRequests(); renderUrgentRequests(); renderStayOptions();
  if (user.role === 'admin') { renderResidents(); renderAudit(); }
}
async function refreshData() {
  const isAdmin = state.user?.role === 'admin';
  const [rooms, stays, requests, users, auditLogs] = await Promise.all([api('/rooms'), api('/stays'), api('/requests'), isAdmin ? api('/auth/users') : Promise.resolve([]), isAdmin ? api('/audit') : Promise.resolve([])]);
  state.rooms = rooms; state.stays = stays; state.requests = requests; state.users = users; state.auditLogs = auditLogs; renderDashboard();
}
async function enter(token) {
  state.token = token; localStorage.setItem('dormitoryToken', token);
  try { state.user = await api('/auth/me'); await refreshData(); }
  catch (error) { state.token = null; state.user = null; localStorage.removeItem('dormitoryToken'); showAuth(); throw error; }
}

document.querySelectorAll('.auth-tab').forEach(button => button.addEventListener('click', () => showAuth(button.dataset.mode)));
$('#auth-form').addEventListener('submit', async event => {
  event.preventDefault(); showError('#auth-error', '');
  const data = Object.fromEntries(new FormData(event.currentTarget));
  if (state.authMode === 'login') delete data.fullName;
  try {
    const result = await api(state.authMode === 'login' ? '/auth/login' : '/auth/register', { method: 'POST', body: JSON.stringify(data) });
    await enter(result.accessToken); toast(state.authMode === 'register' ? 'Аккаунт создан' : 'Вход выполнен');
  } catch (error) { showError('#auth-error', error.message); }
});
$('#request-form').addEventListener('submit', async event => {
  event.preventDefault(); showError('#request-error', '');
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  const activeStay = state.stays.find(s => s.status === 'ACTIVE'); if (activeStay) data.stayId = activeStay.id;
  try { await api('/requests', { method: 'POST', body: JSON.stringify(data) }); form.reset(); await refreshData(); toast('Заявка отправлена'); }
  catch (error) { showError('#request-error', error.message); }
});
$('#room-form').addEventListener('submit', async event => {
  event.preventDefault(); showError('#room-error', '');
  const form = event.currentTarget;
  const raw = Object.fromEntries(new FormData(form));
  const data = { ...raw, floor: Number(raw.floor), beds: Number(raw.beds) };
  try { await api('/rooms', { method: 'POST', body: JSON.stringify(data) }); form.reset(); await refreshData(); toast('Комната добавлена'); }
  catch (error) { showError('#room-error', error.message); }
});
$('#stay-form').addEventListener('submit', async event => {
  event.preventDefault(); showError('#stay-error', '');
  const form = event.currentTarget;
  const raw = Object.fromEntries(new FormData(form));
  const data = { ...raw, startsAt: new Date().toISOString() };
  try { await api('/stays', { method: 'POST', body: JSON.stringify(data) }); form.reset(); await refreshData(); toast('Заселение назначено'); }
  catch (error) { showError('#stay-error', error.message); }
});
$('#logout-button').addEventListener('click', () => { state.token = null; state.user = null; localStorage.removeItem('dormitoryToken'); showAuth(); });
$('#refresh-button').addEventListener('click', async () => { try { await refreshData(); toast('Данные обновлены'); } catch (error) { toast(error.message); } });
$('#reload-data').addEventListener('click', async () => { try { await refreshData(); toast('Комнаты обновлены'); } catch (error) { toast(error.message); } });
$('#room-search').addEventListener('input', renderRooms);
$('#room-filter').addEventListener('change', event => {
  state.roomAvailability = event.currentTarget.value;
  renderRooms();
});
$('#map-building').addEventListener('change', event => { state.mapBuilding = event.currentTarget.value; renderFloorMap(); });
$('#stay-filter').addEventListener('change', event => { state.stayFilter = event.currentTarget.value; renderStays(); });
$('#resident-search').addEventListener('input', renderResidents);
$('#new-request-jump').addEventListener('click', () => $('#requests').scrollIntoView({ behavior: 'smooth', block: 'start' }));
$('#checkin-jump').addEventListener('click', () => { const panel = $('#admin-panel'); panel.classList.remove('hidden'); $('#stay-details').open = true; panel.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
$('#today').textContent = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
$('#date-label').textContent = new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase();
if (state.token) enter(state.token).catch(() => showAuth()); else showAuth();
