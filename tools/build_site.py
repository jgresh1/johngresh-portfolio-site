#!/usr/bin/env python3
"""Copies the web games into the site and adds the site menu button to each.

  index.html                  project picker (maintained directly in this repository)
  games/world-flight/         <- ../world-flight/site (index.html, js, vendor, assets, data)
  games/phantom-gp/           <- ../phantom-gp (index.html, js, vendor, assets)
  games/tokyo-flight/         <- ../tokyo-3d/site (index.html, js, vendor, assets, data/tilesets.json)
  games/camp-hollowpine/      <- ../camp-hollowpine/game.html
  games/lamplight-cove/       <- ../lamplight-cove/game.html
  games/descent/              <- ../ocean-3d (index.html, css, js, vendor, icons)
  games/yb-49/                <- ../yb-49/dist (made by yb-49/tools/pack.mjs; 237 MB, only copied with --only yb-49)

Run it after rebuilding a game:  python tools/build_site.py
The game folders sit next to this repo on the Desktop; pass --src to point elsewhere.
`--only world-flight`, `--only phantom-gp` or `--only yb-49` copies that one game and leaves the others as they are.
"""
import argparse, os, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

ICON = ("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E"
        "%3Crect width='32' height='32' rx='8' fill='%232a2c30'/%3E%3Cg fill='%23e9ebee'%3E"
        "%3Crect x='7' y='7' width='7.5' height='7.5' rx='2'/%3E%3Crect x='17.5' y='7' width='7.5' height='7.5' rx='2'/%3E"
        "%3Crect x='7' y='17.5' width='7.5' height='7.5' rx='2'/%3E%3Crect x='17.5' y='17.5' width='7.5' height='7.5' rx='2' fill='%23ffb44f'/%3E"
        "%3C/g%3E%3C/svg%3E")

def page(frag, title, desc, menu_src, head_extra='', dock=''):
    dock_attr = f' data-dock="{dock}"' if dock else ''
    return ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
            f'<meta name="description" content="{desc}">\n'
            f'<meta property="og:title" content="{title}">\n'
            f'<meta property="og:description" content="{desc}">\n'
            f'<link rel="icon" href="{ICON}">\n'
            + head_extra +
            '</head>\n<body>\n' + frag +
            f'<script src="{menu_src}" data-corner="tr"{dock_attr} defer></script>\n'
            '</body>\n</html>\n')


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)
    print('wrote', os.path.relpath(path, ROOT), len(text), 'bytes')


def world(src):
    # The picker lives at the root. Keep this rebuild inside the flight game.
    wf = os.path.join(src, 'world-flight', 'site')
    wdst = os.path.join(ROOT, 'games', 'world-flight')
    for d in ('js', 'vendor', 'assets', 'data'):
        shutil.rmtree(os.path.join(wdst, d), ignore_errors=True)
        shutil.copytree(os.path.join(wf, d), os.path.join(wdst, d), ignore=shutil.ignore_patterns('__pycache__', '*.py'))
    shutil.copy(os.path.join(src, 'world-flight', 'LICENSES.md'), os.path.join(wdst, 'LICENSES.md'))
    html = open(os.path.join(wf, 'index.html'), encoding='utf-8').read()
    menu = '<script src="../../assets/site-menu.js" data-corner="tr" data-dock="#top" defer></script>\n'
    head = ('<meta property="og:title" content="World Flight">\n'
            '<meta property="og:description" content="Inspect and fly the SR-71A Blackbird, Northrop YB-49, FMA Pulqui II, NASA AD-1 and Payen Katy. Explore working engines and aircraft cutaways, then fly over real terrain in live weather.">\n'
            '<meta property="og:image" content="https://johngresh.org/assets/home/world-hero.webp?v=pu46">\n'
            f'<link rel="icon" href="{ICON}">\n')
    assert '</body>' in html and '<meta charset="utf-8">' in html and '</head>' in html
    sub = html.replace('</head>', head + '</head>', 1).replace('</body>', menu + '</body>', 1)
    write(os.path.join(wdst, 'index.html'), sub)


