# Serveur sur le PC (gratuit)

En attendant un vrai serveur, le PC sert l'app à l'adresse fixe
**https://motion-footpath-juncture.ngrok-free.dev** (domaine gratuit ngrok).

Tout tourne dans Docker et redémarre seul : base de données, Redis, API,
worker (les recherches de Robi) et le tunnel ngrok.

## Démarrer / arrêter

Depuis le dossier du projet :

```powershell
docker compose --profile server up -d --build     # démarrer (ou après un changement de l'API)
docker compose --profile server ps                # état (migrate : "Exited (0)" est normal)
docker compose --profile server logs -f api worker tunnel
docker compose --profile server stop              # arrêter
```

La clé ngrok (`NGROK_AUTHTOKEN`) est dans le fichier `.env` à la racine du
projet, jamais envoyé sur GitHub. Les réglages de l'API restent dans
`apps/api/.env` (Docker y remplace seulement les adresses de la base, de Redis
et des fichiers).

## Conditions

- Le PC doit rester allumé, branché, avec ta session Windows ouverte
  (Docker Desktop démarre à l'ouverture de session). Sur secteur, Windows ne se
  met plus en veille, même écran fermé.
- Limites du gratuit ngrok : environ 20 000 requêtes et 1 Go de trafic par
  mois (voir https://dashboard.ngrok.com/usage). Au-delà : un vrai serveur
  (voir [README.md](README.md)) ou un domaine à quelques euros avec un tunnel
  Cloudflare (sans limite).
- Ce serveur est en mode développement : les vidéos de test du build de
  développement donnent des jetons. À couper (`ALLOW_DEV_REWARDS=false`) avant
  d'ouvrir l'app au public.
