const grid = document.getElementById('grid');
const genresEl = document.getElementById('genres');
const searchEl = document.getElementById('search');
const cartEl = document.getElementById('cart');
const authEl = document.getElementById('auth');
const cartItemsEl = document.getElementById('cart-items');
const q = new URLSearchParams({ search: searchEl.value, genre: activeGenre, sort: sortEl.value });

let cart = [];
try { cart = JSON.parse(localStorage.getItem('cart')) || []; } catch (e) { cart = []; }
let activeGenre = '';
let user = null;
let view = 'store';        // 'store' or 'library'
let ownedIds = new Set();

async function api(url, method = 'GET', body) {
  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try { data = await res.json(); } catch (e) {}
    return { ok: res.ok, data };
  } catch (e) {
    return { ok: false, data: { error: 'Network error, is the server running?' } };
  }
}

async function refreshUser() {
  user = (await api('/api/me')).data;
  document.getElementById('auth-btn').textContent = user ? `Logout (${user.email})` : 'Login';
  document.getElementById('library-btn').classList.toggle('hidden', !user);
  ownedIds = new Set();
  if (user) (await api('/api/library')).data.forEach((g) => ownedIds.add(g.id));
}

async function loadGenres() {
  const genres = (await api('/api/genres')).data;
  genresEl.innerHTML = '';
  [{ genre: '' }, ...genres].forEach(({ genre }) => {
    const b = document.createElement('button');
    b.textContent = genre || 'All';
    if (genre === activeGenre) b.classList.add('active');
    b.onclick = () => { activeGenre = genre; loadGenres(); loadGames(); };
    genresEl.appendChild(b);
  });
}

async function loadGames() {
  genresEl.classList.toggle('hidden', view === 'library');
  let games;
  if (view === 'library') {
    games = (await api('/api/library')).data;
    const q = searchEl.value.toLowerCase();
    games = games.filter((g) => g.title.toLowerCase().includes(q));
  } else {
    const q = new URLSearchParams({ search: searchEl.value, genre: activeGenre });
    games = (await api('/api/games?' + q)).data;
  }

  grid.innerHTML = '';
  if (games.length === 0) grid.textContent = view === 'library' ? 'No games yet. Buy one from the store!' : 'No games found.';
  games.forEach((g) => grid.appendChild(makeCard(g)));
}

function makeCard(g) {
  const card = document.createElement('div');
  card.className = 'card';

  const cover = document.createElement('div');
  cover.className = 'cover';
  cover.style.background = g.color;
  cover.textContent = g.title;
  const img = document.createElement('img');
  img.src = `/covers/${g.id}.jpg`;
  img.alt = g.title;
  img.onerror = () => img.remove();
  cover.appendChild(img);

  const info = document.createElement('div');
  info.className = 'info';
  info.innerHTML = `<strong></strong><small></small><p></p><div class="row"></div>`;
  info.querySelector('strong').textContent = g.title;
  info.querySelector('small').textContent = `${g.genre} • ${g.rating}/10`;
  info.querySelector('p').textContent = g.description;

  const row = info.querySelector('.row');
  if (ownedIds.has(g.id)) {
    row.innerHTML = '<span class="owned">In your library</span>';
  } else {
    const price = document.createElement('span');
    price.className = 'price';
    price.textContent = '$' + g.price.toFixed(2);
    const btn = document.createElement('button');
    btn.textContent = 'Add';
    btn.onclick = () => addToCart(g);
    row.append(price, btn);
  }

  card.append(cover, info);
  return card;
}

function addToCart(game) {
  if (cart.some((g) => g.id === game.id)) return;
  cart.push(game);
  renderCart();
}

function renderCart() {
  localStorage.setItem('cart', JSON.stringify(cart));
  document.getElementById('cart-count').textContent = cart.length;
  
  cartItemsEl.innerHTML = '';
  cart.forEach((g) => {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = `${g.title} - $${g.price.toFixed(2)}`;
    const btn = document.createElement('button');
    btn.textContent = 'x';
    btn.onclick = () => { cart = cart.filter((c) => c.id !== g.id); renderCart(); };
    li.append(name, btn);
    cartItemsEl.appendChild(li);
  });
  document.getElementById('cart-total').textContent = cart.reduce((s, g) => s + g.price, 0).toFixed(2);
}

async function submitAuth(path) {
  const msg = document.getElementById('auth-message');
  const { ok, data } = await api(path, 'POST', {
    email: document.getElementById('auth-email').value,
    password: document.getElementById('auth-password').value,
  });
  if (!ok) { msg.textContent = data.error; return; }
  msg.textContent = '';
  authEl.classList.add('hidden');
  await refreshUser();
  loadGames();
}

document.getElementById('login-btn').onclick = () => submitAuth('/api/login');
document.getElementById('signup-btn').onclick = () => submitAuth('/api/signup');

document.getElementById('auth-btn').onclick = async () => {
  if (user) {
    await api('/api/logout', 'POST');
    cart = [];
    renderCart();
    view = 'store';
    await refreshUser();
    loadGames();
  } else {
    authEl.classList.toggle('hidden');
  }
};

document.getElementById('store-btn').onclick = () => { view = 'store'; loadGames(); };
document.getElementById('library-btn').onclick = () => { view = 'library'; loadGames(); };
document.getElementById('cart-btn').onclick = () => cartEl.classList.toggle('hidden');
let searchTimer;
searchEl.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadGames, 300);
});

document.getElementById('checkout').onclick = async () => {
  const msg = document.getElementById('message');
  const { ok, data } = await api('/api/orders', 'POST', { gameIds: cart.map((g) => g.id) });
  if (!ok) { msg.textContent = data.error; return; }
  msg.textContent = `Order #${data.orderId} placed! Total: $${data.total.toFixed(2)}`;
  cart = [];
  renderCart();
  await refreshUser();
  loadGames();
};

(async () => {
  renderCart();
  await refreshUser();
  loadGenres();
  loadGames();
})();


sortEl.onchange = loadGames;