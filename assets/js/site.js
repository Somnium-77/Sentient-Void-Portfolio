/**
 * Behaviour for every page. Each feature looks for its own markup and returns
 * early when it is absent, so the same file serves home, project, about and
 * experiment pages. Nothing here is needed to read the content.
 */

/* A classic deferred script, not a module, so that it also runs from file://. */
(function () {
'use strict';


/**
 * @typedef {Object} Iris
 * @property {(p: number) => void} setProgress
 * @property {(amount: number) => void} setExcite
 * @property {() => void} pulse
 * @property {() => void} destroy
 */

/**
 * @typedef {Object} IrisModule
 * @property {(canvas: HTMLCanvasElement, options: {mode: 'hero' | 'contact', reducedMotion: boolean, onLost: () => void}) => Iris | null} createIris
 */

const root = document.documentElement;
// Only readable while this script is first running: iris.js sits beside it.
const IRIS_URL = new URL('iris.js', /** @type {HTMLScriptElement} */ (document.currentScript).src).href;
// The boot script drops `js` if this file is slow; remember that it did.
const late = !root.classList.contains('js');
root.classList.add('js', 'ready');

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
/** Short windows get the still hero: the stages do not fit. */
const tallEnough = window.matchMedia('(min-height: 520px)');

/**
 * Runs on the next frame, or shortly after if none arrives: a visible page can
 * still be given no frames, and its state must not be left behind.
 * @param {() => void} run
 */
const nextFrame = (run) => {
  let done = false;
  let timer = 0;
  const once = () => {
    if (done) return;
    done = true;
    window.clearTimeout(timer);
    run();
  };
  timer = window.setTimeout(once, 250);
  requestAnimationFrame(once);
};
// Arriving late on a page already scrolled must not move it under the reader.
const scrubLocked = late && window.scrollY > 0;
const scrubWanted = () => !scrubLocked && !reducedMotion.matches && tallEnough.matches;

/** @param {number} v @param {number} min @param {number} max */
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

/** Smoothstep of x between a and b. @param {number} a @param {number} b @param {number} x */
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * @param {ParentNode} scope
 * @param {string} selector
 * @returns {HTMLElement[]}
 */
const all = (scope, selector) => /** @type {HTMLElement[]} */ ([...scope.querySelectorAll(selector)]);

/**
 * @param {string} selector
 * @returns {HTMLElement | null}
 */
const one = (selector) => document.querySelector(selector);

/* ---------------------------------------------------------------- old deep links */

function redirectDeepLinks() {
  const raw = document.body.dataset.deeplinks;
  if (!raw || !location.hash.startsWith('#p-')) return false;
  /** @type {Record<string, string>} */
  const files = JSON.parse(raw);
  const id = location.hash.slice(3);
  if (!Object.hasOwn(files, id)) return false;
  const file = files[id];
  location.replace(`work/${file}.html`);
  return true;
}

/* ---------------------------------------------------------------- navigation */

function initNav() {
  const nav = one('[data-nav]');
  if (!nav) return;
  const grounds = all(document, '[data-ground]');
  // Experiment pages have no grounds: the bar stays transparent over the canvas.
  if (!grounds.length) return;
  const hero = one('[data-hero]');
  let lastY = window.scrollY;
  let queued = false;

  const groundState = () => {
    const probe = nav.offsetHeight / 2;
    if (hero) {
      const rect = hero.getBoundingClientRect();
      if (rect.bottom > probe) {
        if (!root.classList.contains('scrub')) return rect.bottom - probe > hero.offsetHeight * 0.3 ? 'clear' : 'dark';
        return hero.dataset.lit === 'true' ? 'light' : 'clear';
      }
    }
    // Later elements win, so a section laid over another is the one reported.
    let state = 'light';
    for (const el of grounds) {
      if (el === hero) continue;
      const r = el.getBoundingClientRect();
      if (r.top <= probe && r.bottom > probe) state = el.dataset.ground ?? state;
    }
    return state;
  };

  const update = () => {
    queued = false;
    const y = window.scrollY;
    const delta = y - lastY;
    if (Math.abs(delta) > 6) {
      const hide = delta > 0 && y > 120;
      nav.classList.toggle('is-hidden', hide);
      if (hide) releaseDropdown(nav);
      lastY = y;
    }
    nav.dataset.state = groundState();
  };

  const schedule = () => {
    if (queued) return;
    queued = true;
    nextFrame(update);
  };
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  update();
}

/**
 * Focus left behind by a click would hold the bar (and its open menu) on screen,
 * so it is dropped; keyboard focus keeps both, as the bar then stays visible.
 * @param {HTMLElement} nav
 */
function releaseDropdown(nav) {
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && nav.contains(focused) && !focused.matches(':focus-visible')) focused.blur();
  if (nav.matches(':focus-within')) return;
  const dd = nav.querySelector('[data-dd]');
  dd?.classList.remove('is-open');
  dd?.querySelector('button')?.setAttribute('aria-expanded', 'false');
}

function initDropdown() {
  const dd = one('[data-dd]');
  const button = dd?.querySelector('button');
  if (!dd || !button) return;
  /** @param {boolean} open */
  const setOpen = (open) => {
    dd.classList.toggle('is-open', open);
    button.setAttribute('aria-expanded', String(open));
  };
  button.addEventListener('click', () => setOpen(!dd.classList.contains('is-open')));
  document.addEventListener('click', (e) => {
    if (e.target instanceof Node && !dd.contains(e.target)) setOpen(false);
  });
  dd.addEventListener('focusout', (e) => {
    if (e.relatedTarget instanceof Node && !dd.contains(e.relatedTarget)) setOpen(false);
  });
  dd.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !dd.classList.contains('is-open')) return;
    setOpen(false);
    button.focus();
  });
}

