# Homelab Ops Agent

[![CI](https://github.com/JulienLach/homelab-ops-agent/actions/workflows/ci.yml/badge.svg)](https://github.com/JulienLach/homelab-ops-agent/actions/workflows/ci.yml)

Un agent IA **auto-hébergé** qui surveille mon homelab. On lui pose une question en français (« un conteneur est-il en panne ? », « Hermes tourne-t-il ? »), il interroge l'état réel de la machine avec des outils en lecture seule, puis répond. Un tableau de bord affiche en continu les ressources du serveur, les services (Orca ADE server, Hermes) et les conteneurs Docker.

Tout tourne sur un mini-PC sous Debian, dans Docker, avec un modèle de langage **local** (Ollama, sur CPU) : 0 € d'API, aucune donnée qui sort de la maison. Le même serveur héberge **Orca ADE server** (agents de code utilisés depuis mon PC fixe) et **Hermes** (agent personnel sur Telegram) : l'Ops Agent surveille l'ensemble. Ses outils sont aussi exposés en **MCP** : on peut interroger le homelab depuis Telegram, via Hermes.

## Architecture

```mermaid
flowchart LR
    pc["PC fixe<br/>navigateur + Orca Desktop"]
    phone["Téléphone<br/>Telegram"]

    subgraph hystou["Mini-PC Hystou · Debian"]
        subgraph stack["Docker Compose · Homelab Ops Agent"]
            nginx["nginx<br/>reverse proxy"] --> backend["Agent IA<br/>Node/Express"]
            backend --> ollama["Ollama<br/>LLM local"]
            backend --> proxy["Proxy Docker<br/>lecture seule"]
        end
        orca["Orca ADE server"]
        hermes["Hermes"]
    end

    pc -->|":8080"| nginx
    pc -->|":6768"| orca
    phone --> telegram["Telegram"]
    hermes -->|"sortant"| telegram
    backend -.->|"surveille"| orca
    backend -.->|"surveille"| hermes
    hermes -->|"MCP : outils<br/>lecture seule"| nginx
    backend -->|"erreurs"| glitchtip["GlitchTip<br/>suivi d'erreurs"]
```

Flux réseau, schémas de séquence et choix techniques : **[docs/architecture.md](docs/architecture.md)**.

## Ce que ce projet met en œuvre

| Domaine | Mise en œuvre |
|---|---|
| IA | LLM auto-hébergé (Ollama, Qwen 3.5 4B sur CPU), agent à base de *tool calling* (4 outils en liste blanche), garde-fous côté serveur, [modèles comparés sur des questions réelles](docs/adr/0001-llm-local-ollama.md), mêmes outils exposés en [serveur MCP](docs/adr/0007-outils-mcp-pour-hermes.md) pour un autre agent (Hermes, sur Telegram) |
| Conteneurs | Docker Compose, Dockerfiles multi-stage, healthchecks, seul nginx exposé |
| Réseau et sécurité | nginx en reverse proxy, réseaux Docker privés, accès Docker en lecture seule via proxy, aucun accès à systemd depuis les conteneurs |
| CI | GitHub Actions : lint, build, tests, `npm audit`, build des images |
| Observabilité | Suivi d'erreurs **auto-hébergé** avec GlitchTip, instrumenté avec le SDK Sentry (backend + frontend), logs JSON (Winston), [choix documenté](docs/adr/0006-suivi-erreurs-glitchtip.md) |
| Documentation | Schémas Mermaid, décisions d'architecture (ADR), runbook d'exploitation |

## Stack

- **Backend** : Node.js 24, Express 5, TypeScript strict, Zod, Winston, Vitest
- **Frontend** : React, Vite, TypeScript
- **Infra** : Docker Compose, nginx, Ollama
- **Monitoring** : GlitchTip auto-hébergé (SDK Sentry), PostgreSQL

## Démarrage rapide

```bash
cp .env.example .env
docker compose up -d --build
docker compose exec ollama ollama pull qwen3.5:4b-q4_K_M
```

Puis ouvrir <http://localhost:8080>. Exploitation au quotidien : [docs/runbook.md](docs/runbook.md).

### Développement sans Docker

```bash
cd backend && npm install && npm run dev     # API sur :3000
cd frontend && npm install && npm run dev    # Vite, relaie /api vers :3000
```

## Roadmap

- [x] **Étape 1 · Socle** : stack Compose (nginx, backend, Ollama), `/api/health`, CI
- [x] **Étape 2 · Chat** : `POST /api/chat` vers Ollama, interface de chat
- [x] **Étape 3 · Agent** : boucle de tool calling, 4 outils en lecture seule, tableau de bord du homelab (ressources, Orca, Hermes, conteneurs)
- [x] **Étape 4 · Suivi d'erreurs** : GlitchTip auto-hébergé, branché sur le backend et le frontend
- [x] **Étape 5 · Hermes** : les outils exposés en MCP, interrogeables depuis Telegram
- [ ] **Étape 6 · Traces** : spans autour des appels au LLM et des outils, visibles dans GlitchTip
- [ ] **Étape 7 · Démo** : GIF et captures GlitchTip dans ce README
