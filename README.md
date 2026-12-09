# Homelab Ops Agent

[![CI](https://github.com/JulienLach/homelab-ops-agent/actions/workflows/ci.yml/badge.svg)](https://github.com/JulienLach/homelab-ops-agent/actions/workflows/ci.yml)

Agent IA **auto-hébergé** qui surveille un homelab. On lui pose une question (« un conteneur est-il en panne ? »), il interroge l'état réel du serveur avec des outils en lecture seule, puis répond. Un tableau de bord affiche en continu les ressources, les services de l'hôte et les conteneurs Docker.

Tout tourne sur un mini-PC sous Debian, dans Docker, avec un LLM **local** sur CPU (Ollama) : 0 € d'API, aucune donnée qui sort de la maison. Les mêmes outils sont exposés en **MCP**, pour qu'un autre agent ([Hermes](https://github.com/NousResearch/hermes-agent), sur Telegram) puisse interroger le serveur.

## Architecture

```mermaid
flowchart LR
    pc["Poste de travail<br/>navigateur + Orca Desktop"]
    phone["Téléphone<br/>Telegram"]

    subgraph server["Mini-PC · Debian"]
        subgraph stack["Docker Compose · Homelab Ops Agent"]
            nginx["nginx<br/>reverse proxy"] --> backend["Agent IA<br/>Node/Express"]
            backend --> ollama["Ollama<br/>LLM local"]
            backend --> proxy["Proxy Docker<br/>lecture seule"]
            backend -->|"erreurs"| glitchtip["GlitchTip<br/>suivi d'erreurs"]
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
```

Flux réseau, schémas de séquence et choix techniques : **[docs/architecture.md](docs/architecture.md)**.

## Ce que ce projet met en œuvre

| Domaine | Mise en œuvre |
|---|---|
| IA | LLM auto-hébergé (Ollama, Qwen 3.5 4B sur CPU), agent à base de *tool calling* (4 outils en liste blanche), garde-fous côté serveur, [modèle choisi sur des tests réels](docs/architecture.md#7-choix-techniques), mêmes outils exposés en serveur MCP |
| Conteneurs | Docker Compose, 6 services, Dockerfiles multi-stage, healthchecks, réseaux internes |
| Réseau et sécurité | nginx en reverse proxy et CSP, 2 ports publiés, accès Docker en lecture seule via proxy, aucun accès à systemd depuis les conteneurs, jeton Bearer sur MCP |
| CI | GitHub Actions : lint, build, tests, `npm audit`, build des images |
| Observabilité | Suivi d'erreurs **auto-hébergé** avec GlitchTip, instrumenté avec le SDK Sentry (backend + frontend), logs JSON (Winston) |
| Documentation | Schémas Mermaid, choix techniques argumentés, runbook d'exploitation |

## Stack

- **Backend** : Node.js 26 (LTS), Express 5, TypeScript strict, Zod, Winston, Vitest
- **Frontend** : React, Vite, TypeScript
- **Infra** : Docker Compose, nginx, Ollama
- **Monitoring** : GlitchTip auto-hébergé (SDK Sentry), PostgreSQL

## Démarrage rapide

```bash
cp .env.example .env
sed -i "s/^GLITCHTIP_SECRET_KEY=.*/GLITCHTIP_SECRET_KEY=$(openssl rand -hex 32)/" .env
sed -i "s/^GLITCHTIP_DB_PASSWORD=.*/GLITCHTIP_DB_PASSWORD=$(openssl rand -hex 32)/" .env
docker compose up -d --build
docker compose exec ollama ollama pull qwen3.5:4b-q4_K_M
```

Puis ouvrir <http://localhost:8080>. Installation complète (timer de l'hôte, GlitchTip, Hermes) : [docs/runbook.md](docs/runbook.md).

### Développement sans Docker

```bash
cd backend && npm install && npm run dev     # API sur :3000
cd frontend && npm install && npm run dev    # Vite, relaie /api vers :3000
```
