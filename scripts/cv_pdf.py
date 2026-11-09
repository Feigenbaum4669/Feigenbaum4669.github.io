"""Build the printable CVs (assets/cv*.pdf) from the rendered site.

Usage:  python scripts/cv_pdf.py [site_dir] [output_dir]

Three variants are written: cv.pdf (full), cv-academic.pdf and cv-industry.pdf;
see VARIANTS below for what each one keeps.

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

TALK_KINDS = {"PhD defence", "Invited", "Conference", "Seminar", "Poster", "Lecture"}
CV_SECTIONS = ["education", "experience", "awards", "certificates", "service", "refereeing",
               "teaching", "outreach", "skills"]

# "pubs" and "talks" are built from the data files; everything else is a section of cv.html.
# min_year drops the rows of a section whose last year (the end of a range, "now" = this year) is earlier.
VARIANTS = {
    "full": dict(
        file="cv.pdf", label="Curriculum vitae",
        order=["education", "experience", "pubs", "talks", "awards", "certificates", "service",
               "refereeing", "teaching", "outreach", "skills"]),
    "academic": dict(
        file="cv-academic.pdf", label="Curriculum vitae · academic",
        order=["education", "experience", "pubs", "talks", "awards", "service", "refereeing",
               "teaching", "skills"],
        min_year={"experience": 2021, "awards": 2021},
        keep_rows={"service": ["Scientific Council", "Board member"]},
        talk_kinds=["PhD defence", "Invited", "Conference", "Poster"], talks_since=2021,
        talks_heading="Selected talks and posters"),
    "industry": dict(
        file="cv-industry.pdf", label="Curriculum vitae · industry",
        lede=("PhD in mathematical physics. Research and development in quantum technologies and AI at PwC; "
              "earlier, transformer models for time series and the control software of an ion-trap quantum "
              "computer. Python, C++, PyTorch."),
        order=["experience", "skills", "education", "pubs", "awards", "certificates"],
        min_year={"experience": 2021, "awards": 2021, "certificates": 2021},
        strip_desc=["education"], pub_kinds=["journal"], pubs_since=2020, pubs_compact=True,
        pubs_heading="Selected publications"),
}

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
header.cv .headline { font-size: 10.4pt; font-weight: 500; margin: 0; }
header.cv .lede { font-style: italic; color: var(--muted); font-size: 9.6pt; margin: 1.2mm 0 0; max-width: 112mm; }
header.cv ul { list-style: none; margin: 0; padding: 0; text-align: right;
               font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: 7.4pt; line-height: 1.75; letter-spacing: 0.01em; }
header.cv ul a { color: var(--ink); }

section { margin-top: 4.4mm; }
section h2 { font-family: "IBM Plex Mono", ui-monospace, monospace; font-weight: 500; font-size: 7.6pt;
               letter-spacing: 0.12em; text-transform: uppercase; color: var(--accent);
               margin: 0 0 2.2mm; padding-bottom: 1.1mm; border-bottom: 0.5pt solid var(--rule);
               break-after: avoid; }
section h3 { font-family: "IBM Plex Mono", ui-monospace, monospace; font-weight: 400; font-size: 7pt;
               letter-spacing: 0.1em; text-transform: uppercase; color: var(--faint);
               margin: 3mm 0 1.6mm 25mm; break-after: avoid; }
/* block layout; the year is moved into its entry (see YEARS_INTO_ROWS) so the two never part at a page break */
dl { margin: 0; }
dt { font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: 7.4pt; color: var(--faint); }
dd { position: relative; margin: 0 0 1.3mm 25mm; break-inside: avoid; }
dd > .yr { position: absolute; left: -25mm; top: 0; width: 24mm; padding-top: 0.55mm;
           font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: 7.4pt; font-weight: 400;
           font-style: normal; color: var(--faint); white-space: nowrap; }
.os-desc { display: block; color: var(--muted); font-size: 9pt; line-height: 1.4; margin-top: 0.3mm; }
dl.skills dd > .yr { white-space: normal; }
.pub .t { font-weight: 500; }
.pub .a, .pub .v, .talk .v { display: block; color: var(--muted); font-size: 9pt; }
.pub .a strong { color: var(--ink); }
.talk .k { font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: 6.6pt; letter-spacing: 0.08em;
           text-transform: uppercase; color: var(--faint); margin-left: 1.4mm; }
.no-desc .os-desc { display: none; }
p.note { margin: 2mm 0 0 25mm; color: var(--muted); font-size: 8.8pt; }
/* a heading never ends a page: it is kept together with the first entry below it */
.keep { break-inside: avoid; }
"""


