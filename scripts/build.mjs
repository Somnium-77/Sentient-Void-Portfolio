/**
 * Static site generator. No dependencies.
 *   node scripts/build.mjs
 *   SITE_URL=https://example.com node scripts/build.mjs   (adds canonical + og:image)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXPERIMENTS, PERSON, PROJECTS } from './projects.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE_URL = (process.env.SITE_URL ?? '').replace(/\/+$/, '');

/** @typedef {import('./projects.mjs').Project} Project */

/** @param {string} value */
const esc = (value) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** @type {Map<string, {w: number, h: number}>} */
const sizes = new Map();

/**
 * Reads width and height from a WebP header (VP8, VP8L, VP8X).
 * @param {string} name
 */
function size(name) {
  const known = sizes.get(name);
  if (known) return known;
  const b = readFileSync(join(ROOT, 'assets', 'img', `${name}.webp`));
  const chunk = b.toString('ascii', 12, 16);
  const result =
    chunk === 'VP8X'
      ? { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) }
      : chunk === 'VP8 '
        ? { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff }
        : { w: 1 + (b.readUInt32LE(21) & 0x3fff), h: 1 + ((b.readUInt32LE(21) >> 14) & 0x3fff) };
  sizes.set(name, result);
  return result;
}

/**
 * @param {string} base
 * @param {string} name
 * @param {string} alt
 * @param {{eager?: boolean, cls?: string, style?: string}} [opts]
 */
function img(base, name, alt, opts = {}) {
  const { w, h } = size(name);
  const cls = opts.cls ? ` class="${opts.cls}"` : '';
  const style = opts.style ? ` style="${opts.style}"` : '';
  const loading = opts.eager ? '' : ' loading="lazy"';
  return `<img${cls}${style} src="${base}assets/img/${esc(name)}.webp" width="${w}" height="${h}" alt="${esc(alt)}"${loading} decoding="async">`;
}

/** @param {string} id */
const byId = (id) => {
  const found = PROJECTS.find((p) => p.id === id);
  if (!found) throw new Error(`Unknown project: ${id}`);
  return found;
};

/** @param {Project} p */
const domain = (p) => new URL(p.url ?? '').hostname.replace(/^www\./, '');

const LOGO = `<svg class="logo" viewBox="17 9 30 46" aria-hidden="true" focusable="false"><path class="logo__a" d="M32 10A14 14 0 0 0 32 38Z"/><path class="logo__b" d="M32 26A14 14 0 0 1 32 54Z"/></svg>`;

/**
 * @param {string} base
 * @param {'home'|'about'|'work'|'experiment'} page
 */
function nav(base, page) {
  const work = page === 'home' ? '#work' : `${base}index.html#work`;
  const current = page === 'about' ? ' aria-current="page"' : '';
  const workCurrent = page === 'work' ? ' aria-current="true"' : '';
  const experiments = EXPERIMENTS.map(
    (e) => `<li><a href="${base}experiments/${esc(e.file)}.html"><strong>${esc(e.title)}</strong><span>${esc(e.line)}</span></a></li>`,
  ).join('');

  return `<a class="skip" href="#main">Skip to content</a>
<header class="nav" data-nav data-state="${page === 'home' || page === 'experiment' ? 'clear' : 'light'}">
  <a class="nav__brand" href="${base}index.html">${LOGO}<span>${esc(PERSON.name)}</span></a>
  <nav class="nav__links" aria-label="Main">
    <a href="${work}"${workCurrent}>Work</a>
    <a href="${base}about.html"${current}>About</a>
    <div class="nav__dd" data-dd>
      <button type="button" class="nav__dd-btn" aria-expanded="false" aria-controls="nav-experiments">Experiments</button>
      <ul class="nav__dd-menu" id="nav-experiments">${experiments}</ul>
    </div>
    <a href="#contact">Contact</a>
  </nav>
  <button type="button" class="nav__menu-btn" data-menu-open aria-haspopup="dialog">Menu</button>
</header>
<dialog class="menu" data-menu aria-label="Menu">
  <div class="menu__top">
    <a class="nav__brand" href="${base}index.html">${LOGO}<span>${esc(PERSON.name)}</span></a>
    <button type="button" class="menu__close" data-menu-close>Close</button>
  </div>
  <ul class="menu__main">
    <li><a href="${work}">Work</a></li>
    <li><a href="${base}about.html">About</a></li>
    <li><a href="#contact">Contact</a></li>
  </ul>
  <p class="menu__label">Experiments</p>
  <ul class="menu__sub">${EXPERIMENTS.map((e) => `<li><a href="${base}experiments/${esc(e.file)}.html">${esc(e.title)}</a></li>`).join('')}</ul>
</dialog>`;
}

