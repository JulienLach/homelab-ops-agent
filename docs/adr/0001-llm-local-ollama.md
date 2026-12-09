# ADR 0001 · LLM local avec Ollama

**Statut** : acceptée

## Contexte

L'agent a besoin d'un modèle de langage. Les API (OpenAI, Anthropic...) sont payantes à l'usage, et les questions envoyées contiennent l'état de ma machine (noms de services, logs).

## Décision

Faire tourner le modèle **en local** avec Ollama, dans un conteneur Docker, sur le CPU du mini-PC. Modèle par défaut : `qwen3.5:4b-q4_K_M` (3,3 Go), qui sait faire du tool calling. Le modèle se change avec la variable `OLLAMA_MODEL`, sans toucher au code.

## Choix du modèle (mesuré sur le Hystou, 8 CPU, 16 Go de RAM)

Trois questions posées à l'agent après chaque changement. Toutes nécessitent un outil.

| Question | `llama3.2:3b` (2 Go) | `qwen3.5:4b-q4_K_M` (3,3 Go) |
|---|---|---|
| « Un conteneur est-il en panne ? » | ❌ Bon outil appelé, puis sortie `docker ps` **inventée** (43 s) | ✅ « Aucun conteneur en panne, les 4 fonctionnent normalement » (33 s) |
| « Hermes et Orca tournent ? » | ✅ après correction du format des outils (10 s) | ✅ (29 s) |
| « Combien de RAM libre ? » | ✅ (6 s) | ✅ 9,7 Go sur 15,8 Go (29 s) |

Le modèle de 3B choisit bien ses outils mais hallucine quand il doit résumer une liste. Le Qwen 3.5 de 4B, plus récent, répond juste aux trois questions, en environ 30 s sur CPU. Deux réglages sont nécessaires : `think: false` (les modèles Qwen 3.5 « réfléchissent » par défaut, trop lent sur CPU) et la version quantifiée `q4_K_M` (3,3 Go au lieu de 4 Go pour le tag par défaut).

## Conséquences

- Coût : 0 €. Aucune donnée ne quitte la machine.
- Réponses lentes (environ 30 s par question sur CPU) : budget de 100 s par question, timeout de 120 s côté nginx et rate limit sur l'API.
- Un petit modèle se trompe plus qu'un gros : l'agent est cadré (outils en liste blanche, 4 tours max, résultats d'outils explicites) et chaque changement de modèle se valide avec les mêmes questions.
