"""Controlla i file di dati di ARENA prima della pubblicazione."""
import json
import re
from pathlib import Path

app = Path(__file__).resolve().parent.parent
folder = app / "database_domande"
FIELDS = {"id_domanda", "materia", "testo_domanda", "opzioni", "risposta_esatta", "spiegazione_esatta",
          "spiegazione_integrativa", "suggerimenti_trucchi", "argomento_approfondimento"}

index = json.loads((folder / "indice.json").read_text(encoding="utf-8"))
on_disk = {p.name for p in folder.glob("*.json")} - {"indice.json"}
assert set(index) == on_disk, f"indice.json e cartella non coincidono: {set(index) ^ on_disk}"

ids, texts = {}, {}
for name in index:
    questions = json.loads((folder / name).read_text(encoding="utf-8"))
    for q in questions:
        where = f"{name}, domanda {q.get('id_domanda')}"
        assert FIELDS <= q.keys(), f"Campi mancanti in {where}: {FIELDS - q.keys()}"
        key = (q["materia"], str(q["id_domanda"]))
        assert key not in ids, f"ID duplicato: {where}"
        ids[key] = where
        text = (q["materia"], re.sub(r"\W+", "", q["testo_domanda"].lower()))
        assert text not in texts, f"Testo ripetuto: {where} e {texts[text]}"
        texts[text] = where
        assert 4 <= len(q["opzioni"]) <= 5, f"Numero di opzioni non valido: {where}"
        assert q["opzioni"].count(q["risposta_esatta"]) == 1, f"Risposta esatta non valida: {where}"
    print(f"{name}: {len(questions)} domande")

chapters = json.loads((app / "capitoli.json").read_text(encoding="utf-8"))
for subject, items in chapters.items():
    used = set()
    for item in items:
        for part in item["domande"].split(","):
            first, _, last = part.strip().partition("-")
            for n in range(int(first), int(last or first) + 1):
                assert (subject, str(n)) in ids, f"{subject}: la domanda {n} dei capitoli non esiste"
                assert n not in used, f"{subject}: la domanda {n} sta in due capitoli"
                used.add(n)
    missing = {i for s, i in ids if s == subject} - {str(n) for n in used}
    assert not missing, f"{subject}: domande senza capitolo {sorted(missing, key=int)}"
    print(f"{subject}: {len(items)} gruppi, {len(used)} domande")

# Ogni domanda rimanda a un paragrafo della dispensa, nel suo stesso capitolo e alla pagina giusta
order = lambda n: tuple(map(int, n.split(".")))
def numbers(text):
    out = set()
    for part in filter(None, (p.strip() for p in text.split(","))):
        first, _, last = part.partition("-")
        out |= {str(n) for n in range(int(first), int(last or first) + 1)}
    return out
handouts = json.loads((app / "dispense.json").read_text(encoding="utf-8"))
for subject, h in handouts.items():
    pars, refs, absent = h["paragrafi"], h["domande"], numbers(h["assenti"])
    known = {i for s, i in ids if s == subject}
    assert not refs.keys() & absent and refs.keys() | absent == known, \
        f"{subject}: domande senza paragrafo o inesistenti {sorted((refs.keys() | absent) ^ known, key=int)}"
    assert numbers(h["affini"]) <= refs.keys()
    chapter = {n: str(c["numero"]) for c in chapters.get(subject, []) for n in numbers(c["domande"])}
    names = sorted(pars, key=order)
    following = dict(zip(names, names[1:]))
    for i, text in refs.items():
        for k, ref in enumerate(text.split(", ")):
            par, _, page_no = ref.partition("@")
            assert par in pars, f"{subject}, domanda {i}: il paragrafo {par} non esiste"
            first = pars[par][1]
            nxt = following.get(par)
            last = pars[nxt][1] if nxt else first + 4
            assert first <= int(page_no) <= last, f"{subject}, domanda {i}: pagina {page_no} fuori dal paragrafo {par}"
            if k == 0 and i in chapter:
                assert par.split(".")[0] == chapter[i], f"{subject}, domanda {i}: paragrafo {par}, ma capitolo {chapter[i]}"
    print(f"{subject}: {len(refs)} domande collegate a {len(pars)} paragrafi, {len(absent)} non trattate nelle dispense")

page = (app / "index.html").read_text(encoding="utf-8")
worker = (app / "sw.js").read_text(encoding="utf-8")
versions = set(re.findall(r"\?v=(\d+)", page)) | set(re.findall(r"const V = '(\d+)'", worker))
assert len(versions) == 1, f"Versioni diverse tra index.html e sw.js: {sorted(versions)}"
for script in re.findall(r'src="(js/[\w-]+\.js)', page):
    assert (app / script).exists(), f"Manca {script}"
    assert f"./{script}" in worker, f"{script} non è tra i file per l'uso senza rete (sw.js)"
for name in ("style.css", "icone.css", "capitoli.json", "dispense.json"):
    assert f"./{name}" in worker, f"{name} non è tra i file per l'uso senza rete (sw.js)"

# Un'icona usata ma assente da icone.css resta un quadratino vuoto: va rigenerata con strumenti/icone.mjs
code = page + "".join(p.read_text(encoding="utf-8") for p in sorted((app / "js").glob("*.js")))
icons = (app / "icone.css").read_text(encoding="utf-8")
used_icons = set(re.findall(r"\bic-([a-z0-9-]+)\b(?!\$)", code))
used_icons |= set(re.findall(r"(?:_si\(|icon: ?|okIcon: ?|emptyState\()'([a-z0-9-]+)'", code))
missing_icons = {n for n in used_icons if f".ic-{n}{{" not in icons}
assert not missing_icons, f"Icone mancanti in icone.css: {sorted(missing_icons)}"
print(f"{len(used_icons)} icone, tutte presenti")

print(f"Versione {versions.pop()}: {len(ids)} domande, tutto in ordine")