/** @param {string} base */
function projectLinks(base) {
  return `<ul class="foot__list">${PROJECTS.map((p) => `<li><a href="${base}work/${esc(p.file)}.html">${esc(p.title)}</a></li>`).join('')}</ul>`;
}

/**
 * Contact block with the second iris, and the footer. Used on every page.
 * @param {string} base
 */
function contact(base) {
  return `<footer class="contact contact--iris" id="contact" data-ground="dark">
    <div class="contact__main">
    <div class="contact__iris" aria-hidden="true">
      <img class="iris-fallback" src="${base}assets/img/iris-fallback.svg" width="1000" height="1000" alt="" loading="lazy" decoding="async">
      <canvas data-iris="contact"></canvas>
    </div>
    <div class="wrap contact__body">
      <h2 class="display contact__h">Have something busy that needs focus?</h2>
      <p class="contact__mail">
        <a class="contact__email" href="mailto:${esc(PERSON.email)}" data-excite>${esc(PERSON.email).replace('@', '<wbr>@')}</a>
      </p>
      <div class="contact__actions">
        <button type="button" class="btn" data-copy="${esc(PERSON.email)}">Copy email</button>
        <a class="link" href="${esc(PERSON.linkedin)}" target="_blank" rel="noopener noreferrer">LinkedIn</a>
        <a class="link" href="${base}${esc(PERSON.cv)}" download>Download CV</a>
        <span class="contact__status" role="status" data-copy-status></span>
      </div>
      <p class="contact__open">I\u2019m open to new roles.</p>
    </div>
    </div>
    <div class="wrap foot">
      <nav aria-label="All projects">${projectLinks(base)}</nav>
      <div class="foot__row">
        <span>\u00a9 2026 ${esc(PERSON.name)}</span>
        <a href="#top">Back to top</a>
      </div>
    </div>
  </footer>`;
}

/**
 * @param {{base: string, path: string, title: string, description: string, image: string, body: string, bodyAttrs?: string, head?: string}} o
 */
