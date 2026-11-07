"""Erzeugt src/admin/config.yml neu aus den JSON-Dateien. Bestehende Beschriftungen und Hinweise
bleiben erhalten, neue Felder bekommen eine lesbare Beschriftung. Regel: nach jeder neuen Datenstruktur ausführen."""
import yaml, json, re, sys, os
os.chdir(sys.argv[1])
alt = yaml.safe_load(open('src/admin/config.yml'))
LBL = {}
def sammle(fields, pfad):
    for f in fields or []:
        p = pfad + '/' + f['name']; LBL[p] = f
        sammle(f.get('fields'), p)
        if isinstance(f.get('field'), dict): sammle([f['field']], p)
for col in alt['collections']:
    for fl in col.get('files', []): sammle(fl.get('fields'), fl['file'])
NEU = {  # Beschriftungen für neue Felder
 'fotoSchnitt':('Foto angeschnitten','Erscheint beim Drüberfahren oder Antippen.'),'fotoOffen':('Foto offen / ausgepackt',None),'fotoVariante':('Weiteres Foto (Variante)',None),
 'beiname':('Beiname (z. B. Winterwunder I)',None),'groessenText':('Größen, Text auf der Karte',None),'tortenGroesseKurz':('Größen kurz',None),
 'preise':('Preise',None),'zusatz':('Zusatz (z. B. ∅ 12 cm)',None),'sorten':('Sorten',None),'varianten':('Sorten im Fenster',None),'menge':('Menge',None),'id':('Kennung (nicht ändern)',None),
 'druck':('Essbarer Fotodruck (Hervorhebung)',None),'an':('Anzeigen',None),'kicker':('Kleine Dachzeile',None),'punkte':('Aufzählung',None),'preisZusatz':('Zusatz zum Preis',None),'hinweis':('Hinweis',None),
 'kekse':('Kekssorten',None),'kekseAllergene':('Allergene Weihnachtsbäckerei',None),'keksdoseTitel':('Kekse bestellen: Überschrift',None),'keksdoseText':('Kekse bestellen: Text',None),'sortenTitel':('Kekssorten: Überschrift',None),'sortenText':('Kekssorten: Text',None),
 'highlightTitel':('Hervorhebung: Überschrift',None),'highlightText':('Hervorhebung: Text',None),'dazuHinweis':('Hinweis unter „Dazu“',None),'zweitesFoto':('Bezeichnung zweites Foto',None),'kurz':('Kurzname',None),
 'ballett':('Ballett-Abschnitt',None),'zitat':('Zitat',None),'galerieTitel':('Galerie-Ausschnitt: Überschrift',None),'galerieText':('Galerie-Ausschnitt: Text',None),'galerieAuswahl':('Galerie-Ausschnitt: Bildnummern','z. B. 09-geburtstag'),
 'keksSchritt':('Keksdose: Gramm pro Klick',None),'keksHinweisSorten':('Keksdose: Hinweis zum Preis',None),'verpackungen':('Verpackungen zur Auswahl',None),'sortenwahl':('Sorten zur Auswahl',None),'nurOhneWeihnachten':('Nur außerhalb der Weihnachtszeit',None),
 'bilder':('Bilder',None),'datei':('Foto',None),'kat':('Kategorie (Kennung)',None),'alt':('Bildbeschreibung',None),'anlass':('Anlass für die Anfrage',None),'kategorien':('Kategorien',None),
 'ctaTitel':('Aufruf: Dachzeile',None),'ctaText':('Aufruf: Text',None),'betreffe':('Betreffe zur Auswahl',None),'anfrageHinweis':('Hinweis auf die Anfrage',None),'instagram':('Instagram-Link',None),
 'dankeTitel':('Danke-Seite: Überschrift',None),'dankeText':('Danke-Seite: Text',None),'foto':('Foto',None),'fotoAlt':('Was ist auf dem Foto zu sehen?',None)}
def label(k):
    if k in NEU: return NEU[k]
    s = re.sub(r'([a-z])([A-Z])', r'\1 \2', k); return (s[:1].upper() + s[1:], None)