def phantom(src):
    # Phantom GP, in games/phantom-gp/ (it was the front page until Dec 3 2026).
    ph = os.path.join(src, 'phantom-gp')
    pdst = os.path.join(ROOT, 'games', 'phantom-gp')
    for d in ('js', 'vendor', 'assets'):
        shutil.rmtree(os.path.join(pdst, d), ignore_errors=True)
        shutil.copytree(os.path.join(ph, d), os.path.join(pdst, d), ignore=shutil.ignore_patterns('__pycache__', '*.py'))
    shutil.copy(os.path.join(ph, 'LICENSES.md'), os.path.join(pdst, 'LICENSES.md'))
    html = open(os.path.join(ph, 'index.html'), encoding='utf-8').read()
    # The site's menu button is on the page from the first moment, over the game's loading screen. It used to be a
    # deferred script after the game's own module, so it waited for all of the game's code to arrive and start, and a
    # visitor who did not want to wait for a game had no way to the other projects until then.
    menu = '<script src="../../assets/site-menu.js" data-corner="tr" data-dock="#h-btns"></script>\n'
    game = '<script type="module" src="./js/game/main.js"></script>'
    head = ('<meta property="og:title" content="Phantom GP">\n'
            '<meta property="og:description" content="Race identical cars round a full 7 km road circuit, in the browser.">\n'
            '<meta property="og:image" content="https://johngresh.org/assets/home/phantom-hero.webp">\n'
            f'<link rel="icon" href="{ICON}">\n')
    assert '</body>' in html and '<meta charset="UTF-8">' in html and '</head>' in html
    assert html.count(game) == 1
    write(os.path.join(pdst, 'index.html'), html.replace('</head>', head + '</head>', 1).replace(game, menu + game, 1))


