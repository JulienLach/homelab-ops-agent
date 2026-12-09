# Architecture

Comment le projet s'insère dans le homelab, ce qui tourne où, et pourquoi. Les choix techniques sont en [fin de document](#7-choix-techniques), l'exploitation dans le [runbook](runbook.md).

## 1. Le homelab

Un mini-PC sous Debian 13 (8 CPU, 16 Go de RAM, pas de GPU) héberge trois briques :

- **Homelab Ops Agent** (ce projet) : tableau de bord et agent IA **local** qui surveille le serveur, en lecture seule.
- **Orca ADE server** : serveur central des agents de code (Claude Code, OpenCode), utilisé depuis Orca Desktop et Orca Mobile sur différentes machines.
- **Hermes** : agent personnel (LLM cloud) sur Telegram et dans un onglet du chat web, qui peut interroger le homelab via les outils MCP de l'Ops Agent.

```mermaid
flowchart LR
    phone["Téléphone<br/>Telegram"]

    subgraph lan["Réseau local"]
        subgraph pc["Poste de travail"]
            browser["Navigateur"]
            orcaDesktop["Orca Desktop"]
        end

        subgraph server["Mini-PC · Debian 13 · ufw"]
            subgraph stack["Docker Compose · Homelab Ops Agent"]
                nginx["nginx :8080"]
                backend["backend<br/>agent IA + MCP"]
                glitchtip["GlitchTip :8000"]
            end
            subgraph host["Services systemd"]
                orca["Orca ADE server :6768"]
                hermes["Hermes"]
            end
        end
    end

    subgraph internet["Internet · sortant uniquement"]
        telegram["API Telegram"]
        hermesLlm["LLM cloud"]
    end

    browser -->|":8080"| nginx
    browser -->|":8000"| glitchtip
    orcaDesktop -->|"WebSocket :6768"| orca
    nginx --> backend
    backend -.->|"surveille"| orca
    backend -.->|"surveille"| hermes
    phone --> telegram
    hermes -->|"récupère les messages"| telegram
    hermes --> hermesLlm
    hermes -->|"MCP · localhost:8080"| nginx
    backend -->|"onglet Hermès · :8642"| hermes
```

### Flux réseau

| Flux | Port | Protection |
|---|---|---|
| Navigateur → app (tableau de bord, chat) | 8080 | LAN uniquement, port jamais redirigé par la box |
| Navigateur → GlitchTip (interface, erreurs JS) | 8000 | LAN uniquement, inscription fermée après le premier compte |
| Orca Desktop → Orca ADE server | 6768 | ufw : LAN uniquement, lien d'appairage secret |
| SSH (administration, déploiement) | 22 | ufw : LAN uniquement |
| backend → Orca (sonde HTTP) | 6768 | ufw : réseaux Docker (`172.16.0.0/12`) uniquement |
| backend → API de Hermes (onglet « Hermès » du chat) | 8642 | ufw : réseaux Docker uniquement, clé Bearer gardée côté backend |
| Hermes → `/api/mcp` | 8080 | Jeton Bearer, outils en lecture seule |
| Hermes → Telegram, LLM cloud | 443 sortant | Bot limité à une liste blanche d'utilisateurs, clé d'API côté Hermes |

**Aucun port n'est ouvert depuis Internet.** Les ports publiés par Docker contournent ufw : c'est l'absence de redirection sur la box qui les garde dans le LAN. L'agent local, son LLM et le suivi d'erreurs ne sortent pas de la maison. Seul Hermes parle à Internet (y compris quand on lui parle depuis l'onglet « Hermès »).

## 2. La stack

```mermaid
flowchart LR
    user["Navigateur"]
    hermes["Hermes (hôte)"]

    subgraph compose["Docker Compose"]
        subgraph def["réseau default"]
            nginx["<b>frontend</b><br/>nginx : React<br/>+ reverse proxy"]
            backend["<b>backend</b><br/>Node 26 / Express<br/>agent + MCP"]
            ollama["<b>ollama</b><br/>qwen3.5:4b sur CPU"]
            glitchtip["<b>glitchtip</b><br/>suivi d'erreurs"]
        end
        subgraph dapi["réseau interne docker-api"]
            proxy["<b>docker-proxy</b><br/>filtre API Docker<br/>GET uniquement"]
        end
        subgraph gdb["réseau interne glitchtip-db"]
            pg[("<b>glitchtip-db</b><br/>PostgreSQL 18")]
        end
    end

    subgraph hostfs["Hôte"]
        sock[("docker.sock")]
        timer["homelab-status.timer<br/>(systemd, 30 s)"]
        file[("services.json")]
    end

    user -->|":8080"| nginx
    user -->|":8000 erreurs JS"| glitchtip
    hermes -->|"POST /api/mcp"| nginx
    nginx -->|"/api/*"| backend
    backend -->|"POST /v1/chat/completions"| hermes
    backend --> ollama
    backend --> proxy --> sock
    backend -->|"erreurs 5xx"| glitchtip --> pg
    timer -->|"systemctl is-active<br/>Orca, Hermes"| file
    backend -->|"lit (:ro)"| file
```

