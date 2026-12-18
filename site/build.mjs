// From the wiki folder, run `bun site/build.mjs` with Bun 1.4 and Mermaid 13.
// MERMAID_ESM can point to an existing copy of dist/mermaid.esm.min.mjs.
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const { default: mermaid } = await import(process.env.MERMAID_ESM
  ? pathToFileURL(process.env.MERMAID_ESM).href : 'mermaid/dist/mermaid.esm.min.mjs');
const read = name => Bun.file(join(import.meta.dir, name)).text();
const escape = Bun.escapeHTML;
const chapters = new Map();
const targets = new Set();
let diagrams = 0;

// Keep the reading order and labels in the GitHub Wiki sidebar.
let navigation = '';
for (const line of (await read('../_Sidebar.md')).split(/\r?\n/)) {
  if (line.startsWith('### ')) navigation += `<h2>${escape(line.slice(4))}</h2>`;
  const link = line.match(/\[(.*?)\]\(([\w-]+)(?:#([\w-]+))?\)/);
  if (!link) continue;
  const [, label, slug, section] = link;
  const name = slug === 'Home' ? 'Overview' : label;
  if (!section) chapters.set(slug, name);
  navigation += `<a href="#${slug}${section ? '/' + section : ''}">${escape(name)}</a>`;
}
for (const file of new Bun.Glob('*.md').scanSync(join(import.meta.dir, '..'))) {
  if (!file.startsWith('_') && !chapters.has(file.slice(0, -3))) throw Error(`Missing from sidebar: ${file}`);
}

async function renderChapter(slug, markdown) {
  const figures = [];
  for (const [block, source] of markdown.matchAll(/^```mermaid\n([\s\S]*?)^```[ \t]*$/gm)) {
    // Let the reader's active theme style both inline and enlarged diagrams.
    const graph = source.replace(/^ *(?:%%\{init:|classDef |class |linkStyle ).*$/gm, '').trim();
    const { svg } = await mermaid.render(`figure-${++diagrams}`, graph);
    const label = graph.split('\n').slice(1).map(line => line.trim()).join('\n');
    figures.push(`<figure><button type="button" class="diagram" aria-label="Enlarge diagram">${svg}<span>Enlarge</span></button><details><summary>Diagram text</summary><pre>${escape(label)}</pre></details></figure>`);
    markdown = markdown.replace(block, `<!--figure-${figures.length}-->`);
  }
  const body = Bun.markdown.html(markdown)
    .replace(/<!--figure-(\d+)-->/g, (_, i) => figures[i - 1])
    .replace(/href="([\w-]+)(?:#([\w-]+))?"/g, (_, page, id) => `href="#${page}${id ? '/' + id : ''}"`)
    .replace(/<h([23])>(.*?)<\/h\1>/g, (_, level, heading) => {
      const id = heading.replace(/<[^>]+>|&\w+;/g, '').toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replaceAll(' ', '-');
      const target = `${slug}/${id}`;
      if (targets.has(target)) throw Error(`Duplicate heading: ${target}`);
      targets.add(target);
      return `<h${level} id="${target}" tabindex="-1">${heading}</h${level}>`;
    })
    .replaceAll('<table>', '<div class="table-wrap" tabindex="0"><table>').replaceAll('</table>', '</table></div>');
  targets.add(slug);
  if (slug !== 'Home') return body;
  const intro = body.match(/^(<h1>.*?<\/h1>\s*<p>.*?<\/p>)\s*<p><strong>[^<]*<a href="#First-Fit">(.*?)<\/a>.<\/strong> (.*?)<\/p>/s);
  if (!intro) throw Error('Expected the Home introduction and first exercise');
  const [block, lead, action, note] = intro;
  return body.replace(block, () => `<div class="intro"><div>${lead}<a class="start" href="#First-Fit">${action} <span aria-hidden="true">→</span></a></div>${jacket}</div><p class="exercise">${note}</p>`);
}

const jacket = await read('jacket.svg');
const order = [...chapters.keys()];
let articles = '';
for (const [i, slug] of order.entries()) {
  const body = await renderChapter(slug, (await read(`../${slug}.md`)).replaceAll('\r\n', '\n'));
  const turn = (page, direction) => page ? `<a href="#${page}"><small>${direction}</small>${escape(chapters.get(page))}</a>` : '';
  articles += `<article id="${slug}" data-title="${escape(chapters.get(slug))}"${i ? ' hidden' : ''}>${body}<footer>${turn(order[i - 1], 'Previous')}${turn(order[i + 1], 'Next')}</footer></article>`;
}
const parts = { navigation, articles, styles: await read('reader.css'), script: await read('reader.js') };
const site = (await read('template.html')).replace(/{{(\w+)}}/g, (_, key) => parts[key]);
for (const [, target] of site.matchAll(/<a href="#([^"]+)"/g)) {
  if (!targets.has(target)) throw Error(`Broken link: #${target}`);
}
if ((site.match(/<figure>/g) || []).length !== diagrams) throw Error('Missing diagram');
await Bun.write(join(import.meta.dir, '../index.html'), site);
console.log(`Built wiki/index.html: ${order.length} pages, ${targets.size - order.length} headings, ${diagrams} diagrams`);