function initMenu() {
  const menu = /** @type {HTMLDialogElement | null} */ (document.querySelector('[data-menu]'));
  const opener = one('[data-menu-open]');
  if (!menu || !opener) return;
  opener.addEventListener('click', () => menu.showModal());
  menu.querySelector('[data-menu-close]')?.addEventListener('click', () => menu.close());
  all(menu, 'a').forEach((a) => a.addEventListener('click', () => menu.close()));
  window.matchMedia('(min-width: 760px)').addEventListener('change', (e) => {
    if (e.matches && menu.open) menu.close();
  });
}

/* ---------------------------------------------------------------- iris */

/** @type {Promise<IrisModule> | null} */
let irisScript = null;

/** @returns {Promise<IrisModule>} */
function loadIrisScript() {
  irisScript ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = IRIS_URL;
    script.onload = () => {
      const module = /** @type {Window & {ShivamIris?: IrisModule}} */ (window).ShivamIris;
      if (module) resolve(module);
      else reject(new Error('iris.js did not register'));
    };
    script.onerror = () => reject(new Error('iris.js did not load'));
    document.head.append(script);
  });
  return irisScript;
}

/**
 * The iris is loaded on demand. If its script is missing, throws, or WebGL2 is
 * unavailable, the static drawing takes its place.
 * @param {'hero' | 'contact'} mode
 * @param {HTMLCanvasElement} canvas
 * @param {() => void} onLost
 * @returns {Promise<Iris | null>}
 */
async function loadIris(mode, canvas, onLost) {
  try {
    const module = await loadIrisScript();
    const iris = module.createIris(canvas, { mode, reducedMotion: reducedMotion.matches, onLost });
    if (iris) return iris;
  } catch {
    // Falls through to the static iris.
  }
  return null;
}

/**
 * One iris and the canvas it draws on. It can be rebuilt on a fresh canvas when
 * the motion preference changes, and gives way to the still drawing on failure.
 * @param {'hero' | 'contact'} mode
 * @param {(iris: Iris) => void} onReady
 */
