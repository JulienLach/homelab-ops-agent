# Architecture

Ce document décrit l'architecture du homelab et du projet. Ce qui reste à faire est dans la roadmap du [README](../README.md).

## 1. Le homelab

Le projet tourne au milieu d'un homelab qui héberge déjà deux autres services : **Orca ADE server**, pour coder depuis le PC fixe avec des agents qui tournent sur le serveur, et **Hermes**, un agent personnel joignable depuis Telegram. Homelab Ops Agent les surveille tous les deux.

```mermaid
flowchart LR
    phone["Téléphone<br/>Telegram"]

    subgraph lan["Réseau local · 192.168.1.0/24"]
        subgraph pc["PC fixe · Fedora"]
            browser["Navigateur"]
            orcaDesktop["Orca Desktop"]
        end

        subgraph hystou["Mini-PC Hystou · Debian 13 · 192.168.1.94 · ufw actif"]
            subgraph stack["Docker Compose · Homelab Ops Agent"]
                nginx["nginx<br/>front + reverse proxy"]
                backend["backend<br/>agent IA + 4 outils"]
                ollama["Ollama<br/>qwen3.5:4b-q4_K_M local"]
                proxy["docker-proxy<br/>lecture seule"]
                glitchtip["GlitchTip :8000<br/>suivi d'erreurs"]
            end
            subgraph host["Services systemd de l'utilisateur"]
                orca["Orca ADE server<br/>agents de code :<br/>Claude Code, OpenCode"]
                hermes["Hermes<br/>agent personnel"]
                timer["homelab-status.timer"]
            end
        end
    end

    subgraph internet["Internet · connexions sortantes uniquement"]
        telegram["API Telegram"]
        hermesLlm["LLM cloud<br/>(modèle gratuit)"]
    end

    browser -->|"HTTP :8080"| nginx
    orcaDesktop -->|"WebSocket :6768"| orca
    nginx --> backend
    backend --> ollama
    backend --> proxy
    backend -.->|"surveille"| orca
    timer -.->|"systemctl is-active"| orca
    timer -.->|"systemctl is-active"| hermes
    phone --> telegram
    hermes -->|"récupère les messages"| telegram
    hermes --> hermesLlm
    hermes -->|"MCP · localhost:8080"| nginx
    backend -->|"erreurs"| glitchtip
    browser -->|"erreurs JS + interface :8000"| glitchtip
```

Les pointillés représentent la **surveillance** : le timer lit l'état systemd d'Orca et de Hermes, le backend sonde Orca en HTTP. Le détail de la stack est dans la section suivante.

### Qui parle à qui

| Flux | Port | Sens | Protection |
|---|---|---|---|
| Navigateur → tableau de bord et chat | 8080/TCP | LAN → Hystou | Port publié par Docker, donc **hors ufw** ([ADR 0002](adr/0002-pas-d-auth-reseau-local.md)) ; jamais redirigé depuis la box |
| Orca Desktop → Orca ADE server | 6768/TCP (WebSocket) | LAN → Hystou | ufw : LAN uniquement ; lien d'appairage secret |
| SSH (administration, déploiement) | 22/TCP | LAN → Hystou | ufw : LAN uniquement |
| backend → Orca (sonde HTTP) | 6768/TCP | conteneur → hôte | ufw : réseaux Docker (`172.16.0.0/12`) uniquement |
| Hermes → API Telegram | 443/TCP | sortant | Hermes va chercher les messages : aucun port ouvert depuis Internet. Bot réservé à mon compte Telegram (liste blanche) |
| Hermes → LLM cloud | 443/TCP | sortant | Clé d'API côté Hermes |
| Hermes → outils de l'agent (MCP) | 8080/TCP (`/api/mcp`) | hôte → conteneur | Jeton Bearer partagé ; outils en lecture seule ([ADR 0007](adr/0007-outils-mcp-pour-hermes.md)) |
| Navigateur → GlitchTip (interface + erreurs JS) | 8000/TCP | LAN → Hystou | Port publié par Docker (hors ufw) ; inscription fermée après le premier compte |
| backend → GlitchTip | 8000/TCP | réseau Docker interne | Jamais par Internet : le suivi d'erreurs est auto-hébergé |

**Aucun port n'est ouvert depuis Internet** : la box ne redirige rien vers le Hystou. Les seules connexions vers Internet sont celles de Hermes (Telegram et son LLM), en HTTPS sortant : le projet lui-même n'envoie rien hors de la maison, ni au LLM, ni au suivi d'erreurs. Les deux agents IA ont des rôles séparés : Homelab Ops Agent utilise un modèle **local** et ne fait que lire, Hermes utilise un modèle cloud et dialogue depuis le téléphone.

## 2. La stack Homelab Ops Agent