def feld(k, v, pfad, items=None):
    p = pfad + '/' + k; o = LBL.get(p, {})
    lb, hint = label(k)
    f = {'name': k, 'label': o.get('label', lb)}
    h = o.get('hint', hint)
    if isinstance(v, bool): f['widget'] = 'boolean'
    elif isinstance(v, (int, float)): f['widget'] = 'number'; f['value_type'] = 'float' if isinstance(v, float) or any(isinstance(x, float) for x in (items or [])) else 'int'
    elif isinstance(v, str):
        if v.startswith('/assets/img') or k in ('foto','bild','fotoSchnitt','fotoOffen','datei','heroFoto','schlussFoto','ueberFoto','neuFoto','wunschFoto','fotoVariante'): f['widget'] = 'image'
        elif len(v) > 90 or k in ('text','antwort','intro','heroText'): f['widget'] = 'text'
        else: f['widget'] = 'string'
        if '<br>' in v: h = h or 'Zeilenumbruch mit <br>'
    elif isinstance(v, list):
        f['widget'] = 'list'
        if v and all(isinstance(x, dict) for x in v):
            keys = []
            for x in v:
                for kk in x:
                    if kk not in keys: keys.append(kk)
            sub = []
            for kk in keys:
                vals = [x[kk] for x in v if kk in x]
                v0 = [y for l in vals if isinstance(l, list) for y in l] if isinstance(vals[0], list) else (vals[0] if not isinstance(vals[0], dict) else {kk2: vv2 for dd in vals for kk2, vv2 in dd.items()})
                sf = feld(kk, v0, p, vals)
                if any(kk not in x for x in v) or vals[0] in ('', None): sf['required'] = False
                sub.append(sf)
            f['fields'] = sub
            if 'name' in keys: f['summary'] = '{{fields.name}}'
            elif 'titel' in keys: f['summary'] = '{{fields.titel}}'
        elif v and all(isinstance(x, (int, float)) for x in v): f['field'] = {'name': 'wert', 'label': 'Wert', 'widget': 'number', 'value_type': 'int'}
        else: f['field'] = {'name': 'wert', 'label': 'Eintrag', 'widget': 'string'}
    elif isinstance(v, dict):
        f['widget'] = 'object'; f['fields'] = [feld(kk, vv, p) for kk, vv in v.items()]
        f['collapsed'] = True
    else: f['widget'] = 'string'
    if v in ('', None) and f.get('widget') in ('string','text','image'): f['required'] = False
    if h: f['hint'] = h
    return f
DATEIEN = [('startseite','Startseite','src/_data/startseite.json'),('termine','Termine','src/_data/termine.json'),('sortiment','Sortiment und Preise','src/_data/sortiment.json'),
 ('galerie','Galerie','src/_data/galerie.json'),('ueberMich','Über mich','src/_data/ueberMich.json'),('bewertungen','Bewertungen','src/_data/bewertungen.json'),
 ('kontaktseite','Kontakt-Seite','src/_data/kontakt.json'),('anfrage','Anfrage-Formular','src/_data/anfrage.json'),('kontakt','Kontaktdaten','src/_data/site.json')]
altcol = {c['name']: c for c in alt['collections']}
cols = [altcol['aktuelles']]
for name, lab, datei in DATEIEN:
    d = json.load(open(datei)); a = altcol.get(name, {})
    afile = (a.get('files') or [{}])[0]
    cols.append({'name': name, 'label': a.get('label', lab), **({'description': a['description']} if a.get('description') else {}),
                 'files': [{'name': afile.get('name', name + 'Datei'), 'label': afile.get('label', lab), 'file': datei, 'fields': [feld(k, v, datei) for k, v in d.items()]}]})
cols[[c['name'] for c in cols].index('galerie')]['description'] = 'Fotos der Galerie mit Kategorie. Neues Foto: unten bei „Bilder“ hinzufügen, Kategorie-Kennung wie bei den anderen eintragen (geburtstag, taufe, feste, anschnitt).'
alt['collections'] = cols
kopf = open('src/admin/config.yml').read().split('backend:')[0].replace('21.09.2026', '04.11.2026')
open('src/admin/config.yml', 'w').write(kopf + yaml.safe_dump({k: alt[k] for k in alt}, allow_unicode=True, sort_keys=False, width=200))
# Kontrolle: jedes Feld jeder Datei ist abgedeckt
def check(d, fields, pf):
    names = {f['name']: f for f in fields}
    for k, v in d.items():
        assert k in names, pf + '/' + k
        f = names[k]
        if isinstance(v, dict): check(v, f['fields'], pf + '/' + k)
        if isinstance(v, list) and v and isinstance(v[0], dict):
            for x in v: check(x, f['fields'], pf + '/' + k)
for c in cols[1:]:
    fl = c['files'][0]; check(json.load(open(fl['file'])), fl['fields'], fl['file'])
print('ok', len(cols), 'Sammlungen')
# Feldbeschreibung auch für das eigene Redaktions-Portal unter /redaktion/
json.dump({c['name']: c for c in cols}, open('src/redaktion/schema.json', 'w'), ensure_ascii=False, indent=1)
print('schema.json für /redaktion/ geschrieben')
