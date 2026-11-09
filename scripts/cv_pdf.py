"""Build the printable CV (assets/cv.pdf) from the rendered site.

Usage:  python scripts/cv_pdf.py [site_dir] [output.pdf]

Run after `quarto render`. The sections of the CV are taken from the rendered
cv.html, the publications from data/publications.yml and the talks from
data/talks.yml, so the PDF never says anything the website does not.
Requires: pip install playwright pyyaml && playwright install chromium
"""
import asyncio
import datetime as dt
import html
import pathlib
import sys

import yaml
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE_URL = "https://feigenbaum4669.github.io"
ME = "O. Słowik"

# Sections of cv.html, in the order of the PDF; publications and talks are inserted after Experience.
BEFORE = ["education", "experience"]
AFTER = ["awards", "certificates", "service", "refereeing", "teaching", "outreach", "skills"]
TALK_KINDS = {"PhD defence", "Invited", "Conference", "Seminar", "Poster", "Lecture"}

FONTS = ("https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500"
         "&family=Spectral:ital,wght@0,300;0,400;0,500;0,600;1,300;1,400&display=swap")

CSS = r"""
@page { size: A4; margin: 17mm 17mm 18mm 17mm; }
:root { --ink: #14151c; --muted: #4a4d5e; --faint: #80839a; --rule: #dfe1ea; --accent: #1f3fb8; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; color: var(--ink); background: #fff;
       font-family: "Spectral", "Iowan Old Style", Palatino, Georgia, serif;
       font-size: 9.6pt; line-height: 1.42; font-variant-numeric: lining-nums; }
a { color: var(--accent); text-decoration: none; }
em, i { font-style: italic; }
strong { font-weight: 600; }

header.cv { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 8mm;
            align-items: end; padding-bottom: 4.5mm; border-bottom: 0.6pt solid var(--ink); }
header.cv h1 { font-weight: 300; font-size: 30pt; line-height: 1; letter-spacing: -0.03em; margin: 0 0 2.2mm; }
header.cv .headline { font-size: 11.5pt; font-weight: 500; margin: 0; }
header.cv .lede { font-style: italic; color: var(--muted); font-size: 9.6pt; margin: 1.2mm 0 0; max-width: 112mm; }
header.cv ul { list-style: none; margin: 0; padding: 0; text-align: right;
               font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: 7.4pt; line-height: 1.75; letter-spacing: 0.01em; }
header.cv ul a { color: var(--ink); }

section { margin-top: 5.2mm; }
section h2 { font-family: "IBM Plex Mono", ui-monospace, monospace; font-weight: 500; font-size: 7.6pt;
               letter-spacing: 0.12em; text-transform: uppercase; color: var(--accent);
               margin: 0 0 2.2mm; padding-bottom: 1.1mm; border-bottom: 0.5pt solid var(--rule);
               break-after: avoid; }
section h3 { font-family: "IBM Plex Mono", ui-monospace, monospace; font-weight: 400; font-size: 7pt;
               letter-spacing: 0.1em; text-transform: uppercase; color: var(--faint);
               margin: 3mm 0 1.6mm 25mm; break-after: avoid; }
dl { display: grid; grid-template-columns: 25mm minmax(0, 1fr); column-gap: 0; row-gap: 1.55mm; margin: 0; }
dt { grid-column: 1; font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: 7.4pt;
     color: var(--faint); padding-top: 0.55mm; white-space: nowrap; break-after: avoid; }
dd { grid-column: 2; margin: 0; break-inside: avoid; }
.os-desc { display: block; color: var(--muted); font-size: 9pt; line-height: 1.4; margin-top: 0.3mm; }
dl.skills dt { white-space: normal; }
.pub .t { font-weight: 500; }
.pub .a, .pub .v, .talk .v { display: block; color: var(--muted); font-size: 9pt; }
.pub .a strong { color: var(--ink); }
.talk .k { font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: 6.6pt; letter-spacing: 0.08em;
           text-transform: uppercase; color: var(--faint); margin-left: 1.4mm; }
p.note { margin: 2mm 0 0 25mm; color: var(--muted); font-size: 8.8pt; }
/* a heading never ends a page: it is kept together with the first entry below it */
.keep { break-inside: avoid; }
.keep + dl { margin-top: 1.55mm; }
"""


def esc(s):
    return html.escape(str(s), quote=False)


def publications_html():
    items = yaml.safe_load((ROOT / "data" / "publications.yml").read_text(encoding="utf-8"))
    out = []
    for kind, heading in (("journal", "Journal articles"), ("popular", "Popular science")):
        rows = sorted((i for i in items if i.get("type") == kind), key=lambda i: str(i["date"]), reverse=True)
        out.append(f"<h3>{heading}</h3><dl>")
        prev = None
        for i in rows:
            year = str(i["date"])[:4]
            if year != prev:
                out.append(f"<dt>{year}</dt>")
                prev = year
            links = i.get("links") or []
            title = esc(i["title"])
            if links:
                title = f'<a href="{links[0]["url"]}">{title}</a>'
            authors = esc(i.get("authors", "")).replace(ME, f"<strong>{ME}</strong>")
            extra = " · ".join(f'<a href="{l["url"]}">{esc(l["label"])}</a>' for l in links[1:])
            venue = i.get("venue", "")  # trusted markup from our own data file
            out.append(f'<dd class="pub"><span class="t">{title}</span><span class="a">{authors}</span>'
                       f'<span class="v">{venue}{" · " + extra if extra else ""}</span></dd>')
        out.append("</dl>")
    return "<section><h2>Publications</h2>" + "".join(out) + "</section>"