```mermaid
flowchart LR
    user["Navigateur<br/>(réseau local)"]

    subgraph hystou["Mini-PC Hystou · Debian 13"]
        subgraph net["Docker Compose"]
            nginx["<b>frontend</b><br/>nginx : front React<br/>+ reverse proxy"]
            backend["<b>backend</b><br/>Node / Express<br/>+ agent IA"]
            ollama["<b>ollama</b><br/>LLM local sur CPU<br/>qwen3.5:4b-q4_K_M"]
            proxy["<b>docker-proxy</b><br/>API Docker<br/>lecture seule"]
            glitchtip["<b>glitchtip</b><br/>suivi d'erreurs<br/>(SDK Sentry)"]
            gtdb[("<b>glitchtip-db</b><br/>PostgreSQL 18")]
        end
        sock[("docker.sock")]
        subgraph systemd["Services systemd de l'hôte"]
            orca["Orca ADE server<br/>:6768"]
            hermes["Hermes<br/>(bot Telegram)"]
            timer["homelab-status.timer<br/>toutes les 30 s"]
        end
        file[("host-status/<br/>services.json")]
    end

    user -->|"HTTP :8080<br/>seul port exposé"| nginx
    nginx -->|"/api/*"| backend
    backend -->|"HTTP :11434"| ollama
    backend -->|"GET /containers<br/>réseau interne"| proxy
    proxy --> sock
    backend -->|"sonde HTTP"| orca
    timer -->|"systemctl is-active"| orca
    timer -->|"systemctl is-active"| hermes
    hermes -->|"POST /api/mcp<br/>jeton Bearer"| nginx
    timer -->|"écrit"| file
    backend -->|"lit (monté :ro)"| file
    backend -->|"erreurs + traces<br/>réseau interne"| glitchtip
    user -->|"erreurs JS + interface<br/>:8000"| glitchtip
    glitchtip -->|"réseau interne"| gtdb
```

**Lecture du schéma**

- Le navigateur parle à nginx sur le port 8080 (l'application) et à GlitchTip sur le port 8000 (l'interface de suivi d'erreurs). Ce sont les deux seuls ports publiés par la stack.
- nginx a deux rôles : il sert les fichiers du front React (HTML/JS/CSS buildés) et relaie tout ce qui commence par `/api/` vers le backend (**reverse proxy**). Front et API sont donc sur la même origine : pas de CORS à gérer.
- Le backend, Ollama et le proxy Docker n'ont **aucun port publié** : ils ne sont joignables que depuis les réseaux privés que Docker Compose crée pour la stack. Dans ces réseaux, chaque conteneur est joignable par son nom de service (`http://backend:3000`, `http://ollama:11434`).
- Le proxy Docker est sur un réseau **interne** (`docker-api`) qu'il ne partage qu'avec le backend : ni nginx ni Ollama ne peuvent le joindre ([ADR 0004](adr/0004-acces-docker-lecture-seule.md)).
- Orca et Hermes tournent **hors Docker**, en services systemd de l'hôte. Le conteneur ne peut pas interroger systemd : c'est un petit timer sur l'hôte qui écrit leur état dans un fichier JSON, que le backend lit en lecture seule ([ADR 0005](adr/0005-etat-systemd-via-fichier.md)). Orca est en plus sondé en HTTP via `host.docker.internal` (l'hôte vu depuis un conteneur).
- **GlitchTip** reçoit les erreurs du backend (par le réseau Docker, sous le nom `glitchtip`) et celles du navigateur (par le port 8000). Le code utilise le **SDK officiel de Sentry** : GlitchTip parle le même protocole ([ADR 0006](adr/0006-suivi-erreurs-glitchtip.md)). Sa base PostgreSQL est sur un réseau interne que seul GlitchTip voit.

## 3. Les conteneurs

| Service | Image | Rôle | Port publié | Données persistantes |
|---|---|---|---|---|
| `frontend` | build `frontend/Dockerfile` (Node → nginx) | Sert le front, reverse proxy `/api` | `8080 → 80` | aucune |
| `backend` | build `backend/Dockerfile` (Node 24) | API REST, agent IA, envoi des erreurs à GlitchTip | aucun | aucune |
| `ollama` | `ollama/ollama:0.40.21` | Fait tourner le modèle de langage | aucun | volume `ollama-data` (les modèles) |
| `docker-proxy` | `tecnativa/docker-socket-proxy:3.4` | Seul à toucher au socket Docker, n'accepte que des `GET` | aucun | aucune |
| `glitchtip` | `glitchtip/glitchtip:6` | Suivi d'erreurs (web + worker dans un conteneur, sans Valkey) | `8000 → 8000` | volume `glitchtip-uploads` |
| `glitchtip-db` | `postgres:18` | Base de GlitchTip | aucun | volume `glitchtip-pg` |

