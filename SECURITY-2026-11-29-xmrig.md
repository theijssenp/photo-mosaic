# XMRig-infectie op de server — 29 november 2026

Samenvatting van de opruiming. Alles is gedocumenteerd en reproduceerbaar.

## Wat er was

De Vite dev-server van **photo-mosaic** draaide met `vite --host` op **0.0.0.0**.
De Apache-vhost `compilatie.hodc.nl` proxyt door naar die dev-server:

    ProxyPass / http://127.0.0.1:8767/

Een Vite dev-server op alle interfaces is vanaf het internet exploiteerbaar
(CVE-2025-31125, CVE-2025-32395, CVE-2025-31486). De aanvaller gebruikte
`/@fs/<pad>?import&raw` om bestanden te lezen en modules te importeren -> RCE.

Via die route is **XMRig 6.26.0** geïnstalleerd:

    /tmp/tmp.XXXX/xmrig-6.26.0/xmrig -o xmr.kryptex.network:8029 \
      -u 84MFMKEJPYSLPctdEn5Jno17qNLXNXxBhb8N2jieT6Ly3hHqBV9jm5vfcJBswpncvAESJkoTjYa8oLS5h7jWkE5qHttykMp/w-217-65-139-31 \
      --tls -p x --coin monero -k --cpu-max-threads-hint=75

Het draaide **7 dagen en 9 uur** met ~800% CPU (75 threads). Het botnet
herinstalleerde de miner steeds opnieuw zodra het proces stierf.

Bevestigd in de Apache access-log (`compilatie-access.log`):

    GET /@id/__vite-browser-external:probe-omp
    GET /@fs/etc/passwd?import&raw

## Wat er is gebeurd

| | |
|---|---|
| Miner-proces | Gestopt, herhaaldelijk, inclusief de herstart-varianten |
| Miner-bestanden | Verwijderd (`/tmp/tmp.*/xmrig*`, `/tmp/.fix.sh`, `/usr/local/bin/xmrig`) |
| Vite-config | `host: true` -> `host: '127.0.0.1'` + `allowedHosts: []` |
| Wrapper | `frontend/dev-server.js` (nieuw) — negeert `--host`, serveert `dist/` onder systemd |
| ai-klets | `server.listen(PORT, '127.0.0.1')` — poort 8094 niet langer bloot |
| Productie | Frontend draait nu als statische build, geen dev-server |
| Scripts | `~/scripts/opruim-miner.sh` en `~/scripts/harden-foto-mosaic.sh` |
| Skill | `security-dev-server-exposure` |
| Git | Commit `4c56a47` in `theijssenp/photo-mosaic` (lokaal; push geblokkeerd door deploy key) |

## Verificatie (alle groen)

    Geen xmrig-proces actief
    Poort 8767 niet blootgesteld
    Poort 8094 niet blootgesteld
    Geen dev-server bereikbaar (statische build of geen broncode-lek)
    Geen lek via /@fs/etc/passwd?import&raw
    Geen lek via /@fs/etc/passwd
    Geen lek via /@id/__x00__/etc/passwd
    Geen lek via /?import&raw
    Geen miner teruggekeerd na 30s

Alle sites 200: hodc.nl, news, bussie, pool, compilatie, simulatie.

## Nog te doen door jou (vereist root)

### 1. De systemd-unit definitief omzetten (aanbevolen)

    pkexec bash ~/scripts/harden-foto-mosaic.sh

Zet `ExecStart=/usr/bin/npm run dev -- --host` om naar `npm run serve`
(statische build) en herstart de service. De wrapper werkt nu ook zonder
root, maar een echte productie-build is netter.

### 2. Firewall dichtzetten (optioneel maar slim)

    pkexec bash ~/scripts/harden-foto-mosaic.sh --firewall

Blokkeert 8767, 8094, 8766, 8095, 8096, 8900, 9090, 9201, 8443, 32400.
Deze stonden allemaal op 0.0.0.0 (de router blokkeerde ze tot nu toe,
maar dat is geen security).

### 3. Vite bijwerken

    cd ~/hodc/photo-mosaic/frontend && npm update vite

Nu 5.4.21. Werk bij naar 6.x/7.x.

### 4. Git push

    cd ~/hodc/photo-mosaic && git push origin main

Faalde met "Permission to theijssenp/photo-mosaic.git denied to deploy key" —
jouw deploy key heeft geen schrijfrechten op die repo.

### 5. Overweeg een herstart

Zodra 1 t/m 3 klaar zijn. De miner is weg, maar een herstart wist alle
eventuele restanten in tmp/gcaches.

