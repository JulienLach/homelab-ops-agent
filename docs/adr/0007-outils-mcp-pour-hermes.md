# ADR 0007 · Outils de l'agent exposés en MCP pour Hermes

**Statut** : acceptée

## Contexte

Hermes, mon agent personnel, tourne sur le même serveur et répond sur Telegram. Je veux pouvoir lui demander depuis mon téléphone « mes conteneurs tournent ? » sans ouvrir le tableau de bord. Hermes sait utiliser des serveurs **MCP** (*Model Context Protocol*), le protocole standard pour donner des outils à un agent IA.

| Option | Verdict |
|---|---|
| Donner à Hermes un accès shell ou au socket Docker | ❌ Un agent piloté par un LLM cloud avec des droits d'écriture sur le serveur |
| Faire appeler `/api/chat` par Hermes (deux LLM à la suite) | ❌ Le petit modèle local répond lentement (~30 s) et moins bien que le LLM de Hermes |
| **Exposer les 4 outils de l'agent en MCP** | ✅ Mêmes outils, même liste blanche, en lecture seule |

## Décision

Le backend expose ses outils sur `POST /api/mcp` avec le SDK officiel MCP (`@modelcontextprotocol/server`, transport *Streamable HTTP*) :

- **Une seule source de vérité** : un schéma Zod par outil produit le JSON Schema donné à Ollama et aux clients MCP. Ajouter un outil l'ajoute aux deux.
- **Lecture seule** : les mêmes 4 outils que l'agent local, annotés `readOnlyHint`.
- **Sans session** : une instance par requête, réponses JSON simples (pas de flux SSE à garder ouvert derrière nginx).
- **Jeton Bearer** (`MCP_TOKEN`) comparé à temps constant. Sans jeton configuré, la route n'existe pas (404) : la fonctionnalité est désactivée par défaut.
- Hermes, sur l'hôte, passe par nginx (`localhost:8080`) : aucun nouveau port.

## Conséquences

- Le reste de l'application reste sans authentification (ADR 0002). `/api/mcp` en a une parce qu'un client automatisé, un autre agent, l'appelle en boucle : le jeton limite qui peut le faire.
- **Les résultats des outils partent chez le fournisseur du LLM de Hermes** (cloud) : ressources, état des services, liste des conteneurs, et jusqu'à 40 lignes de logs d'un conteneur. C'est une exception assumée au « rien ne sort de la maison » de l'ADR 0001, limitée à ce que je demande depuis Telegram. Le chat web, lui, reste 100 % local.
- Vérifié avec le client MCP officiel : initialisation, liste des 4 outils, appel de `get_system_resources`.
