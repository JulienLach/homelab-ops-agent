# ADR 0004 · Accès à Docker via un proxy en lecture seule

**Statut** : acceptée

## Contexte

Pour répondre à « quel conteneur a planté ? », l'agent doit lire l'état des conteneurs. La méthode habituelle est de monter `/var/run/docker.sock` dans le conteneur backend.

Problème : ce socket donne un accès **complet** à l'API Docker, même monté en `:ro` (le `:ro` empêche de modifier le fichier, pas d'envoyer des commandes). Avec lui, on peut lancer un conteneur privilégié qui monte `/` de la machine : c'est l'équivalent d'un accès root. Or l'agent est piloté par un LLM, qu'une question ou un log malveillant peut manipuler (*prompt injection*).

## Décision

Le backend n'a jamais le socket. Un conteneur intermédiaire, [`tecnativa/docker-socket-proxy`](https://github.com/Tecnativa/docker-socket-proxy) (un HAProxy préconfiguré), l'a à sa place et filtre les requêtes :

- `CONTAINERS=1` : autorise la lecture des conteneurs (liste, logs).
- `POST=0` (valeur par défaut) : seules les méthodes `GET` et `HEAD` passent. Impossible de lancer, arrêter ou supprimer quoi que ce soit.
- Le proxy est sur un réseau Docker **interne** (`docker-api`), partagé uniquement avec le backend, sans port publié.

Côté backend, `get_container_logs` n'accepte qu'un nom présent dans la liste des conteneurs : aucune URL n'est construite avec une valeur inventée par le modèle.

## Conséquences

- Même si l'agent est manipulé, il ne peut que lire l'état des conteneurs.
- Un conteneur de plus dans la stack.
- Les logs envoyés au modèle peuvent contenir des informations sensibles. C'est acceptable car le modèle est local (ADR 0001) : rien ne sort de la machine.