| Service | Image | Rôle | Port publié | Volume |
|---|---|---|---|---|
| `frontend` | build multi-stage (Node 26 → nginx) | Sert le front, reverse proxy `/api`, en-têtes CSP | `8080` | |
| `backend` | build multi-stage (Node 26) | API, agent IA, serveur MCP | | |
| `ollama` | `ollama/ollama:0.40.21` | LLM local | | `ollama-data` |
| `docker-proxy` | `tecnativa/docker-socket-proxy:3.4` | Seul accès au socket Docker, `GET` uniquement | | |
| `glitchtip` | `glitchtip/glitchtip:6` | Suivi d'erreurs, web + worker, sans Valkey | `8000` | `glitchtip-uploads` |
| `glitchtip-db` | `postgres:18` | Base de GlitchTip | | `glitchtip-pg` |

Points clés :

- **Moindre exposition** : deux ports publiés (8080, 8000). Backend, Ollama, proxy et base ne sont joignables que par leur nom de service sur les réseaux Docker.
- **Réseaux internes** : le proxy Docker n'est visible que du backend, la base que de GlitchTip.
- **Services de l'hôte** : un conteneur ne peut pas interroger systemd. Un timer de l'hôte écrit l'état d'Orca et Hermes dans un fichier JSON, monté en lecture seule. Orca est en plus sondé en HTTP via `host.docker.internal`.
- **Suivi d'erreurs** : SDK officiel Sentry (backend et frontend) pointé vers GlitchTip, compatible avec le protocole. Sentry auto-hébergé demande 16 Go de RAM, GlitchTip 512 Mo.
- **Secrets** dans `.env` (jamais commité). Compose refuse de démarrer sans les secrets de GlitchTip.

## 3. L'agent : une question dans le chat

```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant B as Backend
    participant O as Ollama
    participant T as Outils (lecture seule)
    participant G as GlitchTip

    U->>B: POST /api/chat (historique)
    B->>O: prompt système + historique + 4 outils
    O-->>B: appelle list_containers
    B->>T: exécute (liste blanche)
    T-->>B: JSON formaté
    B->>O: résultat de l'outil
    O-->>B: réponse en texte
    B-->>U: { content, toolsUsed }
    B--)G: erreur si 5xx (ex. Ollama injoignable → 503)
```

Le modèle ne fait que **demander** un outil ; le backend décide de l'exécuter. Les garde-fous sont donc côté serveur :

| Outil | Ce qu'il lit |
|---|---|
| `get_system_resources` | CPU, charge, RAM, disque, uptime |
| `list_services` | État systemd et HTTP d'Orca et Hermes |
| `list_containers` | Conteneurs Docker et leur état |
| `get_container_logs` | 40 dernières lignes d'un conteneur existant |

- **Liste blanche** de 4 outils en lecture seule, un schéma Zod chacun (validation des arguments + JSON Schema pour Ollama et MCP).
- **Pannes rendues au modèle** : un outil en erreur renvoie `{ error }`, que le modèle explique au lieu de faire échouer la requête.
- **Bornes** : 4 tours d'outils maximum, 100 s par question (sous le timeout de 120 s de nginx), rate limit de 10 questions par minute.
- **Prompt système côté serveur** : le client ne peut pas envoyer de message `system`. Le backend est sans état, le front renvoie l'historique (20 messages max).
- **Sorties formatées** pour un petit modèle (`agentFormat.ts`) : il lit mal les données brutes de Docker. Voir le choix du modèle plus bas.
- **Échec lisible** : Ollama éteint ou trop lent → 503 avec un message clair, remontée dans GlitchTip.

## 4. Une question depuis Telegram (MCP)

```mermaid
sequenceDiagram
    actor U as Téléphone
    participant H as Hermes (hôte)
    participant L as LLM de Hermes (cloud)
    participant B as Backend /api/mcp

    U->>H: "Mes conteneurs tournent ?" (via Telegram)
    H->>L: question + outils MCP
    L-->>H: appelle list_containers
    H->>B: POST /api/mcp (Bearer, via nginx)
    B-->>H: résultat JSON
    H->>L: résultat
    L-->>H: réponse
    H->>U: réponse (via Telegram)
```

- Les **mêmes 4 outils** sont exposés avec le protocole standard MCP (SDK officiel, transport Streamable HTTP).
- **Sans session** : une instance par requête et des réponses JSON simples, sans flux à garder ouvert derrière nginx.
- **Jeton Bearer** comparé à temps constant. Sans `MCP_TOKEN`, la route n'existe pas (404).
- **Compromis assumé** : ici, c'est le LLM cloud de Hermes qui lit les résultats.

