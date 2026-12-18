const one = (selector, parent = document) => parent.querySelector(selector);
const all = (selector, parent = document) => [...parent.querySelectorAll(selector)];
const chapters = one('#chapters nav');
const outline = one('#outline nav');
const drawer = one('#drawer');
const search = one('#search');
const zoom = one('#zoom');
const input = one('input', search);
const results = one('#results');
let current;
let headings = [];

const theme = one('#theme');
function syncThemeButton() {
  const dark = document.documentElement.dataset.theme === 'dark';
  theme.setAttribute('aria-pressed', String(dark));
  theme.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
}
syncThemeButton();
systemTheme.addEventListener('change', () => {
  if (!preference) {
    applyTheme();
    syncThemeButton();
  }
});
theme.onclick = () => {
  preference = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme();
  syncThemeButton();
  try {
    localStorage.setItem(themeKey, preference);
  } catch {
    // The switch still works for this visit.
  }
};

function link(target, title) {
  const a = document.createElement('a');
  a.href = '#' + target;
  a.textContent = title;
  return a;
}

function mark(nav, target, kind) {
  for (const a of all('a', nav)) {
    if (a.hash === '#' + target) a.setAttribute('aria-current', kind);
    else a.removeAttribute('aria-current');
  }
}

function trackSection() {
  const active = headings.findLast(h => h.getBoundingClientRect().top <= 112);
  if (outline.dataset.active !== active?.id) {
    outline.dataset.active = active?.id || '';
    mark(outline, active?.id, 'location');
  }
}

function navigate() {
  const id = location.hash.slice(1);
  const target = document.getElementById(id);
  const page = target?.closest('article') || one('#Home');
  if (page !== current) {
    // The static HTML shows Home until the first navigation, even on a deep link.
    (current ?? one('#Home')).hidden = true;
    current = page;
    page.hidden = false;
    document.title = page.dataset.title + ' · Elastic Clothing Fit';
    headings = all('h2', page).filter(h => !h.closest('details'));
    const title = document.createElement('h2');
    title.textContent = 'On this page';
    outline.replaceChildren(title, ...headings.map(h => link(h.id, h.textContent)));
    delete outline.dataset.active;
  }
  const section = target?.closest('article') && target !== page;
  const shortcut = all('a', chapters).some(a => a.hash === location.hash);
  mark(chapters, shortcut ? id : page.id, 'page');
  const selected = one('[aria-current]', chapters);
  if (selected) selected.scrollIntoView({ block: 'nearest' });
  const focus = section ? target : one('h1', page);
  const notes = focus.closest('details');
  if (notes) notes.open = true;
  focus.tabIndex = -1;
  focus.focus({ preventScroll: true });
  if (section) focus.scrollIntoView();
  else window.scrollTo(0, 0);
  trackSection();
}

window.addEventListener('hashchange', navigate);
window.addEventListener('scroll', trackSection, { passive: true });
document.addEventListener('click', event => {
  const anchor = event.target.closest('a[href^="#"]');
  if (!anchor || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  anchor.closest('dialog')?.close();
  if (anchor.hash === location.hash) {
    event.preventDefault();
    navigate();
  }
});

function browse(nav) {
  const slot = nav.parentNode;
  drawer.append(nav);
  drawer.onclose = () => slot.append(nav);
  drawer.showModal();
  one('[aria-current]', nav)?.scrollIntoView({ block: 'nearest' });
}
one('#menu').onclick = () => browse(chapters);
one('#contents').onclick = () => browse(outline);
for (const dialog of all('dialog')) {
  one('.close', dialog).onclick = () => dialog.close();
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
}
for (const diagram of all('.diagram')) {
  diagram.onclick = () => {
    const svg = one('svg', diagram);
    const slot = one('div', zoom);
    slot.append(svg);
    zoom.onclose = () => diagram.prepend(svg);
    zoom.showModal();
    slot.scrollTo(0, 0);
  };
}

// Index individual sections, not whole pages, so a result lands near the answer.
const sections = [];
for (const page of all('article')) {
  let section;
  for (const el of all('h1,h2,h3,p,tr,li', page)) {
    if (el.closest('details,figure,footer')) continue;
    if (el.matches('h1,h2,h3')) {
      section = { id: el.id || page.id, page: page.dataset.title, title: el.textContent, text: '' };
      sections.push(section);
    } else {
      section.text += ' ' + el.textContent.replace(/\s+/g, ' ').trim();
    }
  }
}
function showMatches() {
  const term = input.value.trim().toLowerCase();
  const hits = [];
  for (const section of sections) {
    const heading = section.title.toLowerCase();
    const top = !section.id.includes('/');
    const at = section.text.toLowerCase().indexOf(term);
    const score = heading === term ? 3 : heading.includes(term) || (top && section.page.toLowerCase().includes(term)) ? 2 : at >= 0 ? 1 : 0;
    if (term ? score : top) hits.push({ section, at, score });
  }
  hits.sort((a, b) => b.score - a.score);
  results.replaceChildren();
  if (!hits.length) results.textContent = 'No matches. Try a shorter phrase, such as “offset” or “blockers”.';
  for (const { section, at } of hits) {
    const a = link(section.id, section.title);
    const context = document.createElement('small');
    context.textContent = section.page;
    if (section.page !== section.title) a.prepend(context);
    if (term && at >= 0) {
      const snippet = document.createElement('span');
      const start = Math.max(0, at - 42);
      const end = at + term.length;
      const hit = document.createElement('mark');
      hit.textContent = section.text.slice(at, end);
      snippet.append((start ? '…' : '') + section.text.slice(start, at), hit, section.text.slice(end, end + 80) + (end + 80 < section.text.length ? '…' : ''));
      a.append(snippet);
    }
    results.append(a);
  }
  results.scrollTop = 0;
}
function find() {
  showMatches();
  search.showModal();
  input.focus();
  input.select();
}
one('#find').onclick = find;
input.oninput = showMatches;
document.addEventListener('keydown', event => {
  if (!one('dialog[open]') && ((event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey)) || event.key === '/')) {
    event.preventDefault();
    find();
  } else if (search.open) {
    const el = document.activeElement;
    if (event.key === 'Enter' && el === input) results.firstElementChild?.click();
    if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'ArrowDown') (el === input ? results.firstElementChild : el.nextElementSibling)?.focus();
    else (el.previousElementSibling || input).focus();
  }
});
navigate();