function page({ base, path, title, description, image, body, bodyAttrs = '', head = '' }) {
  const absolute = SITE_URL
    ? `\n<link rel="canonical" href="${SITE_URL}/${path}">\n<meta property="og:url" content="${SITE_URL}/${path}">\n<meta property="og:image" content="${SITE_URL}/assets/img/${image}.webp">\n<meta name="twitter:card" content="summary_large_image">`
    : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">${absolute}
<link rel="icon" href="${base}assets/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${base}assets/css/chrome.css">
<link rel="stylesheet" href="${base}assets/css/site.css">
${head}<script defer src="${base}assets/js/site.js"></script>
</head>
<body id="top"${bodyAttrs}>
${body}
</body>
</html>
`;
}

/**
 * Preloads the font over http. From file:// a cross-origin preload is refused
 * with a console error, and without crossorigin it would download twice.
 * @param {string} base
 */
const PRELOAD = (base) =>
  `if(location.protocol!=='file:'){var l=document.createElement('link');l.rel='preload';l.as='font';l.type='font/woff2';l.crossOrigin='anonymous';l.href='${base}assets/fonts/MonaSans-var.woff2';document.head.appendChild(l)}`;

/**
 * Early flags so the first paint already has the right layout. If site.js has
 * not arrived after four seconds, both are removed again, so the page falls
 * back to its no-script navigation and nothing stays hidden.
 * @param {boolean} home
 * @param {string} base
 */
const boot = (home, base) =>
  `<script>(function(d){d.classList.add('js');${PRELOAD(base)}${
    home
      ? "if(matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 520px)').matches)d.classList.add('scrub');"
      : ''
  }setTimeout(function(){if(!d.classList.contains('ready'))d.classList.remove('js','scrub')},4000)})(document.documentElement)</script>\n`;

/* ---------------------------------------------------------------- home */

/** @param {string[]} frames @param {string} base */
const scrubAttr = (frames, base) =>
  frames.length ? ` data-scrub="${esc(JSON.stringify(frames.map((f) => `${base}assets/img/${f}.webp`)))}"` : '';

/**
 * A home card: image, title, one line, all one link.
 * @param {Project} p
 * @param {{cls: string, cover: string, alt: string, status?: boolean, shot?: string, eager?: boolean, inner?: string}} o
 */
function card(p, o) {
  const inner = o.inner ?? img('', o.cover, o.alt, { eager: o.eager });
  return `<a class="card ${o.cls}" href="work/${esc(p.file)}.html" data-card>
      <div class="shot ${o.shot ?? ''}" style="view-transition-name:p-${esc(p.id)}"${scrubAttr(p.scrub, '')}>${inner}</div>
      <div class="card__text">
        <h3 class="card__title dilate">${esc(p.title)}</h3>
        <p class="card__line">${esc(p.card)}</p>
        ${o.status === false ? '' : `<p class="card__status">${esc(p.status)}</p>`}
      </div>
    </a>`;
}

function hero() {
  const statement =
    'I take software that has grown busy and make it easy to use again, from the first idea to the shipped screen.';
  const words = statement
    .split(' ')
    .map((w) => `<span>${w}</span>`)
    .join(' ');
  return `<section class="hero" data-hero data-ground="dark" aria-label="Introduction">
    <div class="hero__stage">
      <div class="hero__view">
        <img class="iris-fallback" src="assets/img/iris-fallback.svg" width="1000" height="1000" alt="" loading="lazy" decoding="async">
        <canvas data-iris="hero" aria-hidden="true"></canvas>
        <div class="wrap hero__text">
          <h1 class="hero__name display"><span>Shivam</span> <span>Gairola</span></h1>
          <p class="hero__role">Product design lead in Delhi. I bring busy software into focus.</p>
        </div>
      </div>
      <p class="hero__statement display">${words}</p>
    </div>
  </section>`;
}

function agents() {
  const list = ['signals-agent', 'skills-agent', 'smart-agent'].map(byId);
  const items = list
    .map((p, i) => {
      const s = p.stage ?? { screen: p.lead[0], phone: '' };
      return `<li>
          <a class="agent${i === 0 ? ' is-active' : ''}" href="work/${esc(p.file)}.html" data-agent="${esc(p.id)}">
            <span class="agent__inline">
              ${img('', s.screen, `${p.title}, desktop screen`, { cls: 'agent__inline-screen' })}
              ${img('', s.phone, `${p.title}, phone screen`, { cls: 'agent__inline-phone' })}
            </span>
            <h4 class="agent__name dilate">${esc(p.title)}</h4>
            <span class="agent__line">${esc(p.card)}</span>
          </a>
        </li>`;
    })
    .join('\n');
  const panes = list
    .map((p, i) => {
      const s = p.stage ?? { screen: p.lead[0], phone: '' };
      return `<a class="pane${i === 0 ? ' is-active' : ''}" href="work/${esc(p.file)}.html" data-pane="${esc(p.id)}" tabindex="-1" aria-hidden="true">
          <span class="pane__screen" style="--vt:p-${esc(p.id)}">${img('', s.screen, '')}</span>
          <span class="pane__phone">${img('', s.phone, '')}</span>
        </a>`;
    })
    .join('\n');

  return `<div class="wrap agents">
      <div class="agents__head">
        <h3 class="display agents__h">Three agents that do the follow-up</h3>
        <p class="lede">Onboarding emails, sign-offs and SOP health checks, handled around The BPR so people only step in where it counts.</p>
      </div>
      <ul class="agents__list">
        ${items}
      </ul>
      <div class="agents__stage" data-stage>
        ${panes}
      </div>
    </div>`;
}

function home() {
  const bpr = byId('the-bpr');
  const siteA = byId('site-thebpr');
  const siteB = byId('site-optimumoutput');
  const nightcap = byId('nightcap');
  const sm = byId('sports-match');
  const recall = byId('recall');
  const forge = byId('forgekit');

  const fan = `<span class="fan">
        ${img('', 'sm-home', 'Sports Match home screen with popular sports', { cls: 'fan__l' })}
        ${img('', 'sm-splash', 'Sports Match splash screen', { cls: 'fan__m' })}
        ${img('', 'sm-places', 'Sports Match places and people screen', { cls: 'fan__r' })}
      </span>`;

  const experiments = EXPERIMENTS.map((e) => {
    const poster = `poster-${e.file}`;
    const media = existsSync(join(ROOT, 'assets', 'img', `${poster}.webp`))
      ? `<span class="exp__poster">${img('', poster, '')}</span>`
      : '';
    return `<li><a class="exp" href="experiments/${esc(e.file)}.html">
          ${media}
          <span class="exp__title display dilate">${esc(e.title)}</span>
          <span class="exp__line">${esc(e.line)}</span>
        </a></li>`;
  }).join('\n');

  const deeplinks = esc(JSON.stringify(Object.fromEntries(PROJECTS.map((p) => [p.id, p.file]))));

  const body = `${nav('', 'home')}
<main id="main">
  ${hero()}

  <div class="reveal">
  <span class="anchor anchor--work" id="work"></span>
  <span class="anchor anchor--work" id="company"></span>
  <section class="work" data-ground="light" aria-labelledby="work-h">
    <div class="work__cover" aria-hidden="true"></div>
    <div class="wrap work__head">
      <h2 class="display h-section" id="work-h">Work</h2>
      <p class="lede">I lead product design at Optimum Output, a B2B SaaS company. Most of what\u2019s here is The BPR, its visual SOP platform, and the agents around it.</p>
    </div>

    <div class="wrap">
      ${card(bpr, { cls: 'card--lead', cover: 'work-bpr-viewer', alt: 'The BPR step viewer showing a video step beside the step list', eager: true })}
    </div>

    ${agents()}

    <div class="wrap sites">
      ${card(siteA, { cls: 'card--site-a', cover: 'site-thebpr-7', alt: 'thebpr.com home page', shot: 'shot--site' })}
      ${card(siteB, { cls: 'card--site-b', cover: 'site-optimumoutput', alt: 'optimumoutput.com home page', shot: 'shot--site-b' })}
    </div>

    <div class="personal" id="personal">
      <div class="wrap personal__head">
        <h2 class="display h-section">Built because I wanted them</h2>
      </div>
      <div class="wrap mosaic">
        ${card(nightcap, { cls: 'card--nightcap', cover: 'nightcap-1', alt: 'Nightcap results with four film picks', shot: 'shot--nightcap' })}
        ${card(sm, { cls: 'card--sm', cover: 'sm-home', alt: '', shot: 'shot--fan', inner: fan })}
        ${card(recall, { cls: 'card--recall', cover: 'recall-home', alt: 'Recall screen for pasting a meeting transcript', shot: 'shot--recall' })}
        ${card(forge, { cls: 'card--forge', cover: 'forgekit-gif', alt: 'ForgeKit GIF creator', shot: 'shot--forge' })}
      </div>
    </div>

    <div class="wrap also" id="also">
      <span class="anchor" id="beyond"></span>
      <h3 class="display also__h">Also at Optimum Output</h3>
      <div class="also__cols">
        <div><h4>Decks</h4><p>Pitch decks, client presentations and webinar materials.</p></div>
        <div><h4>Video</h4><p>Product videos, made in After Effects and Premiere Pro.</p></div>
        <div><h4>Marketing</h4><p>Posts, ad creatives and HTML email templates.</p></div>
      </div>
    </div>
  </section>
  </div>

  <section class="about-teaser" id="about" data-ground="light" aria-labelledby="about-h">
    <div class="wrap about-teaser__grid">
      ${portrait('')}
      <div class="about-teaser__text">
        <h2 class="display h-section" id="about-h">Hello, I\u2019m Shivam</h2>
        <p>I\u2019ve been designing for over five years. At Optimum Output I look after The BPR, its agents, and the design system they share. In my own time I build tools I wish existed: a film picker, a meeting debrief, a creator toolkit, an app for finding someone to play badminton with.</p>
        <p class="about-teaser__links">
          <a class="link" href="about.html">More about me</a>
          <a class="link" href="${esc(PERSON.cv)}" download>Download CV</a>
        </p>
      </div>
    </div>
  </section>

  <section class="experiments" id="experiments" data-ground="dark" aria-labelledby="exp-h">
    <div class="wrap">
      <h2 class="display h-section" id="exp-h">Experiments</h2>
      <ul class="exp-list">
        ${experiments}
      </ul>
    </div>
  </section>
</main>
${contact('')}`;

  return page({
    base: '',
    path: '',
    title: `${PERSON.name}, product design lead`,
    description: 'Product design lead in Delhi. I bring busy software into focus.',
    image: 'work-bpr-viewer',
    body,
    bodyAttrs: ` class="home" data-deeplinks="${deeplinks}"`,
    head: boot(true, ''),
  });
}

/** @param {string} base */
function portrait(base, eager = false) {
  return `<button type="button" class="lens" data-lens aria-pressed="false" aria-label="Painted portrait of Shivam Gairola. Show the original photo">
        ${img(base, 'me-expressionist', 'Painted portrait of Shivam Gairola in a straw hat and glasses', { cls: 'lens__art', eager })}
        ${img(base, 'me', '', { cls: 'lens__photo' })}
      </button>`;
}

/* ---------------------------------------------------------------- project pages */

/**
 * @param {Shot} shot
 * @param {string} title
 * @param {string} cls
 * @param {{eager?: boolean, vt?: string}} [o]
 * @typedef {import('./projects.mjs').Shot} Shot
 */
function figure([file, caption], title, cls, o = {}) {
  const { w, h } = size(file);
  const trim = file.startsWith('site-thebpr-') && w === 1920 ? ' fig--trim' : '';
  const vt = o.vt ? ` style="view-transition-name:${esc(o.vt)}"` : '';
  return `<figure class="fig ${cls}${trim}" style="--r:${w}/${h}">
        <a class="fig__img" href="../assets/img/${esc(file)}.webp" data-zoom data-caption="${esc(caption)}"${vt}>${img('../', file, `${title}: ${caption}`, { eager: o.eager })}</a>
        <figcaption>${esc(caption)}</figcaption>
      </figure>`;
}

/**
 * Lays screens out as full, 7/5 and 5/7 rows. Tall screens sit together at natural ratio.
 * @param {Shot[]} screens
 * @param {string} title
 */
function gallery(screens, title) {
  const tall = screens.filter(([f]) => size(f).h > size(f).w * 1.2);
  const wide = screens.filter((s) => !tall.includes(s));
  const rows = [];
  const pattern = [['full'], ['seven', 'five'], ['five', 'seven'], ['full'], ['seven', 'five']];
  let i = 0;
  let step = 0;
  while (i < wide.length) {
    const slots = pattern[step % pattern.length];
    const take = wide.slice(i, i + slots.length);
    const classes = take.length === 1 ? ['full'] : slots;
    rows.push(`<div class="row">${take.map((s, k) => figure(s, title, `fig--${classes[k]}`)).join('')}</div>`);
    i += take.length;
    step += 1;
  }
  if (tall.length) {
    const row = `<div class="row row--tall">${tall.map((s) => figure(s, title, 'fig--tall')).join('')}</div>`;
    rows.splice(Math.min(1, rows.length), 0, row);
  }
  return rows.join('\n');
}

/** @param {Project} p */
function strip(p) {
  if (!p.phones?.length) return '';
  return `<section class="phones" aria-labelledby="phones-h">
      <div class="wrap phones__head">
        <h2 class="display h-sub" id="phones-h">On a phone</h2>
        <div class="phones__ctl">
          <button type="button" data-strip-prev aria-label="Previous phone screens">Previous</button>
          <button type="button" data-strip-next aria-label="Next phone screens">Next</button>
        </div>
      </div>
      <ul class="strip" data-strip tabindex="0" aria-label="${esc(p.title)} phone screens. Use arrow keys to scroll.">
        ${p.phones.map((s) => `<li>${figure(s, `${p.title} on a phone`, 'fig--phone')}</li>`).join('\n        ')}
      </ul>
    </section>`;
}

/** @param {Project} p @param {number} index */
function work(p, index) {
  const next = PROJECTS[(index + 1) % PROJECTS.length];
  const button = p.url
    ? `<p><a class="btn" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">Visit ${esc(domain(p))}</a></p>`
    : '';
  const pdr = p.pdr
    ? `<div class="wrap pdr">
      <div class="pdr__p"><h2>Problem</h2><p>${esc(p.pdr.problem)}</p></div>
      <div class="pdr__d"><h2>Decision</h2><p>${esc(p.pdr.decision)}</p></div>
      <div class="pdr__r"><h2>Result</h2><p>${esc(p.pdr.result)}</p></div>
    </div>`
    : '';

  const body = `${nav('../', 'work')}
<main id="main">
  <article data-ground="light">
    <header class="wrap ph">
      <h1 class="display ph__title" style="--len:${p.title.length}">${esc(p.title)}</h1>
      <p class="ph__tag">${esc(p.tagline)}</p>
      <div class="ph__meta">
        <dl>
          <div><dt>Role</dt><dd>${esc(p.role)}</dd></div>
          <div><dt>Scope</dt><dd>${esc(p.scope)}</dd></div>
          <div><dt>Status</dt><dd>${esc(p.status)}</dd></div>
        </dl>
        ${button}
      </div>
    </header>

    <div class="wrap lead">
      ${figure(p.lead, p.title, 'fig--lead', { eager: true, vt: `p-${p.id}` })}
    </div>

    <div class="wrap prose">
      <div class="prose__col">
        ${p.body.map((t) => `<p>${esc(t)}</p>`).join('\n        ')}
      </div>
    </div>

    ${pdr}

    <section class="wrap gallery" aria-label="Screens">
      ${gallery(p.screens, p.title)}
    </section>

    ${strip(p)}

    <nav class="wrap next" aria-label="More work">
      <a class="next__a" href="${esc(next.file)}.html">
        <span class="next__label">Next project</span>
        <span class="display next__title dilate" style="--len:${next.title.length}">${esc(next.title)}</span>
        <span class="shot next__shot" style="view-transition-name:p-${esc(next.id)}">${img('../', next.lead[0], '')}</span>
      </a>
      <a class="link next__all" href="../index.html#work">All work</a>
    </nav>
  </article>
</main>
${contact('../')}
<dialog class="lb" data-lightbox aria-label="Image viewer">
  <div class="lb__bar">
    <p class="lb__count" data-lb-count></p>
    <button type="button" data-lb-close>Close</button>
  </div>
  <figure class="lb__fig" data-lb-stage>
    <img data-lb-img alt="" width="1800" height="1012" src="../assets/img/${esc(p.lead[0])}.webp" loading="lazy" decoding="async">
    <figcaption data-lb-caption aria-live="polite"></figcaption>
  </figure>
  <div class="lb__nav">
    <button type="button" data-lb-prev>Previous</button>
    <button type="button" data-lb-next>Next</button>
  </div>
</dialog>`;

  return page({
    base: '../',
    path: `work/${p.file}.html`,
    title: `${p.title}, ${PERSON.name}`,
    description: p.tagline,
    image: p.lead[0],
    body,
    bodyAttrs: ' class="project"',
    head: boot(false, '../'),
  });
}

