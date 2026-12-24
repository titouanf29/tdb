#!/usr/bin/env python3
"""construire.py : dist/index.html, app.js et commun.js (la page d'arrivée), espace.js (le site une fois entré), trois.js (la 3D), dist/test.html (comme dans le visualiseur)."""
import base64, glob, gzip, json, os, re, shutil, subprocess, sys
os.makedirs('dist', exist_ok=True)
lire = lambda f: open(f, encoding='utf8').read()
serrer = lambda t: subprocess.run(['npx', 'esbuild', '--loader=css', '--minify'], input=t, capture_output=True, text=True, check=True).stdout.strip()
def esbuild(*a):
    r = subprocess.run(['npx', 'esbuild', *a, '--bundle', '--minify', '--format=esm', '--target=es2020', '--legal-comments=none'], capture_output=True, text=True)
    if r.returncode: sys.exit(r.stderr)
# Les tailles suivent le réglage du lecteur : 16px s'écrit 1rem. Au réglage normal, rien ne change d'un pixel.
# Les petits textes grandissent en plein, les grands titres un peu moins, les chiffres d'un graphique encore moins : tout tient à l'écran.
# Là où la place est comptée, « 14px/*part .2*/ » ne prend qu'un cinquième de la hausse. Le téléphone dessiné de la présentation, lui, garde ses tailles.
DESSINE = r'\.(ecran|vue|[ehmljsf]-[a-z]+|cadran-fond|montant|geant|zero-geant|ticket|pile|cotes|phrases|bulle|coches|defi|definition|manches)\b'
def souple(css, sauf=None):
    n = lambda v: ('%.5f' % v).rstrip('0').rstrip('.')
    def mesure(t, part):
        s = [float(x) for x in re.findall(r'([\d.]+)px', t)]; haut = min(s[-1], 20)
        if t.startswith('clamp'): return f'calc({t} - {n(haut * part)}px + {n(haut * part / 16)}rem)'
        if part == 1 and s[0] <= 20: return n(s[0] / 16) + 'rem'
        return f'calc({n(s[0] - haut * part)}px + {n(haut * part / 16)}rem)'
    def regle(m):
        ou = m.group(1).strip()
        if sauf and re.search(sauf, ou): return m.group(0)
        part = .45 if re.search(r'\btext$', ou) else .2 if re.search(r'\.jeton(\.\w+)?$', ou) else 1
        return m.group(1) + '{' + re.sub(r'(font-size:|font:(?:\d{3} )?)(clamp\((?:[^()]|\([^()]*\))*px\)|[\d.]+px)(?:/\*part ([\d.]+)\*/)?', lambda x: x.group(1) + mesure(x.group(2), float(x.group(3)) if x.group(3) else part), m.group(2)) + '}'
    return re.sub(r'([^{}]+)\{([^{}]*)\}', regle, css)
# Un survol n'existe qu'avec une souris. Au doigt, il resterait allumé sur le bouton qu'on vient de toucher : on le réserve à qui peut survoler.
def survol(css):
    def morceaux(s): # les virgules du premier niveau, pas celles d'un :is(…)
        l, n, k = [], 0, 0
        for i, c in enumerate(s):
            if c in '([': n += 1
            elif c in ')]': n -= 1
            elif c == ',' and not n: l.append(s[k:i]); k = i + 1
        return l + [s[k:]]
    def regle(m):
        ou, corps = m.groups()
        if ':hover' not in ou or ou[0] == '@': return m.group(0)
        l = morceaux(ou); sans, avec = [x for x in l if ':hover' not in x], [x for x in l if ':hover' in x]
        return (','.join(sans) + '{' + corps + '}' if sans else '') + '@media (hover:hover){' + ','.join(avec) + '{' + corps + '}}'
    return re.sub(r'([^{};]+)\{([^{}]*)\}', regle, css)
