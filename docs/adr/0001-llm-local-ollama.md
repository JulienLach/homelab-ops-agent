# ADR 0001 · LLM local avec Ollama

**Statut** : acceptée

## Contexte

L'agent a besoin d'un modèle de langage. Les API (OpenAI, Anthropic...) sont payantes à l'usage, et les questions envoyées contiennent l'état de ma machine (noms de services, logs).

## Décision

Faire tourner le modèle **en local** avec Ollama, dans un conteneur Docker, sur le CPU du mini-PC. Modèle par défaut : `llama3.2:3b` (environ 2 Go), qui sait faire du tool calling. Le modèle se change avec la variable `OLLAMA_MODEL`, sans toucher au code.

## Conséquences

- Coût : 0 €. Aucune donnée ne quitte la machine.
- Réponses lentes (plusieurs secondes sur CPU) : timeouts larges côté nginx (120 s) et rate limit sur l'API.
- Un modèle de 3B paramètres se trompe plus qu'un gros modèle : l'agent doit être cadré (outils en liste blanche, nombre d'appels limité).