Les deux Dockerfiles sont **multi-stage** : une première étape compile (avec les outils de dev), la seconde ne garde que le résultat. L'image finale est plus petite et ne contient ni compilateur ni devDependencies.

## 4. Ce que fait une question à l'agent

```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant F as nginx + React
    participant B as Backend (agent)
    participant O as Ollama
    participant T as Outils (lecture seule)
    participant S as GlitchTip

    U->>F: "Pourquoi Hermes ne répond plus ?"
    F->>B: POST /api/chat
    B->>O: question + liste des outils disponibles
    O-->>B: demande d'outil : list_containers()
    B->>T: exécute l'outil (liste blanche)
    T-->>B: résultat JSON
    B->>O: question + résultat de l'outil
    O-->>B: réponse finale en texte
    B-->>F: réponse
    F-->>U: affiche la réponse
    B--)S: trace (durée de chaque étape) + erreurs
```

C'est le principe du **tool calling** : le modèle ne fait rien lui-même. Il *demande* au backend d'appeler une fonction, et c'est le backend qui décide de l'exécuter ou non. Les garde-fous sont donc côté backend :

- **Liste blanche** : seuls 4 outils existent, tous en lecture seule (`backend/services/agentTools.ts`) :

  | Outil | Ce qu'il lit |
  |---|---|
  | `get_system_resources` | CPU, charge, RAM, disque, uptime du Hystou |
  | `list_services` | État systemd et HTTP d'Orca ADE server et Hermes |
  | `list_containers` | Conteneurs Docker et leur état |
  | `get_container_logs` | 40 dernières lignes de logs d'un conteneur (le nom doit exister dans la liste) |

- **Erreurs rendues au modèle** : un outil en panne (Docker injoignable...) ou inconnu renvoie `{ error }` au modèle, qui peut l'expliquer au lieu de faire planter la requête.
- **4 tours d'outils maximum** par question : au 5e, le modèle est appelé sans outils et doit répondre. Un petit modèle peut sinon tourner en boucle.
- **Budget de 100 s** pour toute la question (sous le timeout de 120 s de nginx) : chaque appel à Ollama reçoit le temps restant.

## 5. Les autres flux

```mermaid
sequenceDiagram
    participant F as React (useHealth)
    participant N as nginx
    participant B as Backend
    participant O as Ollama

    F->>N: GET /api/health
    N->>B: GET /api/health
    B->>O: GET /api/tags (timeout 2 s)
    O-->>B: liste des modèles téléchargés
    B-->>N: { status, ollama: { reachable, model, modelReady } }
    N-->>F: idem
```

La page d'accueil affiche l'état de chaque brique (backend, Ollama, modèle téléchargé ou non). Si Ollama est éteint, le backend répond quand même 200 avec `reachable: false` : un composant en panne ne doit pas faire tomber le reste.

### Le chat

```mermaid
sequenceDiagram
    participant F as React (useChat)
    participant N as nginx
    participant B as Backend
    participant O as Ollama

    F->>N: POST /api/chat (historique)
    N->>B: idem
    B->>B: validation Zod + rate limit (10/min)
    B->>O: POST /api/chat (prompt système + historique, stream false)
    O-->>B: message de l'assistant
    B-->>F: { role: "assistant", content }
```

Le backend est **sans état** : c'est le front qui garde l'historique et le renvoie à chaque question (20 messages max). Le prompt système est ajouté côté serveur, et le client ne peut pas envoyer de message `system` : il ne peut donc pas réécrire les consignes de l'agent. Si Ollama est éteint ou dépasse 90 s, le backend répond une **503** avec un message lisible, avant le timeout de nginx (120 s).

### Le tableau de bord « Mon homelab »

Le front appelle `GET /api/homelab` toutes les 30 s. Le backend réunit les mêmes sources que les outils de l'agent (ressources, services, conteneurs) en parallèle. Si une source est en panne (proxy Docker arrêté, timer non installé), elle est simplement marquée indisponible et le reste s'affiche.

### Une question depuis Telegram (Hermes + MCP)

```mermaid
sequenceDiagram
    actor U as Moi (téléphone)
    participant T as Telegram
    participant H as Hermes (hôte)
    participant L as LLM de Hermes (cloud)
    participant B as Backend /api/mcp

    U->>T: "Mes conteneurs tournent ?"
    H->>T: récupère le message (connexion sortante)
    H->>L: question + outils MCP disponibles
    L-->>H: appelle list_containers
    H->>B: POST /api/mcp (jeton Bearer, via nginx :8080)
    B-->>H: résultat de l'outil (JSON)
    H->>L: résultat
    L-->>H: réponse rédigée
    H->>T: réponse
```