# le style de l'espace voyage avec lui
open('src/espace/_style.js', 'w', encoding='utf8').write('// fait par construire.py\nexport default ' + json.dumps(survol(serrer(souple(lire('src/espace.css') + lire('src/espace-petit.css') + lire('src/espace-strategie.css') + lire('src/espace-rythme.css') + lire('src/espace-seance.css') + lire('src/espace-presse.css') + lire('src/espace-visite.css') + lire('src/espace-temps.css') + lire('src/espace-simple.css') + lire('src/espace-serre.css')))), ensure_ascii=False) + ';\n')
# les vrais prix du jeu : un fichier par marché, chargé seulement quand on y joue
PRIX = ('or', 'btc', 'cac', 'aapl', 'eurusd')
if not all(os.path.exists(f'src/prix/{p}.js') for p in PRIX): sys.exit('Les prix du jeu manquent. Lancez d’abord : python3 prix.py')
for p in PRIX: shutil.copy(f'src/prix/{p}.js', f'dist/prix-{p}.js')
# la page d'arrivée et l'espace se partagent commun.js ; la 3D est à part, chargée ensuite et seulement si l'appareil suit
esbuild('src/app.js', 'src/espace.js', '--splitting', '--outdir=dist', '--entry-names=[name]', '--chunk-names=commun', '--external:./trois.js', '--external:./prix-*')
esbuild('src/trois.js', '--outfile=dist/trois.js')
for f in glob.glob('img/*.webp'): shutil.copy(f, 'dist/')
css = survol(serrer(souple(lire('src/style.css'), DESSINE)))
# les polices ferment la page : sur une petite connexion, le texte s'affiche sans les attendre
polices = ''.join('@font-face{font-family:"%s";font-style:normal;font-weight:300 %s;font-display:swap;src:url(data:font/woff2;base64,%s) format("woff2")}' % (n, g, base64.b64encode(open('src/polices/' + f + '.woff2', 'rb').read()).decode()) for f, n, g in (('titre', 'Red Hat Display', 900), ('texte', 'Red Hat Text', 700)))
page = lire('src/page.html').replace('/*STYLE*/', css)
FN, NB = '\u202f', '\u00a0'
def texte(t):
    t = re.sub(r"(?<=[\w»)’'%€]) ?([?!;:%])(?=[\s<]|$)", lambda m: FN + m.group(1), t)
    t = re.sub(r'«\s*', '«' + NB, t); t = re.sub(r'\s*»', NB + '»', t)
    t = re.sub(r'(?<=\d) (?=\d{3}(?!\d))', FN, t); t = re.sub(r'(?<=\d)\s?€', NB + '€', t)
    t = re.sub(r'\b(\d{1,2}) h (\d{2})\b', r'\1' + NB + 'h' + NB + r'\2', t)
    return re.sub(r"(?<=\w)'(?=\w)", '’', t)
blocs = re.split(r'(<style.*?</style>|<script.*?</script>|<svg.*?</svg>)', page, flags=re.S)
for i in range(0, len(blocs), 2):
    m = re.split(r'(<[^>]*>)', blocs[i])
    for j in range(0, len(m), 2): m[j] = texte(m[j])
    blocs[i] = ''.join(m)
page = ''.join(blocs).replace('/*POLICES*/', polices); assert polices in page
open('dist/index.html', 'w', encoding='utf8').write(page)
open('dist/test.html', 'w', encoding='utf8').write('<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style></head><body>' + page + '</body></html>')
z = lambda t: len(gzip.compress(t if isinstance(t, bytes) else t.encode()))
print('ok', {f: (os.path.getsize('dist/' + f), z(open('dist/' + f, 'rb').read())) for f in ('index.html', 'app.js', 'commun.js', 'espace.js', 'trois.js')}, 'avant les polices', z(page.split('@font-face')[0]))
if '--objet' in sys.argv:
    esbuild('src/objet.js', '--outfile=dist/objet.js')
    open('dist/objet.html', 'w').write('<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#0F5A60}canvas{display:inline-block;margin:2px}</style><div id="vues"></div><script type="module" src="objet.js"></script>')