def talks_html():
    items = yaml.safe_load((ROOT / "data" / "talks.yml").read_text(encoding="utf-8"))
    rows = sorted((i for i in items if i.get("kind") in TALK_KINDS), key=lambda i: str(i["date"]), reverse=True)
    out = ["<section><h2>Talks and posters</h2><dl>"]
    prev = None
    for i in rows:
        year = str(i["date"])[:4]
        if year != prev:
            out.append(f"<dt>{year}</dt>")
            prev = year
        title = esc(i["title"])
        if i.get("youtube"):
            title = f'<a href="https://www.youtube.com/watch?v={i["youtube"]}">{title}</a>'
        out.append(f'<dd class="talk"><span>{title}</span><span class="k">{esc(i["kind"])}</span>'
                   f'<span class="v">{esc(i["venue"])}</span></dd>')
    out.append("</dl></section>")
    return "".join(out)


HEADER = """
<header class="cv">
  <div>
    <h1>Oskar Słowik</h1>
    <p class="headline">Quantum computing researcher and engineer</p>
    <p class="lede">PhD in physics, Center for Theoretical Physics, Polish Academy of Sciences (2026).
      Quantum Engineer at the PwC Innovation Hub, San Francisco (remote).</p>
  </div>
  <ul>
    <li><a href="mailto:osslowik@gmail.com">osslowik@gmail.com</a></li>
    <li><a href="https://feigenbaum4669.github.io">feigenbaum4669.github.io</a></li>
    <li><a href="https://github.com/Feigenbaum4669">github.com/Feigenbaum4669</a></li>
    <li><a href="https://scholar.google.com/citations?user=ZFtNZFEAAAAJ">Google Scholar</a> ·
        <a href="https://www.linkedin.com/in/oskar-s%C5%82owik-416b21111/">LinkedIn</a></li>
  </ul>
</header>
"""

KEEP_HEADINGS = """() => document.querySelectorAll('dl').forEach(dl => {
  const heads = [];
  let prev = dl.previousElementSibling;
  while (prev && /^H[23]$/.test(prev.tagName)) { heads.unshift(prev); prev = prev.previousElementSibling; }
  if (!heads.length) return;
  const keep = document.createElement('div'); keep.className = 'keep';
  dl.parentNode.insertBefore(keep, heads[0]);
  heads.forEach(h => keep.appendChild(h));
  const first = document.createElement('dl'); first.className = dl.className;
  let n = dl.firstElementChild;
  if (n && n.tagName === 'DT') { first.appendChild(n); n = dl.firstElementChild; }
  if (n && n.tagName === 'DD') first.appendChild(n);
  keep.appendChild(first);
})"""

EXTRACT = """(ids) => ids.map(id => {
  const s = document.getElementById(id);
  if (!s) return null;
  const dl = s.querySelector('dl');
  dl.querySelectorAll('a[href]').forEach(a => { a.setAttribute('href', a.href); });
  return [s.querySelector('h2').textContent.trim(), dl.innerHTML];
})"""


async def build(site_dir, out_pdf, context_hook=None):
    site_dir = pathlib.Path(site_dir).resolve()
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        context = await browser.new_context()
        if context_hook:
            await context_hook(context)
        # block everything but the local file and the fonts while reading cv.html
        page = await context.new_page()
        await page.goto((site_dir / "cv.html").as_uri(), wait_until="domcontentloaded")
        sections = await page.evaluate(EXTRACT, BEFORE + AFTER)
        missing = [i for i, s in zip(BEFORE + AFTER, sections) if s is None]
        if missing:
            raise SystemExit(f"cv.html has no section(s): {missing}")
        sec = dict(zip(BEFORE + AFTER, sections))

        def block(i):
            h, body = sec[i]
            cls = ' class="skills"' if i == "skills" else ""
            # links that pointed into the site now point at the absolute file:// path; send them to the website
            body = body.replace(site_dir.as_uri() + "/", SITE_URL + "/")
            return f"<section><h2>{esc(h)}</h2><dl{cls}>{body}</dl></section>"

        stamp = dt.date.today().strftime("%B %Y")
        doc = (f'<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>Oskar Słowik — CV</title>'
               f'<link rel="stylesheet" href="{FONTS}"><style>{CSS}</style></head><body>'
               + HEADER + "".join(block(i) for i in BEFORE) + publications_html() + talks_html()
               + "".join(block(i) for i in AFTER)
               + f'<p class="note">Current version: <a href="{SITE_URL}/cv.html">{SITE_URL[8:]}/cv.html</a> · updated {stamp}</p>'
               + "</body></html>")
        page = await context.new_page()
        await page.set_content(doc, wait_until="networkidle")
        await page.evaluate("document.fonts.ready")
        await page.evaluate(KEEP_HEADINGS)
        footer = ('<div style="width:100%;padding:0 17mm;font-family:monospace;font-size:7px;color:#80839a;'
                  'display:flex;justify-content:space-between"><span>Oskar Słowik · Curriculum vitae</span>'
                  '<span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>')
        await page.pdf(path=str(out_pdf), format="A4", print_background=True, prefer_css_page_size=True,
                       display_header_footer=True, header_template="<span></span>", footer_template=footer,
                       margin={"top": "17mm", "bottom": "18mm", "left": "17mm", "right": "17mm"})
        await browser.close()
    print(f"wrote {out_pdf}")


if __name__ == "__main__":
    site = sys.argv[1] if len(sys.argv) > 1 else ROOT / "_site"
    out = sys.argv[2] if len(sys.argv) > 2 else ROOT / "assets" / "cv.pdf"
    asyncio.run(build(site, out))
