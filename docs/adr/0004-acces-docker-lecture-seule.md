# ADR 0004 · Accès à Docker via un proxy en lecture seule

**Statut** : proposée (étape 3)

## Contexte

Pour répondre à « quel conteneur a planté ? », l'agent doit lire l'état des conteneurs. La méthode habituelle est de monter `/var/run/docker.sock` dans le conteneur backend.

Problème : ce socket donne un accès **complet** à l'API Docker, même monté en `:ro` (le `:ro` empêche de modifier le fichier, pas d'envoyer des commandes). Avec lui, on peut lancer un conteneur privilégié qui monte `/` de la machine : c'est l'équivalent d'un accès root. Or l'agent est piloté par un LLM, qu'une question malveillante peut manipuler (*prompt injection*).

## Décision

Ne jamais donner le socket au backend. Ajouter un petit conteneur intermédiaire (un « socket proxy ») qui, lui, a le socket, et n'accepte que les requêtes de lecture (`GET /containers/...`). Le backend parle à ce proxy en HTTP, sur le réseau privé de Compose.

## Conséquences

- Même si l'agent est manipulé, il ne peut que lire l'état des conteneurs.
- Un conteneur de plus dans la stack. Le choix de l'image sera documenté à l'étape 3.
