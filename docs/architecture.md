# Architecture

Ce document décrit **la cible** du projet et **ce qui existe déjà**. Les éléments en pointillés dans les schémas ne sont pas encore codés (voir la roadmap du [README](../README.md)).

## 1. Vue d'ensemble

```mermaid
flowchart LR
    user["Navigateur<br/>(réseau local)"]
    sentry["Sentry (sentry.io)<br/>erreurs + traces"]

    subgraph hystou["Mini-PC Hystou · Debian 13"]
        subgraph net["Docker Compose · réseau privé"]
            nginx["<b>frontend</b><br/>nginx : front React<br/>+ reverse proxy"]
            backend["<b>backend</b><br/>Node / Express<br/>+ agent IA"]
            ollama["<b>ollama</b><br/>LLM local sur CPU<br/>llama3.2:3b"]
            proxy["<b>docker-socket-proxy</b><br/>lecture seule"]
        end
        sock[("docker.sock")]
        services["Autres services<br/>du homelab (Orca...)"]
    end

    user -->|"HTTP :8080<br/>seul port exposé"| nginx
    nginx -->|"/api/*"| backend
    backend -->|"HTTP :11434"| ollama
    backend -.->|"GET /containers"| proxy
    proxy -.-> sock
    backend -.->|"healthchecks HTTP"| services
    backend -->|"HTTPS sortant"| sentry
    user -->|"erreurs JS"| sentry

    classDef todo stroke-dasharray: 5 5
    class proxy,sock,services todo
```

**Lecture du schéma**

- Le navigateur ne parle **qu'à nginx**, sur le port 8080. C'est le seul port ouvert sur la machine.
- nginx a deux rôles : il sert les fichiers du front React (HTML/JS/CSS buildés) et relaie tout ce qui commence par `/api/` vers le backend (**reverse proxy**). Front et API sont donc sur la même origine : pas de CORS à gérer.
- Le backend et Ollama n'ont **aucun port publié** : ils ne sont joignables que depuis le réseau privé que Docker Compose crée pour la stack. Dans ce réseau, chaque conteneur est joignable par son nom de service (`http://backend:3000`, `http://ollama:11434`).
- Sentry est un service SaaS externe. Le backend et le navigateur lui envoient leurs erreurs en HTTPS sortant, donc rien à ouvrir côté box.

## 2. Les conteneurs

| Service | Image | Rôle | Port publié | Données persistantes |
|---|---|---|---|---|
| `frontend` | build `frontend/Dockerfile` (Node → nginx) | Sert le front, reverse proxy `/api` | `8080 → 80` | aucune |
| `backend` | build `backend/Dockerfile` (Node 24) | API REST, agent IA, envoi vers Sentry | aucun | aucune |
| `ollama` | `ollama/ollama:0.40.21` | Fait tourner le modèle de langage | aucun | volume `ollama-data` (les modèles) |
| `docker-socket-proxy` *(étape 3)* | à choisir | Expose une API Docker **en lecture seule** | aucun | aucune |

Les deux Dockerfiles sont **multi-stage** : une première étape compile (avec les outils de dev), la seconde ne garde que le résultat. L'image finale est plus petite et ne contient ni compilateur ni devDependencies.

## 3. Ce que fait une question à l'agent (cible, étape 3)

```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant F as nginx + React
    participant B as Backend (agent)
    participant O as Ollama
    participant T as Outils (lecture seule)
    participant S as Sentry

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

- **Liste blanche** : seuls les outils déclarés existent, et ils sont tous en lecture seule.
- **Nombre max d'appels d'outils** par question, pour éviter qu'un petit modèle tourne en boucle.
- **Timeout** sur chaque appel à Ollama : sur CPU, une réponse peut prendre plusieurs secondes.

## 4. Ce qui existe aujourd'hui (étapes 1 et 2)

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

### Le chat (étape 2)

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

## 5. Organisation du backend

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
| `backend/instrument.ts` | Initialise Sentry. Chargé **avant** le reste via `node --import`, sinon Sentry ne peut pas instrumenter Express |
| `backend/config/env.ts` | Valide les variables d'environnement avec Zod : l'app refuse de démarrer si la config est fausse |
| `backend/app.ts` | Assemble l'app Express (séparé de `server.ts` pour que les tests l'utilisent sans ouvrir de port) |
| `backend/server.ts` | Démarre le serveur, gère l'arrêt propre sur `SIGTERM` (envoyé par `docker compose stop`) |
| `backend/middleware/` | Headers de sécurité, rate limit (le CPU est vite saturé par un LLM), gestion d'erreurs |
| `backend/services/health.service.ts` | Vérifie qu'Ollama répond et que le modèle est téléchargé |

## 6. Chaîne CI/CD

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

## 7. Décisions d'architecture (ADR)

| # | Décision | Statut |
|---|---|---|
| [0001](adr/0001-llm-local-ollama.md) | LLM local avec Ollama plutôt qu'une API payante | Acceptée |
| [0002](adr/0002-pas-d-auth-reseau-local.md) | Pas d'authentification en v1, accès réseau local uniquement | Acceptée |
| [0003](adr/0003-deploiement-manuel.md) | Déploiement manuel par SSH plutôt qu'automatique | Acceptée |
| [0004](adr/0004-acces-docker-lecture-seule.md) | Accès à Docker via un proxy en lecture seule | Proposée (étape 3) |
