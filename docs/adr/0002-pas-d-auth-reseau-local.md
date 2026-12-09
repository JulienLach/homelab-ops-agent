# ADR 0002 · Pas d'authentification en v1, réseau local uniquement

**Statut** : acceptée

## Contexte

L'interface n'est utilisée que par moi, depuis mon réseau local. Une authentification (comptes, JWT, base de données) doublerait la taille du projet.

## Décision

Pas d'authentification en v1. La sécurité repose sur le réseau : seul le port 8080 de nginx est publié, et il n'est **jamais** redirigé depuis la box vers Internet.

## Conséquences

- Toute personne sur le réseau local peut utiliser l'agent. C'est acceptable car il est en lecture seule (voir ADR 0004).
- **Règle** : avant toute exposition sur Internet, ajouter une authentification (JWT en cookie httpOnly) **et** HTTPS. Un LLM sur CPU ouvert à tous serait saturé en quelques minutes.
