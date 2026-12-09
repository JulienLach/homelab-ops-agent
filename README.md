# Homelab Ops Agent

Agent IA d'exploitation auto-hébergé pour un serveur Linux. Il répond en langage naturel aux questions sur l'état du serveur (ressources, services systemd, conteneurs Docker, logs) en appelant des outils en lecture seule, et expose ces mêmes outils en MCP pour d'autres agents.

La stack tourne sous Docker Compose sur un mini-PC Debian : LLM local sur CPU (Ollama), API Node.js / Express, interface React, suivi d'erreurs auto-hébergé (GlitchTip).

![Tableau de bord : ressources avec mini-courbes, services de l'hôte, conteneurs avec leurs logs, et l'agent local qui répond après avoir lu les logs d'Ollama](docs/images/dashboard.png)

## Architecture

```mermaid
flowchart LR
    pc["Poste de travail<br/>navigateur + Orca Desktop"]
    phone["Téléphone<br/>Telegram"]

    subgraph server["Mini-PC · Debian"]
        subgraph stack["Docker Compose · Homelab Ops Agent"]
            nginx["nginx<br/>interface web + reverse proxy"] --> backend["Agent IA<br/>Node/Express"]
            backend --> ollama["Ollama<br/>LLM local"]
            backend --> proxy["Filtre API Docker<br/>lecture seule"]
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
    backend -->|"onglet Hermès<br/>API OpenAI"| hermes
```

Flux réseau, schémas de séquence et choix techniques : **[docs/architecture.md](docs/architecture.md)**.

## Ce que ce projet met en œuvre

| Domaine | Mise en œuvre |
|---|---|
| IA | LLM auto-hébergé (Ollama, Qwen 3.5 4B sur CPU), agent à base de *tool calling* (4 outils en liste blanche), garde-fous côté serveur, [modèle choisi sur des tests réels](docs/architecture.md#7-choix-techniques), mêmes outils exposés en serveur MCP |
| Agents de code | **Orca ADE server** hébergé sur le serveur : point central qui fait tourner les agents de code (Claude Code, OpenCode), utilisé depuis Orca Desktop et Orca Mobile sur différentes machines. Supervisé par l'Ops Agent (systemd + sonde HTTP) |
| Agent personnel | **Hermes** (LLM cloud) : sur Telegram et dans un onglet du chat de l'interface, avec toutes ses capacités. Interroge le serveur en appelant les outils de l'Ops Agent via MCP |
| Conteneurs | Docker Compose, 6 services, Dockerfiles multi-stage, healthchecks, réseaux internes |
| Réseau et sécurité | nginx en reverse proxy et CSP, 2 ports publiés, accès Docker en lecture seule via proxy, aucun accès à systemd depuis les conteneurs, jeton Bearer sur MCP |
| CI | GitHub Actions : lint, build, tests, `npm audit`, build des images |
| Observabilité | Suivi d'erreurs **auto-hébergé** avec GlitchTip, instrumenté avec le SDK Sentry (backend + frontend), logs JSON (Winston) |
| Documentation | Schémas Mermaid, choix techniques argumentés, runbook d'exploitation |

### Observabilité

Les erreurs du backend et du frontend remontent dans GlitchTip, auto-hébergé dans la stack : une issue par erreur, regroupée avec son nombre d'occurrences et sa tendance.

![GlitchTip : issues non résolues remontées par le frontend et le backend](docs/images/glitchtip.png)

## Stack

- **Backend** : Node.js 26 (LTS), Express 5, TypeScript strict, Zod, Winston, Vitest
- **Frontend** : React, Vite, TypeScript
- **Infra** : Docker Compose, nginx, Ollama
- **Monitoring** : GlitchTip auto-hébergé (SDK Sentry), PostgreSQL

## Démarrage rapide

Lance le tableau de bord, l'agent local et GlitchTip en quelques commandes. Sans le timer de l'hôte, la liste des services reste vide ; Hermes, le serveur MCP et le suivi d'erreurs restent désactivés tant que leurs clés ne sont pas renseignées dans `.env`.

```bash
cp .env.example .env
sed -i "s/^GLITCHTIP_SECRET_KEY=.*/GLITCHTIP_SECRET_KEY=$(openssl rand -hex 32)/" .env
sed -i "s/^GLITCHTIP_DB_PASSWORD=.*/GLITCHTIP_DB_PASSWORD=$(openssl rand -hex 32)/" .env
mkdir -p host-status   # rempli par le timer systemd de l'hôte (voir le runbook)
docker compose up -d --build
docker compose exec ollama ollama pull qwen3.5:4b-q4_K_M
```

Puis ouvrir <http://localhost:8080>. Installation complète (timer de l'hôte, GlitchTip, Hermes) : [docs/runbook.md](docs/runbook.md).

### Développement sans Docker

```bash
cd backend && npm install && npm run dev     # API sur :3000
cd frontend && npm install && npm run dev    # Vite, relaie /api vers :3000
```

## Licence

[MIT](LICENSE)