def yb49(src):
    # The Northrop YB-49, in games/yb-49/. Every copy that changes the big files adds up to 237 MB to this repository for good,
    # so it is never part of a full rebuild: run it on its own, after `node tools/pack.mjs` in the yb-49 folder.
    dist = os.path.join(src, 'yb-49', 'dist')
    ydst = os.path.join(ROOT, 'games', 'yb-49')
    assert os.path.exists(os.path.join(dist, 'made-by-pack.txt')), 'run node tools/pack.mjs in the yb-49 folder first'
    shutil.rmtree(ydst, ignore_errors=True)
    shutil.copytree(dist, ydst)
    html = open(os.path.join(dist, 'index.html'), encoding='utf-8').read()
    # The Projects button joins the Torch and Sound row. That row is at the bottom of a computer screen, where the menu
    # opens upwards, and at the top of a phone (and of a phone held sideways in flight), where it has to open downwards.
    menu = '<script src="../../assets/site-menu.js" data-corner="br" data-dock="#tools" defer></script>\n'
    down = '#jg-site-menu{bottom:auto!important;top:calc(100% + 8px)!important}'
    head = ('<meta property="og:title" content="Northrop YB-49">\n'
            '<meta property="og:description" content="The 1948 jet flying wing, inside and out. Walk round it, open it up, and fly it.">\n'
            '<meta property="og:image" content="https://johngresh.org/assets/home/yb49.webp">\n'
            '<style>@media(max-width:760px){' + down + '}@media(max-height:520px) and (min-width:561px){body.fly ' + down + 'body.fly #jg-site-btn span{display:none}}</style>\n')
    assert html.count('</head>') == 1 and html.count('</body>') == 1 and 'id="tools"' in html
    write(os.path.join(ydst, 'index.html'), html.replace('</head>', head + '</head>').replace('</body>', menu + '</body>'))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=os.path.dirname(ROOT), help='folder holding the game projects')
    ap.add_argument('--only', default='', help='copy just this game (world-flight, phantom-gp or yb-49)')
    args = ap.parse_args()
    src = args.src
    if args.only == 'phantom-gp':
        phantom(src)
        return
    if args.only == 'yb-49':
        yb49(src)
        return
    world(src)
    if args.only == 'world-flight':
        return
    assert not args.only, 'only world-flight, phantom-gp or yb-49 can be copied on its own'

    # Tokyo Flight, in games/tokyo-flight/. Its map tiles come from the Cloudflare cache at tokyo.johngresh.org, which also hosts the map page (explore.html):
    # that page and its 14 MB of place names are not copied here.
    tk = os.path.join(src, 'tokyo-3d', 'site')
    tdst = os.path.join(ROOT, 'games', 'tokyo-flight')
    for d in ('js', 'vendor', 'assets'):
        shutil.rmtree(os.path.join(tdst, d), ignore_errors=True)
        shutil.copytree(os.path.join(tk, d), os.path.join(tdst, d), ignore=shutil.ignore_patterns('__pycache__', '*.py'))
    os.makedirs(os.path.join(tdst, 'data'), exist_ok=True)
    shutil.copy(os.path.join(tk, 'data', 'tilesets.json'), os.path.join(tdst, 'data', 'tilesets.json'))
    shutil.copy(os.path.join(src, 'tokyo-3d', 'LICENSES.md'), os.path.join(tdst, 'LICENSES.md'))
    html = open(os.path.join(tk, 'index.html'), encoding='utf-8').read()
    menu = '<script src="../../assets/site-menu.js" data-corner="tr" data-dock="#top" defer></script>\n'
    head = ('<meta property="og:title" content="Tokyo Flight">\n'
            '<meta property="og:description" content="Fly a 1954 jet over every surveyed building in Tokyo, in the browser.">\n'
            '<meta property="og:image" content="https://johngresh.org/assets/home/tokyo-hero.webp">\n'
            f'<link rel="icon" href="{ICON}">\n')
    assert '</body>' in html and '<meta charset="utf-8">' in html and '</head>' in html
    sub = html.replace('</head>', head + '</head>', 1).replace('</body>', menu + '</body>', 1)
    write(os.path.join(tdst, 'index.html'), sub)

    phantom(src)

    camp = open(os.path.join(src, 'camp-hollowpine', 'game.html'), encoding='utf-8').read()
    write(os.path.join(ROOT, 'games', 'camp-hollowpine', 'index.html'), page(
        camp, 'Camp Hollowpine',
        'Camp Hollowpine: a summer-camp adventure game by John Gresh. Earn four badges, then go into the Hollow.',
        '../../assets/site-menu.js', dock='#topright'))

    lamp = open(os.path.join(src, 'lamplight-cove', 'game.html'), encoding='utf-8').read()
    write(os.path.join(ROOT, 'games', 'lamplight-cove', 'index.html'), page(
        lamp, 'Lamplight Cove',
        'Lamplight Cove: a cozy lighthouse-island game by John Gresh.',
        '../../assets/site-menu.js', dock='#topright'))

    ocean = os.path.join(src, 'ocean-3d')
    dst = os.path.join(ROOT, 'games', 'descent')
    for d in ('css', 'js', 'vendor', 'icons'):
        shutil.rmtree(os.path.join(dst, d), ignore_errors=True)
        shutil.copytree(os.path.join(ocean, d), os.path.join(dst, d),
                        ignore=shutil.ignore_patterns('preview.html', '__pycache__'))
    html = open(os.path.join(ocean, 'index.html'), encoding='utf-8').read()
    # Descent's HUD is scaled by --ui (0.6 on a phone), so divide to keep a fixed 68 px gap for the site button
    tag = ('<style>#gui .top-r { right: calc(68px / var(--ui, 1)) !important; } #tr { right: 68px !important; }</style>\n'
           '<script src="../../assets/site-menu.js" data-corner="tr" defer></script>\n')
    assert '</body>' in html
    write(os.path.join(dst, 'index.html'), html.replace('</body>', tag + '</body>', 1))


if __name__ == '__main__':
    main()
