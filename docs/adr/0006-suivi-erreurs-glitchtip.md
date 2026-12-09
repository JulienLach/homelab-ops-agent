# ADR 0006 · Suivi d'erreurs auto-hébergé avec GlitchTip et le SDK Sentry

**Statut** : acceptée

## Contexte

Le projet doit remonter ses erreurs (backend et navigateur) vers un outil de suivi, avec la trace complète et le contexte de la requête. Le standard du marché est **Sentry**. Contraintes du projet : tout auto-héberger sur le Hystou (pas de compte chez un service externe), avec 16 Go de RAM déjà partagés entre Ollama (environ 4 Go pour Qwen 3.5 4B), Orca et Hermes.

| Option | Prérequis (docs officielles) | Verdict |
|---|---|---|
| Sentry SaaS (sentry.io) | Un compte externe | ❌ Contrainte : rien hors de la maison |
| Sentry auto-hébergé | 4 CPU, **16 Go de RAM + 16 Go de swap** (32 Go recommandés), 20 Go de disque, CPU avec AVX2, des dizaines de conteneurs | ❌ Il faudrait la machine entière |
| **GlitchTip** | PostgreSQL 14+ et **un seul service**, **512 Mo de RAM** recommandés | ✅ |
| OpenTelemetry + Grafana | Collecteur, stockage, Grafana | Pour les métriques et les traces, pas pour le suivi d'erreurs. Plus de briques |

## Décision

GlitchTip, open source et **compatible avec le protocole de Sentry**. Le code utilise le **SDK officiel de Sentry** (`@sentry/node`, `@sentry/react`) : seul le DSN pointe vers GlitchTip. Passer un jour à Sentry, SaaS ou auto-hébergé, ne demanderait que de changer le DSN.

Configuration choisie pour rester léger et fermé :

- `SERVER_ROLE: all_in_one` : serveur web et worker dans un seul conteneur.
- Pas de Valkey (`VALKEY_URL: ""`) : la file de tâches et le cache passent par PostgreSQL.
- Fonctions inutilisées désactivées : surveillance de disponibilité et ingestion de logs.
- `ENABLE_USER_REGISTRATION: False` : seul le premier compte peut s'inscrire.
- PostgreSQL 18 avec mot de passe, sur un réseau Docker interne que seul GlitchTip voit.
- Le backend envoie ses erreurs par le réseau Docker (`glitchtip:8000`). Le navigateur passe par le port 8000 publié sur le LAN, autorisé dans la CSP de nginx.

## Conséquences

- Les erreurs restent sur le Hystou, comme les questions posées au LLM (ADR 0001).
- Deux conteneurs et environ 0,5 Go de RAM de plus.
- Vérifié en local : une erreur 503 du chat (Ollama injoignable) est bien envoyée par le SDK au point d'entrée `/api/<projet>/envelope/` que GlitchTip implémente.
- GlitchTip est moins connu que Sentry. Le savoir-faire montré reste celui de Sentry : instrumentation avec son SDK, DSN, projets séparés pour le backend et le frontend.
- Le DSN du front contient l'IP du serveur : si elle change (DHCP), il faut mettre à jour `GLITCHTIP_DOMAIN` et le DSN, puis reconstruire le front.