Les autres flux réutilisent les mêmes services : `GET /api/health` (état d'Ollama et du modèle, toujours 200 pour que le front affiche la panne), `GET /api/homelab` (tableau de bord, toutes les 30 s, une source en panne est marquée indisponible sans bloquer les autres) `GET /api/homelab/containers/:name/logs` (logs d'un conteneur au clic, même fonction et même liste blanche que l'outil de l'agent) et `POST /api/hermes/chat` (onglet « Hermès » : relais sans état vers l'API compatible OpenAI de Hermes, qui garde toutes ses capacités ; la clé reste côté backend). Les mini-courbes CPU et RAM sont construites dans le navigateur à partir de ces relevés : rien n'est stocké côté serveur.

## 5. Organisation du backend

`Route → middleware → service → Ollama / proxy Docker / fichier hôte`. Les routes ne contiennent aucune logique ; un seul middleware d'erreur renvoie un JSON propre (le message seulement si l'erreur est prévue pour le client).

| Fichier | Rôle |
|---|---|
| `instrument.ts` | Initialise le SDK Sentry, chargé avant tout via `node --import` |
| `config/env.ts` | Variables d'environnement validées par Zod : pas de démarrage si la config est fausse |
| `app.ts` / `server.ts` | App Express (testable sans port) / démarrage et arrêt propre sur `SIGTERM` |
| `middleware/` | En-têtes de sécurité, rate limit, jeton Bearer, erreurs |
| `services/chat.service.ts` | Boucle d'agent |
| `services/agentTools.ts` | Liste blanche des outils, partagée par l'agent et MCP |
| `services/mcp.service.ts` | Serveur MCP |
| `services/ollama.client.ts` | Appel à Ollama : timeout, validation Zod, 503 lisible |
| `services/docker.service.ts`, `hostServices.service.ts`, `system.service.ts` | Sources des outils : Docker, services de l'hôte, ressources |
| `scripts/host-status.sh` | Côté hôte : publie l'état systemd, lancé par un timer |

Tests : Vitest + supertest, sans mock des services externes. De faux serveurs HTTP jouent Ollama et Docker, et un port fermé simule les pannes.

## 6. CI/CD

```mermaid
flowchart LR
    push["git push / PR"] --> be["backend<br/>lint · build · tests · audit"]
    push --> fe["frontend<br/>lint · build · audit"]
    be --> dk["docker<br/>compose config · build"]
    fe --> dk
    dk -->|"main verte"| deploy["Déploiement manuel<br/>git pull<br/>docker compose up -d --build"]
```

Rien n'arrive sur `main` sans CI verte (GitHub Actions, Node 26). Le déploiement est volontairement manuel, par SSH, en une commande : aucun accès entrant à ouvrir pour un outil de CI.

## 7. Choix techniques

| Choix | Pourquoi |
|---|---|
| LLM local (Ollama) plutôt qu'une API | 0 € et l'état du serveur (logs, services) ne quitte pas la maison |
| `qwen3.5:4b-q4_K_M`, `think: false` | Testé sur 3 questions réelles : `llama3.2:3b` inventait une sortie `docker ps`, Qwen 3.5 4B répond juste en ~30 s sur CPU. La quantification q4 tient en 3,3 Go, la réflexion désactivée divise le temps de réponse |
| Pas d'authentification sur l'app | Usage personnel en réseau local, outils en lecture seule. Avant toute exposition sur Internet : auth (JWT en cookie httpOnly) **et** HTTPS |
| Docker et ufw | Docker écrit ses règles de pare-feu avant ufw : un port publié est ouvert au LAN même si ufw ne l'autorise pas. D'où deux ports publiés seulement, jamais redirigés par la box |
| Proxy Docker en lecture seule | Monter `docker.sock` dans le backend donnerait l'équivalent d'un accès root. Le proxy n'accepte que des `GET` sur les conteneurs, sur un réseau interne |
| État systemd via un fichier | Le conteneur n'a aucun accès à systemd ni à D-Bus : c'est l'hôte qui publie l'état, le backend le lit en `:ro` |
| GlitchTip plutôt que Sentry | Sentry auto-hébergé demande 16 Go de RAM + 16 Go de swap, GlitchTip 512 Mo. Même SDK : passer à Sentry ne demanderait que de changer le DSN |
| Outils exposés en MCP | Protocole standard : n'importe quel agent compatible (ici Hermes) réutilise les outils sans code spécifique, avec la même liste blanche |
| Déploiement manuel | Un déploiement automatique demanderait d'ouvrir un accès entrant ou un runner sur le serveur. Pour un seul serveur, `git pull && docker compose up -d --build` suffit |
