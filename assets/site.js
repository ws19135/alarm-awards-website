// 內容已經寫在網頁裡，這支程式只負責互動：小鬧、搜尋與篩選。
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const pressOne = (buttons, on) => buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === on)));

// 封面載入失敗時顯示提示
$$('.winner-cover img').forEach((img) => {
  const fail = () => { img.hidden = true; img.closest('.winner-cover').classList.remove('has-cover'); };
  img.addEventListener('error', fail);
  if (img.complete && !img.naturalWidth && img.loading !== 'lazy') fail();
});

// 小鬧
const ring = $('#ring');
if (ring) {
  const lines = ['叮！好聲音值得被聽見。', '今天，讓一段聲音陪你吧！', ring.dataset.nextLine, '小鬧推薦：去榮耀名人堂探索。'];
  let k = 0;
  ring.addEventListener('click', () => {
    const clock = $('#clock');
    clock.classList.remove('ring');
    void clock.getBoundingClientRect();
    clock.classList.add('ring');
    $('#speech').textContent = lines[k++ % lines.length];
  });
}

// 右下角導覽
const helper = $('#helper-panel');
const toggle = $('#helper-toggle');
const closeHelper = () => { helper.hidden = true; toggle.setAttribute('aria-expanded', 'false'); };
toggle.addEventListener('click', () => {
  helper.hidden = !helper.hidden;
  toggle.setAttribute('aria-expanded', String(!helper.hidden));
});
helper.querySelectorAll('a').forEach((a) => a.addEventListener('click', closeHelper));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !helper.hidden) { closeHelper(); toggle.focus(); }
});

// 得獎名單
const search = $('#search');
if (search) {
  const cards = $$('#winner-grid .winner');
  let filter = 'all';
  let highlight = null;
  const render = () => {
    const q = search.value.trim().toLocaleLowerCase();
    const year = $('#winner-year') ? $('#winner-year').value : 'all';
    const award = $('#winner-award') ? $('#winner-award').value : 'all';
    const topic = $('#winner-topic') ? $('#winner-topic').value : 'all';
    const onlyFav = $('#only-fav') && $('#only-fav').getAttribute('aria-pressed') === 'true';
    let favs = [];
    if (onlyFav) favs = $$('#winner-grid [data-fav][aria-pressed=true]').map((b) => b.dataset.fav);
    let shown = 0;
    for (const card of cards) {
      const hit = (filter === 'all' || card.dataset.category === filter)
        && (year === 'all' || card.dataset.year === year)
        && (award === 'all' || card.dataset.award === award)
        && (topic === 'all' || card.dataset.topics.split(' ').includes(topic))
        && (!onlyFav || favs.includes(card.dataset.show))
        && card.dataset.search.includes(q);
      card.hidden = !hit;
      card.style.display = hit ? '' : 'none';
      card.classList.toggle('featured', card === highlight);
      if (hit) shown++;
    }
    $('#count').textContent = `顯示 ${shown} / ${cards.length} 筆得獎紀錄`;
    $('#winner-empty').hidden = shown > 0;
  };
  const reset = () => { highlight = null; render(); };
  search.addEventListener('input', reset);
  ['#winner-year', '#winner-award', '#winner-topic'].forEach((id) => { if ($(id)) $(id).addEventListener('change', reset); });
  if ($('#only-fav')) $('#only-fav').addEventListener('click', (e) => {
    const b = e.currentTarget;
    b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
    reset();
  });
  $$('#winner-grid [data-fav]').forEach((b) => b.addEventListener('click', () => setTimeout(reset)));
  $$('[data-filter]').forEach((b) => b.addEventListener('click', () => {
    filter = b.dataset.filter;
    pressOne($$('[data-filter]'), b);
    reset();
  }));
  $('#random').addEventListener('click', () => {
    const visible = cards.filter((c) => !c.hidden);
    if (!visible.length) return;
    const others = visible.filter((c) => c !== highlight);
    const pool = others.length ? others : visible;
    highlight = pool[Math.floor(Math.random() * pool.length)];
    render();
    highlight.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    $('#count').textContent = `小鬧推薦：${highlight.dataset.name}`;
  });
}

// 新聞與文章列表
const listSearch = $('#list-search');
if (listSearch) {
  let type = 'all';
  const count = $('#list-count');
  const render = () => {
    const q = listSearch.value.trim().toLocaleLowerCase();
    const year = $('#list-year').value;
    const match = (el) => (type === 'all' || el.dataset.type === type)
      && (year === 'all' || el.dataset.year === year)
      && el.dataset.search.includes(q);
    const show = (el, on) => { el.style.display = on ? '' : 'none'; };
    let cards = 0;
    let links = 0;
    $$('#list > .news-card').forEach((el) => { const on = match(el); show(el, on); if (on) cards++; });
    $$('#list > .media-group').forEach((group) => {
      let inGroup = 0;
      group.querySelectorAll('a').forEach((a) => { const on = match(a); show(a, on); if (on) inGroup++; });
      show(group, inGroup > 0);
      group.open = inGroup > 0 && (type === '媒體報導' || !!q);
      links += inGroup;
    });
    count.textContent = count.dataset.kind === 'news'
      ? `顯示 ${cards} 則新聞整理、${links} 筆媒體連結`
      : `顯示 ${cards} 筆文章`;
    $('#list-empty').hidden = cards + links > 0;
  };
  listSearch.addEventListener('input', render);
  $('#list-year').addEventListener('change', render);
  $$('[data-type-filter]').forEach((b) => b.addEventListener('click', () => {
    type = b.dataset.typeFilter;
    pressOne($$('[data-type-filter]'), b);
    render();
  }));
}
