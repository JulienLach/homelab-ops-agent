# AGENTS.md · homelab-ops-agent

Détails propres à ce projet. Les guidelines générales sont dans l'AGENTS.md global.

## Vue d'ensemble

Agent IA auto-hébergé qui répond à des questions sur l'état du homelab (mini-PC Hystou, Debian 13) en appelant des outils en lecture seule. Projet portfolio : la documentation (`docs/`) compte autant que le code.

Stack : nginx (front + reverse proxy) → backend Express → Ollama (LLM local, CPU). Sentry pour les erreurs et les traces. Docker Compose, CI GitHub Actions, déploiement manuel par SSH (ADR 0003).

## Entités principales

Pas de base de données (YAGNI : rien à persister pour l'instant).

| Ressource | Route | État |
|---|---|---|
| Santé de la stack | `GET /api/health` | fait |
| Conversation avec l'agent (boucle d'outils) | `POST /api/chat` | fait |
| Vue d'ensemble du homelab | `GET /api/homelab` | fait |

## Variables d'environnement

| Variable | Où | Rôle |
|---|---|---|
| `APP_PORT` | `.env` racine | Port publié par nginx (défaut 8080) |
| `OLLAMA_MODEL` | `.env` racine | Modèle Ollama (défaut `qwen3.5:4b-q4_K_M`) |
| `OLLAMA_URL` | `docker-compose.yml` | `http://ollama:11434` en Docker, `http://localhost:11434` en dev |
| `HTTP_CHECKS` | `.env` racine | Services sondés en HTTP : `Nom=url,Nom=url` |
| `DOCKER_PROXY_URL` | `docker-compose.yml` | `http://docker-proxy:2375` |
| `HOST_STATUS_FILE` | `docker-compose.yml` | `/host-status/services.json`, écrit par le timer de l'hôte |
| `SENTRY_DSN` | `.env` racine | DSN du projet Sentry backend (vide = désactivé) |
| `VITE_SENTRY_DSN` | `.env` racine | DSN du projet Sentry frontend, figé au build |

Le backend valide ses variables avec Zod (`backend/config/env.ts`) au démarrage.

## Patterns spécifiques

- **Écarts assumés par rapport au global** : pas de PostgreSQL ni de JWT (ADR 0002 : réseau local uniquement). Toute exposition sur Internet impose d'ajouter l'auth d'abord.
- **Outils de l'agent** (`backend/services/agentTools.ts`) : lecture seule, en liste blanche, 4 tours max par question, budget de 100 s. Un outil en erreur renvoie `{ error }` au modèle, jamais une exception. Jamais de `docker.sock` monté dans le backend (ADR 0004), jamais d'accès à systemd (ADR 0005).
- **Nouveau service à surveiller** : une ligne dans `scripts/host-status.sh` (systemd) et/ou dans `HTTP_CHECKS` (HTTP), avec le **même nom** pour que les deux soient fusionnés.
- **Chat sans état** : le front garde l'historique (20 messages max) et le renvoie à chaque question. Le prompt système est ajouté côté serveur, le client ne peut pas envoyer de rôle `system`.
- **Appels à Ollama** : toujours un timeout (`AbortSignal.timeout`) et validation Zod de la réponse (API externe).
- **Sentry** : initialisé dans `backend/instrument.ts`, chargé par `node --import` avant tout le reste. Ne pas l'importer depuis `server.ts`.
- **Express 5** : les erreurs des handlers async partent seules vers `errorHandler`, pas de try/catch dans les routes.
- **Toute modif d'archi** : mettre à jour le schéma Mermaid de `docs/architecture.md` et, si c'est un choix structurant, ajouter un ADR.