/* ---------------------------------------------------------------- about */

function about() {
  const steps = [
    ['Find the problem', 'SOP libraries go out of date quietly.'],
    ['Map the flow', 'Record a guide, edit it, then follow it step by step.'],
    ['Design the system', 'One design system across The BPR and its agents.'],
    ['Ship and refine', 'Handoff-ready components for developers.'],
  ];
  const experience = [
    ['Product Design Lead', 'Optimum Output', '2022 to now'],
    ['Visual Designer', 'Innovatvy', '2021'],
    ['Bachelor of Visual Design', '', '2016 to 2020'],
  ];

  const body = `${nav('', 'about')}
<main id="main" data-ground="light">
  <section class="wrap about-hero">
    <h1 class="display about-hero__h">I make complicated tools feel calm.</h1>
    <div class="about-hero__text">
      <p class="about-hero__first">I\u2019m a product design lead in Delhi. I turn complex, busy software into interfaces people find calm and easy to use, from the first idea to the shipped screen.</p>
      <p>At Optimum Output I design The BPR, a visual SOP platform, and the agents that work inside it: onboarding emails, sign-offs and SOP health checks.</p>
      <p>Outside work I build the tools I wish existed, from a film picker to a meeting debrief, a creator toolkit and an app for finding someone to play sport with.</p>
      <p>I\u2019ve been designing for over five years, and I\u2019m open to new roles.</p>
      <p class="about-teaser__links">
        <a class="btn" href="${esc(PERSON.cv)}" download>Download CV</a>
        <a class="link" href="index.html#work">See the work</a>
      </p>
    </div>
    ${portrait('', true)}
  </section>

  <section class="wrap split" aria-labelledby="how-h">
    <div class="split__head">
      <h2 class="display h-sub" id="how-h">How I work</h2>
      <p>Shown with The BPR.</p>
    </div>
    <ol class="steps">
      ${steps.map(([t, d]) => `<li><h3>${esc(t)}</h3><p>${esc(d)}</p></li>`).join('\n      ')}
    </ol>
  </section>

  <section class="wrap split" aria-labelledby="exp-h">
    <div class="split__head"><h2 class="display h-sub" id="exp-h">Experience</h2></div>
    <ul class="cvlist">
      ${experience.map(([r, c, y]) => `<li><h3>${esc(r)}</h3><p>${esc(c)}</p><p class="cvlist__when">${esc(y)}</p></li>`).join('\n      ')}
    </ul>
  </section>

  <section class="wrap split" aria-labelledby="tools-h">
    <div class="split__head"><h2 class="display h-sub" id="tools-h">Tools</h2></div>
    <dl class="tools">
      <div><dt>Design</dt><dd>Figma, Photoshop, After Effects, Premiere Pro</dd></div>
      <div><dt>Build</dt><dd>HTML, CSS, JavaScript, Webflow, AI-assisted prototyping and functional UI</dd></div>
    </dl>
  </section>

  <section class="wrap split" aria-labelledby="reach-h">
    <div class="split__head"><h2 class="display h-sub" id="reach-h">Reach me</h2></div>
    <dl class="tools">
      <div><dt>Email</dt><dd><a href="mailto:${esc(PERSON.email)}">${esc(PERSON.email)}</a></dd></div>
      <div><dt>Phone</dt><dd><a href="tel:${esc(PERSON.phone.replace(/\s/g, ''))}">${esc(PERSON.phone)}</a></dd></div>
      <div><dt>LinkedIn</dt><dd><a href="${esc(PERSON.linkedin)}" target="_blank" rel="noopener noreferrer">shivam-gairola-9159921aa</a></dd></div>
      <div><dt>Based in</dt><dd>${esc(PERSON.city)}</dd></div>
    </dl>
  </section>
</main>
${contact('')}`;

  return page({
    base: '',
    path: 'about.html',
    title: `About ${PERSON.name}`,
    description: 'I make complicated tools feel calm. Product design lead in Delhi.',
    image: 'me-expressionist',
    body,
    bodyAttrs: ' class="about"',
    head: boot(false, ''),
  });
}

