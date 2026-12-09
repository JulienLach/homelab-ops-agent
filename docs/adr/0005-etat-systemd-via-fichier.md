# ADR 0005 · État des services systemd via un fichier écrit par un timer

**Statut** : acceptée

## Contexte

Orca ADE server et Hermes tournent sur le Hystou en **services systemd utilisateur**, pas dans Docker. Le tableau de bord et l'agent doivent savoir s'ils sont actifs. Or un conteneur ne voit pas systemd. Les options :

1. Donner au conteneur l'accès au bus D-Bus de systemd : il pourrait alors aussi **arrêter ou redémarrer** des services. C'est trop de pouvoir pour un agent piloté par un LLM.
2. Activer l'API HTTP de Hermes pour la sonder : cela ouvre un accès réseau à un agent capable d'exécuter des commandes. C'est une surface d'attaque en plus, juste pour un voyant.
3. Faire écrire l'état par l'hôte lui-même dans un fichier que le conteneur lit.

## Décision

Option 3. Un script shell (`scripts/host-status.sh`), lancé toutes les 30 s par un timer systemd utilisateur, exécute `systemctl --user is-active` sur chaque service et écrit le résultat dans `host-status/services.json`. Ce dossier est monté **en lecture seule** dans le backend.

Le backend considère l'information périmée au-delà de 2 minutes : le service passe alors en état `unknown`, plutôt que d'afficher un état faux. Quand un service a un port HTTP (Orca), le backend le sonde en plus via `host.docker.internal`. Avec ufw actif, cette sonde demande une règle qui n'ouvre le port qu'aux réseaux Docker (voir le runbook).

## Conséquences

- Le conteneur n'a aucun pouvoir sur systemd, et aucun port n'est ouvert.
- Uniquement des outils standards : bash, systemd, un fichier JSON.
- Le timer est à installer une fois sur l'hôte (voir le runbook). S'il n'est pas installé, le tableau de bord l'indique.
- Ajouter un service à surveiller = ajouter une ligne dans `scripts/host-status.sh`.