function irisSlot(mode, onReady) {
  /** @type {Iris | null} */
  let iris = null;
  let started = false;
  let build = 0;

  const canvas = () => /** @type {HTMLCanvasElement | null} */ (document.querySelector(`canvas[data-iris="${mode}"]`));

  const fail = () => {
    iris?.destroy();
    iris = null;
    root.classList.add('no-webgl');
    const element = canvas();
    if (element) element.hidden = true;
  };

  const start = () => {
    const element = canvas();
    if (!element) return;
    started = true;
    build += 1;
    const current = build;
    loadIris(mode, element, () => {
      if (current === build) fail();
    }).then((created) => {
      // A newer build has replaced this one.
      if (current !== build) return created?.destroy();
      if (!created) return fail();
      iris = created;
      onReady(created);
    });
  };

  const rebuild = () => {
    const element = canvas();
    if (!started || !element) return;
    iris?.destroy();
    iris = null;
    const fresh = /** @type {HTMLCanvasElement} */ (element.cloneNode(false));
    fresh.hidden = false;
    element.replaceWith(fresh);
    start();
  };

  return { start, rebuild, get: () => iris };
}

/* ---------------------------------------------------------------- hero */

/** Soft edge of the light opening, as a fraction of its radius. */
const FEATHER = 0.08;

/**
 * A clip path covering a w by h box except for a circle of radius r at (w/2, y).
 * @param {number} w
 * @param {number} h
 * @param {number} y
 * @param {number} r
 */
const hole = (w, h, y, r) => {
  const R = r.toFixed(1);
  const arc = `a ${R} ${R} 0 1 0`;
  return `path(evenodd, "M0 0H${w}V${h}H0Z M${(w / 2 - r).toFixed(1)} ${y}${arc} ${(2 * r).toFixed(1)} 0${arc} ${(-2 * r).toFixed(1)} 0Z")`;
};

