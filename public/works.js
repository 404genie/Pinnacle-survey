// Renders posts from /api/posts into #posts and powers the lightbox.
(function () {
  const grid = document.getElementById('posts');
  if (!grid) return;
  const limit = grid.dataset.limit || 100;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  let posts = [];

  fetch('/api/posts?limit=' + limit)
    .then((r) => r.json())
    .then((data) => {
      posts = data;
      if (!posts.length) {
        grid.innerHTML = '<div class="empty">New project photos will appear here soon.</div>';
        return;
      }
      grid.innerHTML = posts.map((p, i) => `
        <button class="post" data-i="${i}">
          <div class="post-img">
            <img src="/uploads/${esc(p.images[0])}" alt="${esc(p.title)}" loading="lazy">
            ${p.images.length > 1 ? `<span class="post-count mono">+${p.images.length - 1}</span>` : ''}
          </div>
          <span class="mono">${fmt(p.createdAt)}</span>
          <h3>${esc(p.title)}</h3>
          ${p.caption ? `<p>${esc(p.caption)}</p>` : ''}
        </button>`).join('');
      grid.querySelectorAll('.post').forEach((el) => el.addEventListener('click', () => open(+el.dataset.i, 0)));
    })
    .catch(() => { grid.innerHTML = '<div class="empty">Could not load recent works.</div>'; });

  // lightbox
  const lb = document.createElement('div');
  lb.className = 'lightbox';
  lb.innerHTML = `
    <div class="lb-stage"><img alt=""></div>
    <div class="lb-info"><span class="mono"></span><h3></h3><p></p></div>
    <button class="lb-btn lb-close" aria-label="Close">×</button>
    <button class="lb-btn lb-prev" aria-label="Previous">‹</button>
    <button class="lb-btn lb-next" aria-label="Next">›</button>`;
  document.body.appendChild(lb);
  let cur = 0, img = 0;
  function render() {
    const p = posts[cur];
    lb.querySelector('img').src = '/uploads/' + p.images[img];
    lb.querySelector('.mono').textContent = fmt(p.createdAt) + (p.images.length > 1 ? `  ·  ${img + 1} / ${p.images.length}` : '');
    lb.querySelector('h3').textContent = p.title;
    lb.querySelector('p').textContent = p.caption || '';
    const multi = p.images.length > 1;
    lb.querySelector('.lb-prev').style.display = multi ? '' : 'none';
    lb.querySelector('.lb-next').style.display = multi ? '' : 'none';
  }
  function open(i, j) { cur = i; img = j; render(); lb.classList.add('open'); document.body.style.overflow = 'hidden'; }
  function close() { lb.classList.remove('open'); document.body.style.overflow = ''; }
  function step(d) { const n = posts[cur].images.length; img = (img + d + n) % n; render(); }
  lb.querySelector('.lb-close').onclick = close;
  lb.querySelector('.lb-prev').onclick = () => step(-1);
  lb.querySelector('.lb-next').onclick = () => step(1);
  lb.addEventListener('click', (e) => { if (e.target === lb || e.target.classList.contains('lb-stage')) close(); });
  document.addEventListener('keydown', (e) => {
    if (!lb.classList.contains('open')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });
})();

// mobile menu
document.querySelector('.menu-btn')?.addEventListener('click', () => document.querySelector('.nav ul').classList.toggle('open'));
