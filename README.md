# Homelab Ops Agent

[![CI](https://github.com/JulienLach/homelab-ops-agent/actions/workflows/ci.yml/badge.svg)](https://github.com/JulienLach/homelab-ops-agent/actions/workflows/ci.yml)

Un agent IA **auto-hébergé** qui surveille mon homelab. On lui pose une question en français (« pourquoi tel service ne répond plus ? »), il interroge l'état réel de la machine avec des outils en lecture seule, puis répond.

Tout tourne sur un mini-PC sous Debian, dans Docker, avec un modèle de langage **local** (Ollama, sur CPU) : 0 € d'API, aucune donnée qui sort de la maison.

## Architecture

```mermaid
flowchart LR
    user["Navigateur"] -->|":8080"| nginx["nginx<br/>front React + reverse proxy"]
    nginx -->|"/api"| backend["Backend Node/Express<br/>+ agent IA"]
    backend --> ollama["Ollama<br/>LLM local"]
    backend -.->|"lecture seule"| tools["État du homelab<br/>conteneurs, services"]
    backend --> sentry["Sentry"]
    user --> sentry
```

Détails, schémas de séquence et choix techniques : **[docs/architecture.md](docs/architecture.md)**.

## Ce que ce projet met en œuvre

| Domaine | Mise en œuvre |
|---|---|
| IA | LLM auto-hébergé (Ollama), agent à base de *tool calling*, garde-fous côté serveur |
| Conteneurs | Docker Compose, Dockerfiles multi-stage, healthchecks, seul nginx exposé |
| Réseau | nginx en reverse proxy, réseau Docker privé, headers de sécurité |
| CI | GitHub Actions : lint, build, tests, `npm audit`, build des images |
| Observabilité | Sentry (erreurs + traces) côté backend et frontend, logs JSON (Winston) |
| Documentation | Schémas Mermaid, décisions d'architecture (ADR), runbook d'exploitation |

## Stack

- **Backend** : Node.js 24, Express 5, TypeScript strict, Zod, Winston, Vitest
- **Frontend** : React, Vite, TypeScript
- **Infra** : Docker Compose, nginx, Ollama
- **Monitoring** : Sentry

## Démarrage rapide

```bash
cp .env.example .env
docker compose up -d --build
docker compose exec ollama ollama pull llama3.2:3b
```

Puis ouvrir <http://localhost:8080>. Exploitation au quotidien : [docs/runbook.md](docs/runbook.md).

### Développement sans Docker

```bash
cd backend && npm install && npm run dev     # API sur :3000
cd frontend && npm install && npm run dev    # Vite, relaie /api vers :3000
```

## Roadmap

- [x] **Étape 1 · Socle** : stack Compose (nginx, backend, Ollama), `/api/health`, Sentry, CI
- [x] **Étape 2 · Chat** : `POST /api/chat` vers Ollama, interface de chat
- [ ] **Étape 3 · Agent** : boucle de tool calling, outils en lecture seule (conteneurs via proxy, healthchecks HTTP, ressources système)
- [ ] **Étape 4 · Observabilité** : spans Sentry autour des appels au LLM et des outils
- [ ] **Étape 5 · Démo** : GIF et captures Sentry dans ce README