function initHero() {
  const hero = one('[data-hero]');
  if (!hero) return;

  const stage = /** @type {HTMLElement} */ (hero.querySelector('.hero__stage'));
  const text = /** @type {HTMLElement} */ (hero.querySelector('.hero__text'));
  const statement = /** @type {HTMLElement} */ (hero.querySelector('.hero__statement'));
  const words = all(statement, 'span');
  const reveal = /** @type {HTMLElement} */ (one('.reveal'));
  const work = /** @type {HTMLElement} */ (one('.work'));
  const cover = /** @type {HTMLElement} */ (one('.work__cover'));
  let queued = false;
  let last = -1;
  const slot = irisSlot('hero', (iris) => iris.setProgress(irisProgress()));
  // The eye is held black from .75; the light opening is made in the page so it
  // also works without WebGL and stays in step with the text and the nav.
  const irisProgress = () => (root.classList.contains('scrub') ? clamp(last, 0, 0.75) : 0);

  const clear = () => {
    const fallback = /** @type {HTMLElement | null} */ (hero.querySelector('.iris-fallback'));
    [text, statement, work, cover, fallback].forEach((el) => el?.removeAttribute('style'));
    words.forEach((w) => w.removeAttribute('style'));
    hero.style.removeProperty('--p');
    hero.dataset.lit = 'false';
  };

  const render = () => {
    queued = false;
    if (!root.classList.contains('scrub')) return;
    const rect = hero.getBoundingClientRect();
    const span = rect.height - stage.offsetHeight;
    const p = clamp(-rect.top / Math.max(1, span), 0, 1);
    if (p === last) return;
    last = p;
    slot.get()?.setProgress(Math.min(p, 0.75));
    hero.style.setProperty('--p', smooth(0, 0.5, p).toFixed(3));

    // The words are gone before the growing iris can get behind them.
    const leave = smooth(0, 0.11, p);
    text.style.transform = `translate3d(0, ${(-smooth(0, 0.12, p) * stage.offsetHeight * 0.2).toFixed(1)}px, 0)`;
    text.style.opacity = (1 - leave).toFixed(3);
    text.style.visibility = leave === 1 ? 'hidden' : '';
    const fallback = /** @type {HTMLElement | null} */ (hero.querySelector('.iris-fallback'));
    if (fallback) fallback.style.opacity = (1 - smooth(0.3, 0.46, p)).toFixed(3);

    statement.style.opacity = (smooth(0.4, 0.45, p) * (1 - smooth(0.725, 0.768, p))).toFixed(3);
    words.forEach((word, i) => {
      const from = 0.43 + (i / words.length) * 0.2;
      const k = smooth(from, from + 0.07, p);
      word.style.opacity = (0.14 + k * 0.86).toFixed(3);
      word.style.filter = k >= 1 ? '' : `blur(${((1 - k) * 9).toFixed(2)}px)`;
    });

    // Work is pinned under the stage for the last stretch of the track.
    const start = 1 - (reveal.offsetHeight - work.offsetHeight) / Math.max(1, span);
    const pinned = p >= start - 0.001;
    const open = clamp((p - start) / (0.99 - start), 0, 1);
    const w = stage.offsetWidth;
    const h = stage.offsetHeight;
    const reach = Math.hypot(w, h) / 2 / (1 - FEATHER) + 4;
    const radius = (1 - (1 - open) ** 1.8) * reach;
    const clear = radius * (1 - FEATHER);
    // Clipped rather than hidden until then, so its links stay focusable.
    work.style.clipPath = pinned ? '' : 'inset(50%)';
    cover.style.display = pinned && open < 1 ? 'block' : 'none';
    cover.style.background = `radial-gradient(circle at 50% ${h / 2}px, transparent ${clear.toFixed(1)}px, var(--pupil) ${radius.toFixed(1)}px)`;
    // The dark part takes clicks. Once mostly open, the hole is cut out of the
    // cover so what shows through it can be used.
    cover.style.clipPath = open < 0.35 ? '' : hole(w, Math.max(h, cover.offsetHeight), h / 2, clear);
    // The bar turns light once the opening has passed under its two ends.
    hero.dataset.lit = String(clear > Math.hypot(w / 2 - 48, h / 2 - 34));
  };

  /** Where the pin releases and Work is fully open. */
  const revealEnd = () => window.scrollY + hero.getBoundingClientRect().bottom - stage.offsetHeight;

  /**
   * A pinned section reports shifted positions, so anything inside it is
   * scrolled to a second time, once the first jump has settled the pin.
   * @param {Element} target
   * @param {ScrollLogicalPosition} block
   */
  const bring = (target, block) => {
    nextFrame(() => {
      if (window.scrollY < revealEnd()) window.scrollTo({ top: revealEnd(), behavior: 'instant' });
      target.scrollIntoView({ block, behavior: 'instant' });
    });
  };
  const settleHash = () => {
    const target = location.hash.length > 1 ? document.getElementById(location.hash.slice(1)) : null;
    if (!target || !work.contains(target) || !root.classList.contains('scrub')) return;
    bring(target, 'start');
  };
  window.addEventListener('hashchange', settleHash);
  work.addEventListener('focusin', (e) => {
    const target = e.target;
    if (!(target instanceof Element) || !target.matches(':focus-visible')) return;
    if (!root.classList.contains('scrub') || window.scrollY >= revealEnd()) return;
    bring(target, 'nearest');
  });

  const schedule = () => {
    if (queued) return;
    queued = true;
    nextFrame(render);
  };

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', () => {
    last = -1;
    schedule();
  });
  // Where Work sat at the last scroll. A resize moves the page before the media
  // query below reports it, so the place cannot be measured at that point.
  let place = work.getBoundingClientRect().top;
  window.addEventListener('scroll', () => nextFrame(() => {
    place = work.getBoundingClientRect().top;
  }), { passive: true });

  const applyMode = () => {
    const wanted = scrubWanted();
    if (wanted === root.classList.contains('scrub')) return;
    // The track changes height, so hold on to the reader's place in Work or below.
    const before = place;
    root.classList.toggle('scrub', wanted);
    last = -1;
    if (!wanted) {
      clear();
      slot.get()?.setProgress(0);
    }
    if (before < 0) window.scrollBy({ top: work.getBoundingClientRect().top - before, behavior: 'instant' });
    schedule();
  };
  // Also undoes or applies the choreography when a window or phone changes shape.
  tallEnough.addEventListener('change', applyMode);
  reducedMotion.addEventListener('change', () => {
    applyMode();
    // The iris reads the preference when it is made, so make a new one.
    slot.rebuild();
  });
  applyMode();
  render();
  // A reload or Back restores the reader's own position; leave it alone.
  const [entry] = /** @type {PerformanceNavigationTiming[]} */ (performance.getEntriesByType('navigation'));
  if (entry?.type !== 'reload' && entry?.type !== 'back_forward') settleHash();

  slot.start();
}