def esc(s):
    return html.escape(str(s), quote=False)


def publications_html(kinds=("journal", "popular"), since=0, compact=False, heading="Publications"):
    items = yaml.safe_load((ROOT / "data" / "publications.yml").read_text(encoding="utf-8"))
    out = []
    names = {"journal": "Journal articles", "popular": "Popular science"}
    for kind in kinds:
        rows = sorted((i for i in items if i.get("type") == kind and int(str(i["date"])[:4]) >= since),
                      key=lambda i: str(i["date"]), reverse=True)
        if len(kinds) > 1:
            out.append(f"<h3>{names[kind]}</h3>")
        out.append("<dl>")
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
            if compact:  # co-authors only, no links beyond the title
                others = [a.strip() for a in i.get("authors", "").split(",") if a.strip() != ME]
                authors = ("with " + ", ".join(esc(a) for a in others)) if others else ""
                if len(others) > 3:
                    authors = "with " + ", ".join(esc(a) for a in others[:2]) + " and others"
                out.append(f'<dd class="pub"><span class="t">{title}</span>'
                           f'<span class="v">{venue}{" · " + authors if authors else ""}</span></dd>')
                continue
            out.append(f'<dd class="pub"><span class="t">{title}</span><span class="a">{authors}</span>'
                       f'<span class="v">{venue}{" · " + extra if extra else ""}</span></dd>')
        out.append("</dl>")
    return f"<section><h2>{heading}</h2>" + "".join(out) + "</section>"


def talks_html(since=0, kinds=TALK_KINDS, heading="Talks and posters"):
    items = yaml.safe_load((ROOT / "data" / "talks.yml").read_text(encoding="utf-8"))
    rows = sorted((i for i in items if i.get("kind") in kinds and int(str(i["date"])[:4]) >= since),
                  key=lambda i: str(i["date"]), reverse=True)
    out = [f"<section><h2>{heading}</h2><dl>"]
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


LEDE = ("PhD in physics (mathematical physics), Center for Theoretical Physics, Polish Academy of Sciences (2026). "
        "Senior Quantum Engineer at PwC.")

HEADER = """
<header class="cv">
  <div>
    <h1>Oskar Słowik</h1>
    <p class="headline">Researcher and engineer: quantum computing, software and machine learning</p>
    <p class="lede">{lede}</p>
  </div>
  <ul>
    <li><a href="mailto:osslowik@gmail.com">osslowik@gmail.com</a></li>
    <li><a href="https://feigenbaum4669.github.io">feigenbaum4669.github.io</a></li>
    <li><a href="https://github.com/Feigenbaum4669">github.com/Feigenbaum4669</a></li>
    <li><a href="https://scholar.google.com/citations?user=ZFtNZFEAAAAJ">Google Scholar</a> ·
        <a href="https://www.linkedin.com/in/oskar-s%C5%82owik-phd-416b21111/">LinkedIn</a></li>
  </ul>
</header>
"""

# keep_rows: only the entries containing one of the given phrases survive
KEEP_ROWS = """() => document.querySelectorAll('section[data-keep] dl').forEach(dl => {
  const keep = dl.closest('section').dataset.keep.split('|');
  [...dl.children].forEach(el => {
    if (el.tagName === 'DD' && !keep.some(k => el.textContent.includes(k))) el.remove();
  });
  [...dl.children].forEach(el => {
    if (el.tagName === 'DT' && !(el.nextElementSibling && el.nextElementSibling.tagName === 'DD')) el.remove();
  });
})"""

YEARS_INTO_ROWS = """() => document.querySelectorAll('dl > dt').forEach(dt => {
  const dd = dt.nextElementSibling;
  if (dd && dd.tagName === 'DD') {
    const y = document.createElement('span'); y.className = 'yr'; y.innerHTML = dt.innerHTML;
    dd.prepend(y);
  }
  dt.remove();
})"""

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

