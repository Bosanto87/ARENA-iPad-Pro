# ARENA iPad Pro — pubblicazione

Repository dedicato alla versione iPad Pro 13" di ARENA.

## Caricamento iniziale

Caricare nella radice di questa branch il file:

`ARENA_IPAD_PRO_13_M5_v15.zip`

Il file deve essere il pacchetto completo v15 fornito insieme alle istruzioni. Non caricare la cartella estratta e non rinominare lo ZIP.

Dopo il commit, GitHub Actions estrae il progetto, prepara i file web e pubblica il sito su GitHub Pages.

## Pubblicazione

- Branch: `arena-ipad-v15`
- Workflow: `.github/workflows/pages.yml`
- Destinazione: GitHub Pages
- URL previsto: `https://bosanto87.github.io/ARENA-iPad-Pro/`

Dopo il primo caricamento, controllare la scheda **Actions** e attendere che il workflow "Pubblica ARENA su GitHub Pages" termini con esito verde. Se GitHub chiede di configurare Pages, scegliere **Settings → Pages → Source: GitHub Actions**.

## Installazione su iPad

Aprire l'indirizzo HTTPS in Safari su iPad, quindi usare **Condividi → Aggiungi alla schermata Home**. L'installazione e il funzionamento offline vanno poi collaudati sul dispositivo reale.
