#!/usr/bin/env python3
"""Write the four location pages from index.html (run from the repo root after
editing index.html or the seo_* fields in content/locations.json):

  auckland/en/index.html  auckland/zh/index.html
  christchurch/en/index.html  christchurch/zh/index.html

Each is index.html with its own <html lang>, title, description, canonical,
og:url/title/description and hreflang pair already in the head, so Google
sees them without running JavaScript. vercel.json rewrites /auckland/en etc.
to these files. The body is identical; app.js still renders the page."""
import html, json, pathlib, re

SITE = "https://ancientlanzhou.co.nz"
root = pathlib.Path(__file__).resolve().parent.parent
src = (root / "index.html").read_text(encoding="utf-8")
locs = json.loads((root / "content/locations.json").read_text(encoding="utf-8"))

def sub_once(pattern, repl, text):
    out, n = re.subn(pattern, lambda m: repl, text, count=1)
    if n != 1:
        raise SystemExit(f"index.html: no match for {pattern}")
    return out

for loc, L in locs.items():
    for lang in ("en", "zh"):
        title = html.escape(L["seo_title_" + lang], quote=True)
        desc = html.escape(L["seo_desc_" + lang], quote=True)
        url = f"{SITE}/{loc}/{lang}"
        alts = "".join(
            f'<link rel="alternate" hreflang="{h}" href="{SITE}/{loc}/{l}">\n'
            for h, l in (("en", "en"), ("zh", "zh"), ("x-default", "en")))
        page = src
        page = sub_once(r'<html lang="[^"]*"', f'<html lang="{lang}"', page)
        page = sub_once(r"<title>[^<]*</title>", f"<title>{title}</title>", page)
        page = sub_once(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{desc}">', page)
        page = sub_once(r'<link rel="canonical" id="canonical" href="[^"]*">\n',
                        f'<link rel="canonical" id="canonical" href="{url}">\n{alts}', page)
        page = sub_once(r'<meta property="og:url" id="ogUrl" content="[^"]*">', f'<meta property="og:url" id="ogUrl" content="{url}">', page)
        page = sub_once(r'<meta property="og:title" id="ogTitle" content="[^"]*">', f'<meta property="og:title" id="ogTitle" content="{title}">', page)
        page = sub_once(r'<meta property="og:description" id="ogDesc" content="[^"]*">', f'<meta property="og:description" id="ogDesc" content="{desc}">', page)
        out = root / loc / lang / "index.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(page, encoding="utf-8")
        print("wrote", out.relative_to(root))