/* ---------------------------------------------------------------- agents stage */

function initStage() {
  const stage = one('[data-stage]');
  if (!stage) return;
  const agents = all(document, '[data-agent]');
  const panes = all(stage, '[data-pane]');

  /** @param {string | undefined} id */
  const show = (id) => {
    agents.forEach((a) => a.classList.toggle('is-active', a.dataset.agent === id));
    panes.forEach((p) => p.classList.toggle('is-active', p.dataset.pane === id));
  };

  agents.forEach((agent) => {
    agent.addEventListener('pointerenter', () => show(agent.dataset.agent));
    agent.addEventListener('focus', () => show(agent.dataset.agent));
  });
}

/* ---------------------------------------------------------------- scrub */

function initScrub() {
  all(document, '[data-card]').forEach((card) => {
    const shot = /** @type {HTMLElement | null} */ (card.querySelector('[data-scrub]'));
    if (!shot) return;
    /** @type {string[]} */
    const sources = JSON.parse(shot.dataset.scrub ?? '[]');
    /** @type {HTMLImageElement[]} */
    let frames = [];
    /** @type {HTMLElement[]} */
    let ticks = [];
    let index = 0;

    // Index 0 is the cover already in the page; extra frames load on first use.
    const prepare = () => {
      if (frames.length) return;
      frames = sources.map((src) => {
        const image = new Image();
        image.src = src;
        image.alt = '';
        image.decoding = 'async';
        image.className = 'scrub__frame';
        // Show a late frame only if the pointer or keys are still asking for it.
        image.addEventListener('load', () => {
          const wanted = frames[index - 1] === image && shot.classList.contains('is-scrubbing');
          if (wanted) set(index);
        });
        shot.append(image);
        return image;
      });
      const bar = document.createElement('span');
      bar.className = 'scrub__bar';
      bar.setAttribute('aria-hidden', 'true');
      ticks = [null, ...sources].map(() => bar.appendChild(document.createElement('i')));
      shot.append(bar);
    };

    /** @param {number} next */
    const set = (next) => {
      index = next;
      // Keep the previous picture until the requested frame has decoded.
      const ready = next === 0 || frames[next - 1]?.complete;
      if (ready) frames.forEach((f, i) => f.classList.toggle('is-on', i === next - 1));
      ticks.forEach((t, i) => t.classList.toggle('is-on', i === next));
    };

    shot.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || !finePointer.matches) return;
      prepare();
      shot.classList.add('is-scrubbing');
      set(0);
    });
    shot.addEventListener('pointermove', (e) => {
      if (!shot.classList.contains('is-scrubbing')) return;
      const r = shot.getBoundingClientRect();
      set(clamp(Math.floor(((e.clientX - r.left) / r.width) * (sources.length + 1)), 0, sources.length));
    });
    const leave = () => {
      shot.classList.remove('is-scrubbing');
      if (frames.length) set(0);
    };
    shot.addEventListener('pointerleave', leave);
    card.addEventListener('blur', leave);
    card.addEventListener('keydown', (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      prepare();
      shot.classList.add('is-scrubbing');
      const step = e.key === 'ArrowRight' ? 1 : -1;
      const next = (index + step + sources.length + 1) % (sources.length + 1);
      set(next);
    });
  });
}

/* ---------------------------------------------------------------- portrait lens */

