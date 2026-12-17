const $ = (s) => document.querySelector(s);
const page = document.body.dataset.page;
let cart = [];
try { cart = JSON.parse(localStorage.getItem('cart')) || []; } catch (e) {}
let user = null;
let owned = [];

async function api(url, body) {
  try {
    const res = await fetch(url, body && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { ok: res.ok, data: await res.json() };
  } catch (e) {
    return { ok: false, data: { error: 'Cannot reach the server. Is it running?' } };
  }
}

// Create an element with a class and text
function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function saveCart() {
  localStorage.setItem('cart', JSON.stringify(cart));
  const count = $('#count');
  if (count) count.textContent = cart.length;
}

function header() {
  const link = (name, href, text) => `<a href="${href}" class="${page === name ? 'active' : ''}">${text}</a>`;
  $('header').innerHTML = '<a class="logo" href="index.html">Game Store</a>' +
    link('index', 'index.html', 'Store') +
    (user ? link('library', 'library.html', 'My library') : '') +
    link('cart', 'cart.html', 'Cart (<span id="count"></span>)') +
    (user ? '<a href="#" id="logout">Log out</a>' : link('login', 'login.html', 'Log in'));
  if (user) $('#logout').onclick = async (e) => {
    e.preventDefault();
    await api('/api/logout', {});
    cart = [];
    saveCart();
    location.href = 'index.html';
  };
  saveCart();
}

function card(game) {
  const item = el('article', 'card');
  const cover = el('div', 'cover', game.title);
  cover.style.background = game.color;
  const img = el('img');
  img.src = `covers/${game.id}.png`;
  img.alt = game.title;
  img.onerror = () => img.remove();
  cover.append(img);

  const row = el('div', 'row');
  if (owned.some((g) => g.id === game.id)) {
    row.append(el('span', '', 'In your library'));
  } else {
    const inCart = cart.some((g) => g.id === game.id);
    const button = el('button', '', inCart ? 'In cart' : 'Add to cart');
    button.onclick = () => {
      if (cart.some((g) => g.id === game.id)) return;
      cart.push(game);
      saveCart();
      button.textContent = 'In cart';
    };
    row.append(el('strong', '', '$' + game.price.toFixed(2)), button);
  }
  item.append(cover, el('strong', '', game.title), el('small', '', `${game.genre}, rated ${game.rating}/10`), row);
  item.title = game.description;
  return item;
}

function show(games, emptyText) {
  $('#grid').replaceChildren(...games.map(card));
  if (!games.length) $('#grid').textContent = emptyText;
}

async function storePage() {
  const genres = (await api('/api/genres')).data;
  if (Array.isArray(genres)) genres.forEach(({ genre }) => $('#genre').add(new Option(genre, genre)));
  const load = async () => {
    const query = new URLSearchParams({ search: $('#search').value, genre: $('#genre').value, sort: $('#sort').value });
    const { ok, data } = await api('/api/games?' + query);
    show(ok ? data : [], ok ? 'No games match your search.' : data.error);
  };
  let timer;
  $('#search').oninput = () => { clearTimeout(timer); timer = setTimeout(load, 300); };
  $('#genre').onchange = $('#sort').onchange = load;
  load();
}

function cartPage() {
  const render = () => {
    $('#items').replaceChildren(...cart.map((game) => {
      const line = el('li');
      const remove = el('button', 'plain', 'Remove');
      remove.onclick = () => { cart = cart.filter((g) => g.id !== game.id); saveCart(); render(); };
      line.append(el('span', '', `${game.title}, $${game.price.toFixed(2)}`), remove);
      return line;
    }));
    if (!cart.length) $('#items').textContent = 'Your cart is empty. Add a game from the store.';
    $('#total').textContent = cart.reduce((sum, g) => sum + g.price, 0).toFixed(2);
  };
  $('#checkout').onclick = async () => {
    if (!user) { location.href = 'login.html'; return; }
    const { ok, data } = await api('/api/orders', { gameIds: cart.map((g) => g.id) });
    $('#message').textContent = ok ? `Order #${data.orderId} placed. The games are in your library.` : data.error;
    if (ok) { cart = []; saveCart(); render(); }
  };
  render();
}

function loginPage() {
  $('#auth').onsubmit = async (e) => {
    e.preventDefault();
    const { email, password } = e.target.elements;
    const action = e.submitter?.value || 'login';
    const { ok, data } = await api('/api/' + action, { email: email.value, password: password.value });
    if (ok) location.href = 'index.html';
    else $('#message').textContent = data.error;
  };
}

(async () => {
  user = (await api('/api/me')).data;
  if (user?.error) user = null;
  if (user) {
    const library = await api('/api/library');
    if (library.ok) owned = library.data;
    cart = cart.filter((g) => !owned.some((o) => o.id === g.id));
  }
  if (page === 'library' && !user) { location.href = 'login.html'; return; }
  header();
  if (page === 'index') storePage();
  if (page === 'library') show(owned, 'No games yet. Buy one from the store.');
  if (page === 'cart') cartPage();
  if (page === 'login') loginPage();
})();