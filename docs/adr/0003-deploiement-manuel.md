# ADR 0003 · Déploiement manuel par SSH

**Statut** : acceptée

## Contexte

Il faut mettre à jour la stack sur le Hystou après chaque changement. Un déploiement automatique demanderait soit d'ouvrir un accès entrant vers la machine, soit d'y installer un runner GitHub Actions. Or un runner auto-hébergé sur un repo **public** est dangereux : une pull request venant d'un fork pourrait exécuter du code sur la machine.

## Décision

La CI (GitHub Actions) vérifie tout automatiquement. Le déploiement se fait à la main, une fois la CI verte :

```bash
ssh julien@192.168.1.95
cd ~/homelab-ops-agent && git pull && docker compose up -d --build
```

## Conséquences

- Aucun port entrant ouvert, aucun outil supplémentaire à apprendre ou maintenir.
- Le déploiement n'est pas automatique : acceptable pour un seul serveur et un seul développeur.
- Rollback simple : `git checkout <commit précédent>` puis `docker compose up -d --build`.