function initLens() {
  all(document, '[data-lens]').forEach((lens) => {
    // The photo is clipped away until hovered, so lazy loading would wait for that.
    const photo = /** @type {HTMLImageElement | null} */ (lens.querySelector('.lens__photo'));
    const near = new IntersectionObserver(
      (entries) => {
        if (!photo || !entries.some((entry) => entry.isIntersecting)) return;
        near.disconnect();
        photo.loading = 'eager';
      },
      { rootMargin: '600px' },
    );
    near.observe(lens);
    /** @param {PointerEvent | MouseEvent} e */
    const place = (e) => {
      const r = lens.getBoundingClientRect();
      lens.style.setProperty('--x', `${(e.clientX - r.left).toFixed(0)}px`);
      lens.style.setProperty('--y', `${(e.clientY - r.top).toFixed(0)}px`);
    };
    lens.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      place(e);
      lens.style.setProperty('--lr', `${Math.round(lens.offsetWidth * 0.23)}px`);
    });
    lens.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      lens.classList.add('is-tracking');
      place(e);
    });
    lens.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse') return;
      lens.classList.remove('is-tracking');
      lens.style.setProperty('--lr', '0px');
    });
    lens.addEventListener('click', (e) => {
      lens.classList.remove('is-tracking');
      // detail is 0 for keyboard activation: open from the eyes.
      if (e.detail) place(e);
      else {
        lens.style.setProperty('--x', '50%');
        lens.style.setProperty('--y', '30%');
      }
      const pressed = lens.getAttribute('aria-pressed') !== 'true';
      lens.setAttribute('aria-pressed', String(pressed));
    });
  });
}

/* ---------------------------------------------------------------- contact */

/**
 * The async clipboard where there is one, a selected field and the older copy
 * command otherwise. Rejects if neither works.
 * @param {string} value
 */
async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return;
  } catch {
    // Missing or refused; try the selection route.
  }
  const focused = /** @type {HTMLElement | null} */ (document.activeElement);
  const field = document.createElement('textarea');
  field.value = value;
  field.readOnly = true;
  field.className = 'sr-only';
  document.body.append(field);
  field.select();
  const copied = document.execCommand('copy');
  field.remove();
  focused?.focus({ preventScroll: true });
  if (!copied) throw new Error('copy refused');
}

function initContact() {
  const button = one('[data-copy]');
  const status = one('[data-copy-status]');
  const email = one('[data-excite]');
  const slot = irisSlot('contact', () => {});
  reducedMotion.addEventListener('change', () => slot.rebuild());

  const section = one('.contact--iris');
  if (section) {
    // Create the second WebGL context only when the visitor gets near it.
    const watcher = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        watcher.disconnect();
        slot.start();
      },
      { rootMargin: '600px' },
    );
    watcher.observe(section);
  }

  /** @param {number} amount */
  const excite = (amount) => slot.get()?.setExcite(amount);
  email?.addEventListener('pointerenter', () => excite(1));
  email?.addEventListener('pointerleave', () => excite(0));
  email?.addEventListener('focus', () => excite(1));
  email?.addEventListener('blur', () => excite(0));

  if (!button || !status) return;
  let timer = 0;
  const label = button.textContent ?? '';
  button.addEventListener('click', async () => {
    const value = button.dataset.copy ?? '';
    let message = 'Email address copied';
    let copied = true;
    try {
      await copyText(value);
      slot.get()?.pulse();
    } catch {
      const range = document.createRange();
      if (email) range.selectNodeContents(email);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      message = 'Press Ctrl or Cmd and C to copy';
      copied = false;
    }
    // The button shows success itself; the status only needs to announce it.
    button.textContent = copied ? 'Copied' : label;
    status.classList.toggle('sr-only', copied);
    status.textContent = message;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      status.textContent = '';
      button.textContent = label;
    }, 2500);
  });
}

/* ---------------------------------------------------------------- phone strip */

