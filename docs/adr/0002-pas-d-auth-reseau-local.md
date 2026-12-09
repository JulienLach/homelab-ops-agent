# ADR 0002 · Pas d'authentification en v1, réseau local uniquement

**Statut** : acceptée

## Contexte

L'interface n'est utilisée que par moi, depuis mon réseau local. Une authentification (comptes, JWT, base de données) doublerait la taille du projet.

## Décision

Pas d'authentification en v1. La sécurité repose sur le réseau : seul le port 8080 de nginx est publié, et il n'est **jamais** redirigé depuis la box vers Internet.

## Conséquences

- Toute personne sur le réseau local peut utiliser l'agent. C'est acceptable car il est en lecture seule (voir ADR 0004).
- **Piège Docker + ufw** : Docker écrit ses propres règles de pare-feu pour les ports publiés (`ports:` dans Compose), en amont d'ufw. Le port 8080 est donc ouvert au LAN **même si ufw ne l'autorise pas** : on ne peut pas compter sur ufw pour le fermer. Ce qui protège la stack, c'est de ne publier que ce port et de ne jamais le rediriger depuis la box.
- **Règle** : avant toute exposition sur Internet, ajouter une authentification (JWT en cookie httpOnly) **et** HTTPS. Un LLM sur CPU ouvert à tous serait saturé en quelques minutes.
