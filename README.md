# Portfolio

Static site. No dependencies, no framework, no third-party requests.

## Edit

| To change | Edit |
| --- | --- |
| Project text, images, order | `scripts/projects.mjs` |
| Page structure and fixed copy (hero, About, contact) | `scripts/build.mjs` |
| Look | `assets/css/site.css` (pages), `assets/css/chrome.css` (font, colours, nav) |
| Behaviour | `assets/js/site.js` |
| The iris | `assets/js/iris.js` |
| Experiments | `experiments/*.html`, `assets/css/experiment.css` |

`index.html`, `about.html`, `work/*.html`, `assets/img/favicon.svg`, `assets/img/iris-fallback.svg`
and the nav between the `chrome` markers in `experiments/*.html` are generated. Do not edit them by hand.

## Build

Needs Node 22.

```sh
node scripts/build.mjs
```

Set `SITE_URL` to add canonical and Open Graph image tags:

```sh
SITE_URL=https://example.com node scripts/build.mjs
```

## Preview

Serve this folder with any static server, for example:

```sh
npx serve .          # or: python -m http.server 5189
```

Opening the files straight from disk also works, animation and interactions included: the scripts
are classic scripts, not ES modules, which browsers block on `file://`. Keep them that way.

All URLs are relative, so the folder can be hosted at a domain root or in a sub-folder.

## Images

Put `.webp` files in `assets/img` and refer to them by name without the extension.
Width and height are read from the file at build time.

## Behaviour without the extras

- No JavaScript: all content and links work; images open in the browser.
- Reduced motion: the hero is a still iris, with the statement as a normal section below it.
- No WebGL2: a drawn iris replaces the animated one.