function initStrip() {
  const strip = one('[data-strip]');
  if (!strip) return;
  const prev = /** @type {HTMLButtonElement | null} */ (document.querySelector('[data-strip-prev]'));
  const next = /** @type {HTMLButtonElement | null} */ (document.querySelector('[data-strip-next]'));

  const step = () => {
    const item = strip.querySelector('li');
    return item ? item.offsetWidth + parseFloat(getComputedStyle(strip).columnGap || '0') : strip.clientWidth;
  };
  /** @param {number} direction */
  const move = (direction) =>
    strip.scrollBy({ left: direction * step(), behavior: reducedMotion.matches ? 'auto' : 'smooth' });

  const sync = () => {
    // No controls when every screen already fits.
    const controls = prev?.parentElement;
    if (controls) controls.hidden = strip.scrollWidth <= strip.clientWidth + 2;
    if (prev) prev.disabled = strip.scrollLeft <= 2;
    if (next) next.disabled = strip.scrollLeft >= strip.scrollWidth - strip.clientWidth - 2;
  };

  prev?.addEventListener('click', () => move(-1));
  next?.addEventListener('click', () => move(1));
  strip.addEventListener('scroll', sync, { passive: true });
  window.addEventListener('resize', sync);
  strip.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    move(e.key === 'ArrowRight' ? 1 : -1);
  });

  // Mouse drag. Touch already scrolls natively.
  let startX = 0;
  let startScroll = 0;
  let dragged = 0;
  let down = false;
  strip.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    down = true;
    dragged = 0;
    startX = e.clientX;
    startScroll = strip.scrollLeft;
  });
  window.addEventListener('pointermove', (e) => {
    if (!down) return;
    const dx = e.clientX - startX;
    dragged = Math.max(dragged, Math.abs(dx));
    if (dragged < 6) return;
    strip.classList.add('is-dragging');
    strip.scrollLeft = startScroll - dx;
  });
  const release = () => {
    if (!down) return;
    down = false;
    strip.classList.remove('is-dragging');
    // The click that ends a drag fires first; after that the drag is forgotten.
    window.setTimeout(() => {
      dragged = 0;
    }, 0);
  };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  strip.addEventListener('dragstart', (e) => e.preventDefault());
  strip.addEventListener(
    'click',
    (e) => {
      // detail is 0 for keyboard activation, which is never the end of a drag.
      if (e.detail === 0 || dragged < 6) return;
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );
  sync();
}

/* ---------------------------------------------------------------- lightbox */

function initLightbox() {
  const dialog = /** @type {HTMLDialogElement | null} */ (document.querySelector('[data-lightbox]'));
  if (!dialog) return;
  const links = /** @type {HTMLAnchorElement[]} */ (all(document, '[data-zoom]'));
  const image = /** @type {HTMLImageElement} */ (dialog.querySelector('[data-lb-img]'));
  const caption = /** @type {HTMLElement} */ (dialog.querySelector('[data-lb-caption]'));
  const count = /** @type {HTMLElement} */ (dialog.querySelector('[data-lb-count]'));
  const stage = /** @type {HTMLElement} */ (dialog.querySelector('[data-lb-stage]'));
  let index = 0;
  let opener = 0;

  /** @param {number} next */
  const show = (next) => {
    index = (next + links.length) % links.length;
    const link = links[index];
    const thumb = link.querySelector('img');
    if (thumb) {
      image.width = thumb.width;
      image.height = thumb.height;
      image.alt = thumb.alt;
    }
    image.src = link.href;
    caption.textContent = link.dataset.caption ?? '';
    count.textContent = `${index + 1} of ${links.length}`;
  };

  links.forEach((link, i) => {
    link.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      opener = i;
      show(i);
      dialog.showModal();
    });
  });

  dialog.querySelector('[data-lb-prev]')?.addEventListener('click', () => show(index - 1));
  dialog.querySelector('[data-lb-next]')?.addEventListener('click', () => show(index + 1));
  dialog.querySelector('[data-lb-close]')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'ArrowLeft') show(index - 1);
    if (e.key === 'ArrowRight') show(index + 1);
  });
  dialog.addEventListener('close', () => links[opener]?.focus({ preventScroll: true }));

  let startX = 0;
  let startY = 0;
  stage.addEventListener('pointerdown', (e) => {
    startX = e.clientX;
    startY = e.clientY;
  });
  stage.addEventListener('pointerup', (e) => {
    const dx = e.clientX - startX;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(e.clientY - startY)) return;
    show(index + (dx < 0 ? 1 : -1));
  });
}

/* ---------------------------------------------------------------- start */

function start() {
  if (redirectDeepLinks()) return;
  initHero();
  initNav();
  initDropdown();
  initMenu();
  initStage();
  initScrub();
  initLens();
  initContact();
  initStrip();
  initLightbox();
}

start();
})();