/* ---------------------------------------------------------------- static assets */

/** A still iris drawn as fibres, used when WebGL2 or scripting is unavailable. */
function irisSvg() {
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const colours = ['#0E6A7E', '#6CC4D4', '#2A8C9E', '#14505C', '#A9D9E0'];
  const paths = [];
  for (let i = 0; i < 420; i += 1) {
    const a = (i / 420) * Math.PI * 2 + rnd() * 0.02;
    const r0 = 150 + rnd() * 50;
    const r1 = 300 + rnd() * 170;
    const bend = (rnd() - 0.5) * 0.14;
    const rm = (r0 + r1) / 2;
    const at = (r, ang) => `${(500 + Math.cos(ang) * r).toFixed(1)} ${(500 + Math.sin(ang) * r).toFixed(1)}`;
    paths.push(
      `<path d="M${at(r0, a)}Q${at(rm, a + bend)} ${at(r1, a + bend * 0.3)}" stroke="${colours[Math.floor(rnd() * colours.length)]}" stroke-width="${(0.8 + rnd() * 2.6).toFixed(1)}" opacity="${(0.25 + rnd() * 0.55).toFixed(2)}"/>`,
    );
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="1000" height="1000" fill="none" stroke-linecap="round">${paths.join('')}<circle cx="500" cy="500" r="158" fill="#0A0D0F"/><circle cx="500" cy="500" r="478" stroke="#14505C" stroke-width="3" opacity=".7"/></svg>\n`;
}

const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="9 9 46 46"><path fill="#58c3d8" d="M32 10A14 14 0 0 0 32 38Z"/><path fill="#f0a850" d="M32 26A14 14 0 0 1 32 54Z"/></svg>\n`;

/* ---------------------------------------------------------------- write */

mkdirSync(join(ROOT, 'work'), { recursive: true });
writeFileSync(join(ROOT, 'assets', 'img', 'iris-fallback.svg'), irisSvg());
writeFileSync(join(ROOT, 'assets', 'img', 'favicon.svg'), FAVICON);
writeFileSync(join(ROOT, 'index.html'), home());
writeFileSync(join(ROOT, 'about.html'), about());
PROJECTS.forEach((p, i) => writeFileSync(join(ROOT, 'work', `${p.file}.html`), work(p, i)));

// The experiments are hand-written; only the navigation between the markers is generated.
for (const e of EXPERIMENTS) {
  const file = join(ROOT, 'experiments', `${e.file}.html`);
  const chrome = nav('../', 'experiment')
    .replaceAll('href="#contact"', 'href="../index.html#contact"')
    .replace(`experiments/${e.file}.html"><strong>`, `experiments/${e.file}.html" aria-current="page"><strong>`);
  const html = readFileSync(file, 'utf8').replace(
    /<!-- chrome:start -->[\s\S]*?<!-- chrome:end -->/,
    () => `<!-- chrome:start -->\n${chrome}\n<!-- chrome:end -->`,
  );
  writeFileSync(file, html);
}

process.stdout.write(`Built index.html, about.html and ${PROJECTS.length} project pages.\n`);
