# ARENA

Quiz e simulazioni d'esame per Infermieristica. Una sola versione per PC, iPad, iPhone e Android.

- **Sito:** https://bosanto87.github.io/ARENA-iPad-Pro/
- **Ramo pubblicato:** `arena-ipad-v15`

## Aggiornare

1. Modificare i file.
2. Aumentare il numero di versione: `?v=` in `index.html` e `V` in `sw.js` (devono coincidere).
3. Caricare le modifiche su `arena-ipad-v15`. GitHub esegue le prove e, solo se passano, pubblica il sito.

## Aggiungere domande

1. Mettere il file JSON in `database_domande/` e aggiungerne il nome a `indice.json` e all'elenco in `sw.js`.
2. Assegnare le domande ai capitoli in `capitoli.json`, se la materia li usa.
3. Collegare le domande al paragrafo della dispensa in `dispense.json`: `"ID": "paragrafo@pagina"`, con gli eventuali collegati dopo una virgola.
4. Non cambiare ID e nomi dei file già pubblicati: i progressi sono legati a quelli.

## Prove sul computer

```
python3 prove/dati.py
cd prove && npm ci && npm test
```

## Installazione

- **iPad e iPhone:** aprire il sito in Safari, poi **Condividi → Aggiungi alla schermata Home**.
- **Android:** aprire il sito in Chrome, poi **menu → Aggiungi a schermata Home**.
- **PC:** usare il sito, oppure `Avvia ARENA.bat` nella cartella del progetto (serve Python).

Ogni dispositivo tiene i propri progressi. Per unirli: **Statistiche → Unisci progressi**.

## Gesti sul touch

- Scorrere a sinistra o a destra: domanda successiva o precedente.
- Doppio tocco sul testo della domanda: la segna.
- Tenere premuta una risposta: «Tiravo a indovinare», se è attivo il livello di sicurezza.

## Aggiornamento dell'icona

Dopo un cambio di icona, iOS tiene quella vecchia sulla schermata Home. Non rimuovere l'app per aggiornarla:
con l'app si cancellano anche i progressi. Prima usare **Statistiche → Esporta**.

## Icone

Le icone vengono da Phosphor (licenza MIT) e stanno in `icone.css`, file generato. Per usarne una nuova:

1. Scegliere il nome su phosphoricons.com e scriverlo nel codice: `<svg class="ic ic-nome" …>` oppure `_si('nome', 16)`.
2. Rigenerare il file:

```
npm i @phosphor-icons/core --prefix /tmp/ph
node strumenti/icone.mjs /tmp/ph
```

## Crediti e licenze

- Font: `fonts/CREDITI_FONT.md`
- Icone: `icone/CREDITI_ICONE.md`