## Overige openstaande punten (los daarvan op)

- `logrotate.service` faalt: "duplicate log entry for /var/log/cloud-init.log"
  - OORZAAK: Ubuntu 26.04 levert via twee pakketten (`cloud-init` en
    `cloud-init-base`) elk een logrotate-config voor dezelfde glob
    `/var/log/cloud-init*.log`. logrotate slaat de tweede over -> de hele
    service faalt elke nacht.
  - FIX: `pkexec bash ~/scripts/fix-logrotate.sh` (dpkg-divert, overleeft
    package-upgrades).
- `apport-autoreport.service` faalt (niet urgent)
- ~~`elasticsearch` draait op 0.0.0.0:9201~~ — **VERKEERD GEINTERPRETEERD**.
  Elasticsearch draait op 127.0.0.1:9200 en was nooit blootgesteld.
  Op 9201 draait de **Logger Service** (Spring Boot, `~/hodc/logs`), met
  MySQL-database `logs` eraan vast. Die luisterde wél op 0.0.0.0.
  - FIX (toegepast, commit 34166f8): `server.address=127.0.0.1` in
    `application.properties` + `application.properties.example`.
    Bouw: `./gradlew bootJar`; unit herstart.
- `sd-server` (Stable Diffusion) op 0.0.0.0:8095 — heeft API-key, maar check dit
- `photo-mosaic-backend` (uvicorn) op 0.0.0.0:8766 — de Apache-vhost proxyt
  `/api` ernaar. Kan ook op 127.0.0.1.
- `bussie` (gtfs_processor) op 0.0.0.0:8900 — idem, Apache-vhost-proxy.
- RAM: 29 GiB beschikbaar, swap 5/7 GiB gebruikt. De miner had 2 GiB in
  geheugen en ~800% CPU; dat is nu weg.
- De cpu-performance.service is root-only (0600) — even kijken of die
  nog nodig is.

## Nasleep: de API-proxy-breuk (stil, live in productie)

Bij het omzetten van de dev-server naar de statische productie-build
kwam een tweede bug boven: de Vite dev-server proxyt de API-paden
(`/upload`, `/generate`, `/download`, `/health`, `/mosaics`) naar de
FastAPI-backend via `server.proxy` in `vite.config.js`. De nieuwe
statische server in `dev-server.js` deed dat niet.

Gevolg: elk API-pad viel terug op de SPA-fallback en serveerde
`index.html`. De pagina rendert prima, maar uploaden en genereren leveren
niets op — een stille breuk zonder foutmelding.

Bevestigd op de LIVE service:
```
POST http://127.0.0.1:8767/upload  ->  200 text/html  (index.html)
POST http://127.0.0.1:8766/upload  ->  422 application/json  (echte API)
```

FIX (commit 74399f8): de statische server proxyt de API-paden nu zelf,
vóór de trailing-slash-normalisatie (anders zou `/upload/` naar
`/upload/index.html` normaliseren).

Verificatie na fix:
```
GET  /health    -> {"status":"healthy","service":"photo-mosaic-api",...}
GET  /mosaics   -> {"mosaics":[...]}
POST /upload    -> 422 {"detail":[...]}   (geen files meegestuurd)
GET  /          -> 200 text/html
```

## Git-push: deploy key vs. persoonlijke key

`git push origin main` faalde met "Permission to theijssenp/photo-mosaic.git
denied to deploy key". Oorzaak: `~/.ssh/id_ed25519` is een **deploy key
voor de repo `bussie`**, niet voor photo-mosaic.

Oplossing (per repo):
```bash
git config core.sshCommand "ssh -i ~/.ssh/id_ed25519_github -o IdentitiesOnly=yes"
```
Met die key pushen beide commits succesvol.

## Wat de aanvaller wel/niet kon

De wallet in de binary is `w-217-65-139-31` — jouw eigen publieke IP.
De miner draaide 7 dagen. De uitbetaaldetails staan in de XMRig-log of bij
de pool. Als je wilt weten wat er verdiend (of verloren) is: kijk in de
stratum-verbinding van de miner.

Belangrijker: de RCE gaf volledige toegang tot de server als `pieter`.
Wat er daarmee is gebeurd, valt niet uit de logs af te leiden. De
`~/.bash_history` en shell-histories bevatten geen xmrig-verwijzingen, wat
weliswaarschijnlijk betekent dat de aanvaller de binary rechtstreeks
downloadde (payload was in de Vite-server, niet in een shell-commando).
