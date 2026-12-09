# Runbook

Procédures d'exploitation sur le serveur (Debian 13). `IP_DU_SERVEUR` désigne son adresse sur le réseau local.

Si l'IP est attribuée en DHCP, la **réserver** sur la box (bail statique) : sinon elle peut changer au redémarrage, et avec elle les DSN de GlitchTip.

## Prérequis

Docker Engine avec le plugin Compose (installation officielle : <https://docs.docker.com/engine/install/debian/>). Vérifier :

```bash
docker --version
docker compose version
```

## Première installation

```bash
git clone https://github.com/JulienLach/homelab-ops-agent.git ~/homelab-ops-agent
cd ~/homelab-ops-agent
cp .env.example .env
sed -i "s/^GLITCHTIP_SECRET_KEY=.*/GLITCHTIP_SECRET_KEY=$(openssl rand -hex 32)/" .env
sed -i "s/^GLITCHTIP_DB_PASSWORD=.*/GLITCHTIP_DB_PASSWORD=$(openssl rand -hex 32)/" .env
```

Installer le timer qui publie l'état d'Orca et Hermes, **avant** le premier démarrage : il crée le dossier `host-status/` monté dans le backend, et Compose refuse de démarrer sans lui.

```bash
mkdir -p ~/.config/systemd/user
cp deploy/systemd/homelab-status.* ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now homelab-status.timer
cat host-status/services.json     # doit lister Orca et Hermes en "active"
```

Démarrer la stack :

```bash
docker compose up -d --build
docker compose exec ollama ollama pull qwen3.5:4b-q4_K_M   # ~3,3 Go, une seule fois (stocké dans le volume)
```

Si **ufw** est actif (`sudo ufw status`), autoriser les réseaux Docker à joindre Orca, sinon sa sonde HTTP échoue :

```bash
sudo ufw allow from 172.16.0.0/12 to any port 6768 proto tcp comment 'Docker -> Orca (homelab-ops-agent)'
```

Pour ufw, un conteneur qui appelle l'hôte (`host.docker.internal` = `172.17.0.1`) est une connexion **entrante** venant d'un autre réseau. `172.16.0.0/12` couvre tous les sous-réseaux que Docker crée par défaut : la règle reste valable si Compose recrée son réseau sur un autre sous-réseau. Le LAN n'y gagne aucun accès.

Ouvrir `http://IP_DU_SERVEUR:8080` : les voyants d'Ops Agent et de « Mon homelab » doivent être verts.

## Déployer une nouvelle version

Une fois la CI verte sur GitHub :

```bash
cd ~/homelab-ops-agent
git pull
docker compose up -d --build
```

Compose ne recrée que les conteneurs dont l'image a changé.

## Revenir à la version précédente

```bash
git log --oneline -5              # repérer le commit qui marchait
git checkout <commit>
docker compose up -d --build
git checkout main                 # une fois le correctif poussé
```

## Commandes utiles

| Besoin | Commande |
|---|---|
| État des conteneurs | `docker compose ps` |
| Logs du backend en direct | `docker compose logs -f backend` |
| Santé de la stack | `curl -s localhost:8080/api/health` |
| Modèles téléchargés | `docker compose exec ollama ollama list` |
| Redémarrer un service | `docker compose restart backend` |
| Tout arrêter (garde les modèles) | `docker compose down` |
| État publié pour Orca / Hermes | `cat host-status/services.json` |
| Le timer tourne-t-il ? | `systemctl --user list-timers homelab-status.timer` |

## Problèmes courants

| Symptôme | Cause probable | Action |
|---|---|---|
| Voyant « Modèle : non téléchargé » | Modèle absent du volume | `docker compose exec ollama ollama pull <OLLAMA_MODEL>` |
| Voyant « Ollama : injoignable » | Conteneur arrêté ou en démarrage | `docker compose ps`, puis `docker compose logs ollama` |
| « Backend injoignable » | Backend en erreur au démarrage (souvent une variable d'env invalide) | `docker compose logs backend` : l'erreur Zod indique la variable fautive |
| Réponses très lentes | CPU saturé par le modèle | `docker stats`. Essayer un modèle plus petit via `OLLAMA_MODEL` |
| Erreur 429 | Rate limit atteint (60 requêtes/min, 10/min pour le chat) | Attendre une minute |
| `docker compose up` : « bind source path does not exist: …/host-status » | Timer pas encore installé | Installer le timer (« Première installation »), ou `mkdir -p host-status` |
| « Aucun service : le timer de l'hôte est-il installé ? » | Timer non installé ou pas encore lancé | Voir « Première installation », puis `systemctl --user status homelab-status.timer` |
| Services en état `unknown` | Le timer n'a pas écrit depuis plus de 2 min | `systemctl --user status homelab-status.service` pour voir l'erreur du script |
| « Proxy Docker injoignable » | Conteneur `docker-proxy` arrêté, ou accès au socket refusé | `docker compose logs docker-proxy`. Sur « permission denied », voir la note `--privileged` du [README du proxy](https://github.com/Tecnativa/docker-socket-proxy#usage) |
| Orca : « HTTP injoignable » alors que systemd dit `active` | ufw bloque le trafic conteneur → hôte (timeout de 3 s, `latencyMs` ≈ 3000 dans `/api/homelab`) | Ajouter la règle ufw de « Première installation ». Autre cause possible : Orca n'écoute que sur `127.0.0.1` (`ss -ltn \| grep 6768`), alors mettre `HTTP_CHECKS=` dans `.env` |
| Plus d'accès au serveur (SSH, :8080) | La box lui a donné une autre IP | `ip -br a` sur la machine, puis réserver l'IP sur la box |
| `docker compose` : « GLITCHTIP_SECRET_KEY … à définir dans .env » | `.env` créé avant GlitchTip | Étape 1 de « Suivi d'erreurs : GlitchTip » |
| Aucune erreur n'arrive dans GlitchTip | DSN vide, mauvais hôte, ou front pas reconstruit | Backend : hôte `glitchtip:8000`. Front : `docker compose up -d --build`. Logs : `docker compose logs glitchtip` |
| L'agent invente au lieu d'utiliser les outils | Limite d'un petit modèle | Reformuler (« regarde les conteneurs ») ou essayer un modèle plus gros via `OLLAMA_MODEL`, en refaisant les tests de « Choix techniques » |

## Suivi d'erreurs : GlitchTip

GlitchTip tourne dans la stack. Interface : `http://IP_DU_SERVEUR:8000`.

### Première mise en place

1. Les deux secrets doivent être dans `.env` (fait à la « Première installation »). Sur un `.env` créé avant l'arrivée de GlitchTip, les ajouter une seule fois :
   ```bash
   grep -q '^GLITCHTIP_' .env || sed -n '/^# GlitchTip/,$p' .env.example >> .env
   sed -i "s/^GLITCHTIP_SECRET_KEY=.*/GLITCHTIP_SECRET_KEY=$(openssl rand -hex 32)/" .env
   sed -i "s/^GLITCHTIP_DB_PASSWORD=.*/GLITCHTIP_DB_PASSWORD=$(openssl rand -hex 32)/" .env
   ```
2. `docker compose up -d`, puis ouvrir l'interface. Au premier démarrage, GlitchTip prépare sa base : compter une minute.
3. **Créer son compte** (« Register »). Seul le premier compte peut s'inscrire : les suivants sont refusés.
4. Créer une organisation, puis deux projets : plateforme **Node.js / Express** (`homelab-ops-agent-backend`) et **React** (`homelab-ops-agent-frontend`). Copier leur DSN.
5. Dans `.env` :
   - `VITE_GLITCHTIP_DSN=` le DSN du projet React **tel quel** (le navigateur passe par l'IP du serveur) ;
   - `GLITCHTIP_DSN=` le DSN du projet backend, **en remplaçant `IP_DU_SERVEUR:8000` par `glitchtip:8000`** : le backend passe par le réseau Docker interne.
6. `docker compose up -d --build` (le DSN du front est figé au build).

### Vérifier avec une vraie panne

```bash
docker compose stop ollama
```
Poser une question dans le chat : il affiche « Le modèle est indisponible… ». Dans GlitchTip, le projet backend montre une issue `ServiceUnavailableError`. Puis :
```bash
docker compose start ollama
```

## Hermes : interroger le homelab depuis Telegram (MCP)

Hermes (sur l'hôte) appelle les outils de l'agent via `http://localhost:8080/api/mcp`.

1. Générer le jeton dans `.env`, puis le recopier dans les secrets de Hermes :
   ```bash
   cd ~/homelab-ops-agent
   grep -q '^MCP_TOKEN=' .env || echo 'MCP_TOKEN=' >> .env
   sed -i "s/^MCP_TOKEN=.*/MCP_TOKEN=$(openssl rand -hex 32)/" .env
   echo "HOMELAB_MCP_TOKEN=$(grep '^MCP_TOKEN=' .env | cut -d= -f2)" >> ~/.hermes/.env
   docker compose up -d
   ```
2. Vérifier que la route répond (attendu : `homelab-ops-agent`) :
   ```bash
   curl -s localhost:8080/api/mcp -H "Authorization: Bearer $(grep '^MCP_TOKEN=' .env | cut -d= -f2)" \
     -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
     -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"curl","version":"1"}}}' \
     | grep -o '"name":"homelab-ops-agent"'
   ```
3. Déclarer le serveur dans `~/.hermes/config.yaml` (ajouter à la section `mcp_servers` si elle existe déjà) :
   ```yaml
   mcp_servers:
     homelab:
       url: "http://localhost:8080/api/mcp"
       headers:
         Authorization: "Bearer ${HOMELAB_MCP_TOKEN}"
   ```
4. Redémarrer Hermes : `systemctl --user restart hermes-gateway`.
5. Sur Telegram : « Quels conteneurs tournent sur le serveur ? ». Hermes doit appeler `list_containers`.

| Symptôme | Cause probable | Solution |
|---|---|---|
| `curl` renvoie `Route not found` (404) | `MCP_TOKEN` vide dans `.env` | Étape 1, puis `docker compose up -d` |
| `Jeton invalide` (401) | Jeton différent entre `.env` et `~/.hermes/.env` | Refaire l'étape 1 sans le `grep -q`, en remplaçant la ligne dans `~/.hermes/.env` |
| Hermes ne voit pas les outils | Config non relue | `systemctl --user restart hermes-gateway`, puis `journalctl --user -u hermes-gateway -n 50` |

## Hermes : chat dans l'interface (onglet « Hermès »)

Le backend relaie la conversation vers l'API compatible OpenAI de Hermes (`/v1/chat/completions`, port 8642). La clé reste côté serveur, jamais dans le navigateur. Hermes y garde **toutes ses capacités** (terminal, web…) et chaque question consomme son API payante : n'importe qui sur le LAN peut ouvrir l'interface, qui n'a pas d'authentification.

1. Activer l'API de Hermes, joignable depuis les conteneurs (par défaut, elle n'écoute que sur `127.0.0.1`) :
   ```bash
   KEY=$(openssl rand -hex 32)
   printf 'API_SERVER_ENABLED=true\nAPI_SERVER_HOST=0.0.0.0\nAPI_SERVER_KEY=%s\n' "$KEY" >> ~/.hermes/.env
   systemctl --user restart hermes-gateway
   ```
2. Si ufw est actif, autoriser uniquement les réseaux Docker (le LAN reste bloqué) :
   ```bash
   sudo ufw allow from 172.16.0.0/12 to any port 8642 proto tcp comment 'Docker -> Hermes API (homelab-ops-agent)'
   ```
3. Donner la clé au backend, puis redémarrer :
   ```bash
   cd ~/homelab-ops-agent
   grep -q '^HERMES_API_URL=' .env || echo 'HERMES_API_URL=http://host.docker.internal:8642' >> .env
   grep -q '^HERMES_API_KEY=' .env || echo 'HERMES_API_KEY=' >> .env
   sed -i "s/^HERMES_API_KEY=.*/HERMES_API_KEY=$(grep '^API_SERVER_KEY=' ~/.hermes/.env | cut -d= -f2)/" .env
   docker compose up -d
   ```
4. Recharger l'interface : l'onglet « Hermès » apparaît dans le panneau de chat.

| Symptôme | Cause probable | Solution |
|---|---|---|
| Pas d'onglet « Hermès » | `HERMES_API_URL` ou `HERMES_API_KEY` vide | Étape 3, puis `docker compose up -d` |
| « Hermes injoignable ou en erreur » | API non activée, n'écoute que sur `127.0.0.1`, ou ufw | `ss -ltn \| grep 8642` doit montrer `0.0.0.0:8642` ; étapes 1 et 2 ; `docker compose logs backend` |
| Même message, `status: 401` dans les logs backend | Clés différentes | Refaire l'étape 3 |
