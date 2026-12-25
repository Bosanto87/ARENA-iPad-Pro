# ARENA

Quiz e simulazioni d'esame per Infermieristica. Una sola versione per PC e iPad.

- **Sito:** https://bosanto87.github.io/ARENA-iPad-Pro/
- **Ramo pubblicato:** `arena-ipad-v15`

## Aggiornare

1. Modificare i file.
2. Aumentare il numero di versione: `?v=` in `index.html` e `V` in `sw.js` (devono coincidere).
3. Caricare le modifiche su `arena-ipad-v15`. GitHub esegue le prove e, solo se passano, pubblica il sito.

## Aggiungere domande

1. Mettere il file JSON in `database_domande/` e aggiungerne il nome a `indice.json`.
2. Assegnare le domande ai capitoli in `capitoli.json`, se la materia li usa.
3. Non cambiare ID e nomi dei file già pubblicati: i progressi sono legati a quelli.

## Prove sul computer

```
python3 prove/dati.py
cd prove && npm ci && npm test
```

## Installazione su iPad

Aprire il sito in Safari, poi **Condividi → Aggiungi alla schermata Home**.

Crediti e licenze dei font: `fonts/CREDITI_FONT.md`.