Le backend expose les **mêmes 4 outils** que l'agent local, avec le protocole standard **MCP** (*Model Context Protocol*), sur `POST /api/mcp`. Même liste blanche, même code, toujours en lecture seule : un seul schéma Zod par outil produit le JSON Schema donné à Ollama et aux clients MCP. Le serveur est **sans session** (une instance par requête) et répond en JSON simple. Sans `MCP_TOKEN` dans `.env`, la route n'existe pas. Différence importante avec le chat : c'est le **LLM de Hermes, dans le cloud**, qui lit les résultats ([ADR 0007](adr/0007-outils-mcp-pour-hermes.md)).

## 6. Organisation du backend

```mermaid
flowchart LR
    req["Requête HTTP"] --> mw["middleware/<br/>headers sécurité<br/>rate limit"]
    mw --> route["routes/<br/>aucune logique"]
    route --> service["services/<br/>logique métier"]
    service --> ext["Ollama, outils..."]
    route -. "erreur" .-> err["error.middleware<br/>réponse JSON propre"]
```

| Fichier | Rôle |
|---|---|
| `backend/instrument.ts` | Initialise le SDK Sentry (vers GlitchTip). Chargé **avant** le reste via `node --import`, sinon le SDK ne peut pas instrumenter Express |
| `backend/config/env.ts` | Valide les variables d'environnement avec Zod : l'app refuse de démarrer si la config est fausse |
| `backend/app.ts` | Assemble l'app Express (séparé de `server.ts` pour que les tests l'utilisent sans ouvrir de port) |
| `backend/server.ts` | Démarre le serveur, gère l'arrêt propre sur `SIGTERM` (envoyé par `docker compose stop`) |
| `backend/middleware/` | Headers de sécurité, rate limit (le CPU est vite saturé par un LLM), gestion d'erreurs |
| `backend/services/health.service.ts` | Vérifie qu'Ollama répond et que le modèle est téléchargé |
| `backend/services/chat.service.ts` | Boucle d'agent : appelle Ollama, exécute les outils demandés, renvoie la réponse |
| `backend/services/agentTools.ts` | Liste blanche des outils et exécution sans faire planter la requête |
| `backend/services/mcp.service.ts` + `routes/mcp.routes.ts` | Les mêmes outils exposés en MCP pour Hermes, derrière un jeton Bearer (`middleware/bearerToken.ts`) |
| `backend/services/ollama.client.ts` | Appel HTTP à Ollama : timeout, validation Zod, erreur 503 lisible |
| `backend/services/docker.service.ts` | Lecture des conteneurs et logs via le proxy Docker |
| `backend/services/hostServices.service.ts` | État systemd (fichier de l'hôte) + sondes HTTP |
| `backend/services/system.service.ts` | CPU, RAM, disque et uptime de l'hôte |
| `scripts/host-status.sh` | Côté hôte : écrit l'état systemd d'Orca et Hermes, lancé par un timer systemd |

## 7. Chaîne CI/CD

```mermaid
flowchart LR
    push["git push"]

    subgraph ci["GitHub Actions"]
        direction TB
        be["backend<br/>lint · build · tests · audit"]
        fe["frontend<br/>lint · build · audit"]
        dk["docker<br/>compose config · compose build"]
        be --> dk
        fe --> dk
    end

    push --> ci
    ci -->|"CI verte"| deploy["Déploiement manuel<br/>ssh hystou<br/>git pull<br/>docker compose up -d --build"]
```

- La **CI** tourne à chaque push et chaque pull request : rien n'arrive sur `main` sans lint, build et tests verts, et sans que les images Docker se construisent.
- Le **déploiement** est volontairement manuel, en trois commandes (voir [ADR 0003](adr/0003-deploiement-manuel.md) et le [runbook](runbook.md)).

## 8. Décisions d'architecture (ADR)

| # | Décision | Statut |
|---|---|---|
| [0001](adr/0001-llm-local-ollama.md) | LLM local avec Ollama plutôt qu'une API payante | Acceptée |
| [0002](adr/0002-pas-d-auth-reseau-local.md) | Pas d'authentification en v1, accès réseau local uniquement | Acceptée |
| [0003](adr/0003-deploiement-manuel.md) | Déploiement manuel par SSH plutôt qu'automatique | Acceptée |
| [0004](adr/0004-acces-docker-lecture-seule.md) | Accès à Docker via un proxy en lecture seule | Acceptée |
| [0005](adr/0005-etat-systemd-via-fichier.md) | État des services systemd via un fichier écrit par un timer | Acceptée |
| [0006](adr/0006-suivi-erreurs-glitchtip.md) | Suivi d'erreurs auto-hébergé avec GlitchTip et le SDK Sentry | Acceptée |
| [0007](adr/0007-outils-mcp-pour-hermes.md) | Outils de l'agent exposés en MCP pour Hermes | Acceptée |
