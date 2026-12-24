#!/usr/bin/env python3
"""prix.py : les vrais prix du jeu « Remonter le temps », un petit fichier par marché dans src/facade/prix/.

Les cours quotidiens viennent de Yahoo Finance (or, Bitcoin, CAC 40, Apple) et de la Banque centrale européenne (euro/dollar).
Ils servent à la page seule et aux essais : le site, lui, les demande à son serveur (/api/temps). On ne les enregistre pas dans le dépôt.
usage : python3 scripts/prix.py [dossier où garder ce que l'on télécharge]"""
import csv, datetime as d, io, json, os, sys, time, urllib.parse, urllib.request, zipfile
ICI = os.path.dirname(os.path.abspath(__file__)); OU = os.path.join(ICI, '../src/facade/prix'); BRUT = sys.argv[1] if len(sys.argv) > 1 else None
# symbole, premier jour, unités : [à partir de quel prix, plus petite unité gardée]
M = {'or': ('GC=F', '2006-01-01', [(0, .1)]), 'btc': ('BTC-USD', '2014-09-17', [(0, .1), (3000, 1)]), 'cac': ('^FCHI', '2006-01-01', [(0, .1)]), 'aapl': ('AAPL', '2006-01-01', [(0, .001), (30, .01)]), 'eurusd': ('BCE', '2006-01-01', [(0, .0001)])}
JOUR = d.timedelta(days=1); utc = d.timezone.utc

def telecharger(nom, url):
    f = BRUT and os.path.join(BRUT, nom)
    if f and os.path.exists(f): return open(f, 'rb').read()
    t = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=60).read()
    if f: os.makedirs(BRUT, exist_ok=True); open(f, 'wb').write(t)
    return t

def lignes(k):
    s, debut, _ = M[k]; de = d.date.fromisoformat(debut); auj = d.datetime.now(utc).date(); l = []
    if s == 'BCE':
        z = zipfile.ZipFile(io.BytesIO(telecharger('hist.zip', 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.zip'))); t = list(csv.reader(io.TextIOWrapper(z.open(z.namelist()[0]), 'utf8'))); j = t[0].index('USD')
        for x in t[1:]:
            if x[j] not in ('', 'N/A') and de <= d.date.fromisoformat(x[0]) < auj: v = float(x[j]); l.append((d.date.fromisoformat(x[0]), v, v, v, v))
        l.sort(); return [(j, l[i - 1][4] if i else c, max(c, l[i - 1][4] if i else c), min(c, l[i - 1][4] if i else c), c) for i, (j, _, _, _, c) in enumerate(l)]
    u = 'https://query1.finance.yahoo.com/v8/finance/chart/%s?period1=%d&period2=%d&interval=1d' % (urllib.parse.quote(s), time.mktime(de.timetuple()), time.time())
    r = json.loads(telecharger(k + '.json', u))['chart']['result'][0]; q = r['indicators']['quote'][0]
    for i, t in enumerate(r['timestamp']):
        o, h, b, c = (q[x][i] for x in ('open', 'high', 'low', 'close')); j = d.datetime.fromtimestamp(t, utc).date()
        if None in (o, h, b, c) or min(o, h, b, c) <= 0 or j < de or j >= auj: continue
        l.append((j, o, max(h, o, c), min(b, o, c), c)) # le cours de clôture de l'or est fixé à part : il tombe parfois hors de la bougie
    return l

# Une écriture serrée : 45 signes pour finir un nombre, 45 pour dire qu'il continue.
SIGNES = ''.join(chr(i) for i in range(35, 127) if chr(i) not in "'\\")
assert len(SIGNES) == 90
def nombre(v):
    s = ''
    while v >= 45: s += SIGNES[45 + v % 45]; v //= 45
    return s + SIGNES[v]
zig = lambda v: v * 2 if v >= 0 else -v * 2 - 1
def ecrire(k):
    l = lignes(k); unites = M[k][2]; tous = k == 'btc'; trous = []; texte = ''; avant = None; ech = []; u = None; jour = l[0][0]
    for i, (j, o, h, b, c) in enumerate(l):
        # les jours où l'on s'attendait à un prix et où il n'y en a pas : les fériés
        while jour < j:
            if tous or jour.weekday() < 5: trous.append((jour - l[0][0]).days)
            jour += JOUR
        jour = j + JOUR; n = next(v for p, v in reversed(unites) if c >= p) if u is None else u
        for p, v in unites:
            if c >= p and v > (u or 0): n = v
        if n != u: u = n; ech.append([i, u]); avant = round((l[i - 1][4] if i else 0) / u)
        O, H, B, C = (round(x / u) for x in (o, h, b, c)); H = max(H, O, C); B = min(B, O, C)
        texte += nombre(zig(C - avant)) + nombre(zig(O - avant)) + nombre(H - max(O, C)) + nombre(min(O, C) - B); avant = C
    os.makedirs(OU, exist_ok=True); f = os.path.join(OU, k + '.js')
    ecart = [trous[0]] + [b - a for a, b in zip(trous, trous[1:])] if trous else []
    open(f, 'w', encoding='ascii').write("// fait par prix.py : %d jours, du %s au %s\nexport default { de: '%s', tous: %d, trous: %s, ech: %s, p: '%s' };\n" % (len(l), l[0][0], l[-1][0], l[0][0], tous, json.dumps(ecart, separators=(',', ':')), json.dumps(ech, separators=(',', ':')), texte))
    json.dump([[str(x[0]), *x[1:]] for x in l], open(os.path.join(BRUT, k + '.lu.json'), 'w')) if BRUT else None
    return k, len(l), str(l[0][0]), str(l[-1][0]), os.path.getsize(f)
if __name__ == '__main__':
    for k in M: print(*ecrire(k))