# Rows of a dl are groups: a dt and the dd's after it (a dd without its own dt shares the year above).
FILTER_ROWS = """(min) => document.querySelectorAll('section[data-min-year] dl').forEach(dl => {
  const cut = +dl.closest('section').dataset.minYear, now = new Date().getFullYear();
  let drop = false;
  [...dl.children].forEach(el => {
    if (el.tagName === 'DT') {
      const ys = (el.textContent.match(/\\d{4}|now/g) || []).map(y => y === 'now' ? now : +y);
      drop = ys.length > 0 && ys[ys.length - 1] < cut;
    }
    if (drop) el.remove();
  });
})"""

EXTRACT = """(ids) => ids.map(id => {
  const s = document.getElementById(id);
  if (!s) return null;
  const dl = s.querySelector('dl');
  dl.querySelectorAll('a[href]').forEach(a => { a.setAttribute('href', a.href); });
  return [s.querySelector('h2').textContent.trim(), dl.innerHTML];
})"""


async def build(site_dir, out_dir, context_hook=None, variants=None):
    site_dir = pathlib.Path(site_dir).resolve()
    out_dir = pathlib.Path(out_dir)
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        context = await browser.new_context()
        if context_hook:
            await context_hook(context)
        page = await context.new_page()
        await page.goto((site_dir / "cv.html").as_uri(), wait_until="domcontentloaded")
        sections = await page.evaluate(EXTRACT, CV_SECTIONS)
        missing = [i for i, s in zip(CV_SECTIONS, sections) if s is None]
        if missing:
            raise SystemExit(f"cv.html has no section(s): {missing}")
        sec = dict(zip(CV_SECTIONS, sections))
        stamp = dt.date.today().strftime("%B %Y")

        for name in variants or VARIANTS:
            v = VARIANTS[name]

            def block(i):
                if i == "pubs":
                    return publications_html(v.get("pub_kinds", ("journal", "popular")), v.get("pubs_since", 0),
                                             v.get("pubs_compact", False), v.get("pubs_heading", "Publications"))
                if i == "talks":
                    return talks_html(v.get("talks_since", 0), set(v.get("talk_kinds", TALK_KINDS)),
                                      v.get("talks_heading", "Talks and posters"))
                h, body = sec[i]
                cls = ' class="skills"' if i == "skills" else ""
                # links into the site were made absolute file:// paths; send them to the website
                body = body.replace(site_dir.as_uri() + "/", SITE_URL + "/")
                attrs = f' data-min-year="{v["min_year"][i]}"' if i in v.get("min_year", {}) else ""
                attrs += ' class="no-desc"' if i in v.get("strip_desc", []) else ""
                if i in v.get("keep_rows", {}):
                    attrs += ' data-keep="' + "|".join(v["keep_rows"][i]) + '"'

                return f"<section{attrs}><h2>{esc(h)}</h2><dl{cls}>{body}</dl></section>"

            doc = (f'<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>Oskar Słowik — CV</title>'
                   f'<link rel="stylesheet" href="{FONTS}"><style>{CSS}</style></head><body>'
                   + HEADER.format(lede=esc(v.get("lede", LEDE)))
                   + "".join(block(i) for i in v["order"])
                   + f'<p class="note">Current version: <a href="{SITE_URL}/cv.html">{SITE_URL[8:]}/cv.html</a>'
                     f' · updated {stamp}</p></body></html>')
            pg = await context.new_page()
            await pg.set_content(doc, wait_until="networkidle")
            await pg.evaluate("document.fonts.ready")
            await pg.evaluate(FILTER_ROWS)
            await pg.evaluate(KEEP_ROWS)
            await pg.evaluate(YEARS_INTO_ROWS)
            await pg.evaluate(KEEP_HEADINGS)
            footer = ('<div style="width:100%;padding:0 17mm;font-family:monospace;font-size:7px;color:#80839a;'
                      f'display:flex;justify-content:space-between"><span>Oskar Słowik · {v["label"]}</span>'
                      '<span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>')
            out = out_dir / v["file"]
            await pg.pdf(path=str(out), format="A4", print_background=True, prefer_css_page_size=True,
                         display_header_footer=True, header_template="<span></span>", footer_template=footer,
                         margin={"top": "17mm", "bottom": "18mm", "left": "17mm", "right": "17mm"})
            await pg.close()
            print(f"wrote {out}")
        await browser.close()


if __name__ == "__main__":
    site = sys.argv[1] if len(sys.argv) > 1 else ROOT / "_site"
    out = sys.argv[2] if len(sys.argv) > 2 else ROOT / "assets"
    asyncio.run(build(site, out))
