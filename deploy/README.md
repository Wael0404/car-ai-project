# Mise en production — Oracle Cloud « Always Free »

Tout tourne sur un seul serveur avec Docker : l'API, le worker (les recherches
de Robi), PostgreSQL, Redis, et Caddy pour le HTTPS (certificat automatique).
Le même dossier marche sur n'importe quel serveur Ubuntu (VPS payant compris).

## 1. Créer le compte Oracle

1. https://www.oracle.com/cloud/free/ → **Start for free**.
2. Une carte bancaire est demandée pour vérifier l'identité (rien n'est débité).
3. **Région d'origine (Home Region)** : choisis une région proche de la Tunisie,
   par exemple *France South (Marseille)*, *France Central (Paris)*,
   *Italy North (Milan)* ou *Spain Central (Madrid)*.
   ⚠️ Elle ne peut plus être changée, et les ressources gratuites n'existent que là.
4. Conseillé : **Facturation → Mettre à niveau vers « Pay As You Go »**.
   Les ressources « Always Free » restent gratuites, mais Oracle n'arrête plus
   les serveurs qu'il juge « inactifs » (ce qui arrive aux comptes gratuits
   quand l'app a encore peu d'utilisateurs). Crée aussi une **alerte de budget**
   (ex. 1 €) pour être prévenu si quelque chose devenait payant.

## 2. Créer le serveur

Menu ☰ → **Compute → Instances → Create instance** :

| Champ | Valeur |
|---|---|
| Image | **Canonical Ubuntu 24.04** |
| Shape | **Ampere → VM.Standard.A1.Flex**, 2 OCPU, 12 Go de RAM |
| Réseau | Créer un nouveau réseau (VCN) avec sous-réseau **public**, adresse IPv4 publique : **oui** |
| Clés SSH | **Generate a key pair for me** → télécharge la clé privée et garde-la précieusement |
| Boot volume | 100 Go (le gratuit va jusqu'à 200 Go au total) |

Si Oracle répond « Out of capacity », réessaie plus tard ou choisis un autre
« Availability domain ». Note l'**adresse IP publique** du serveur.

## 3. Ouvrir les ports 80 et 443

**a) Dans Oracle** : Networking → Virtual cloud networks → ton VCN →
Security Lists → *Default Security List* → **Add Ingress Rules** :
- Source CIDR `0.0.0.0/0`, protocole TCP, port de destination `80`
- Source CIDR `0.0.0.0/0`, protocole TCP, port de destination `443`

**b) Sur le serveur** (étape 5), car les images Ubuntu d'Oracle bloquent tout sauf SSH :

```sh
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

## 4. Nom de domaine

Le domaine gratuit **`robicar.duckdns.org`** est déjà créé (compte DuckDNS
connecté avec Google). Il pointe pour l'instant sur `127.0.0.1` : sur
https://www.duckdns.org, remplace « current ip » par l'IP publique du serveur
Oracle, puis clique **update ip**. Ne partage jamais le *token* affiché sur la page.

Plus tard, avec un vrai domaine (ex. `robicar.tn`) : enregistrement **A**
`api.robicar.tn` → l'IP du serveur, puis change `API_DOMAIN` dans `.env` et
`EXPO_PUBLIC_API_URL` dans `apps/mobile/eas.json`.

## 5. Se connecter au serveur

Depuis PowerShell sur ton PC :

```powershell
ssh -i C:\chemin\vers\ta-cle.key ubuntu@IP_DU_SERVEUR
```

Si Windows refuse la clé (« UNPROTECTED PRIVATE KEY FILE ») :

```powershell
icacls C:\chemin\vers\ta-cle.key /inheritance:r /grant:r "$($env:USERNAME):R"
```

## 6. Installer Docker et récupérer le code

```sh
sudo apt update && sudo apt install -y docker.io docker-compose-v2 git
sudo usermod -aG docker ubuntu
exit
```

Reconnecte-toi (étape 5), puis :

```sh
git clone https://github.com/Wael0404/car-ai-project.git
cd car-ai-project/deploy
```

Si le dépôt est privé, Git demande un identifiant : ton nom GitHub, et comme mot
de passe un **token** (GitHub → Settings → Developer settings → Personal access
tokens → Fine-grained, accès en lecture seule à ce dépôt).

## 7. Configurer

```sh
cp .env.example .env
openssl rand -hex 24      # → POSTGRES_PASSWORD
openssl rand -base64 48   # → JWT_SECRET
nano .env
```

Remplis : `API_DOMAIN`, `POSTGRES_PASSWORD`, `JWT_SECRET`, `ANTHROPIC_API_KEY`,
`SMTP_URL`, `MAIL_FROM` (et `HF_TOKEN` si tu utilises la 3D).
Enregistre avec Ctrl+O, Entrée, puis quitte avec Ctrl+X.

## 8. Démarrer

```sh
docker compose up -d --build
```

La première fois prend 5 à 10 minutes. Ensuite :

```sh
docker compose ps                       # tout doit être "running" (migrate : "exited (0)")
curl https://API_DOMAIN/health          # → {"ok":true}
docker compose logs -f api worker       # les journaux (Ctrl+C pour sortir)
```

Les migrations de la base s'appliquent toutes seules à chaque démarrage.

## 9. Sauvegardes

Chaque nuit : la base + les photos, gardées 14 jours dans `deploy/backups/`.

```sh
chmod +x ~/car-ai-project/deploy/backup.sh
crontab -e
```

Ajoute la ligne :

```
30 3 * * * /home/ubuntu/car-ai-project/deploy/backup.sh >> /home/ubuntu/backup.log 2>&1
```

De temps en temps, copie-les sur ton PC (une sauvegarde sur le même serveur ne
protège pas si le serveur disparaît) :

```powershell
scp -i C:\chemin\vers\ta-cle.key -r ubuntu@IP_DU_SERVEUR:car-ai-project/deploy/backups .
```

## 10. Mettre à jour le serveur

Après chaque changement poussé sur GitHub :

```sh
cd ~/car-ai-project && git pull && cd deploy && docker compose up -d --build
```

## 11. L'app mobile

Une fois `https://API_DOMAIN/health` qui répond, l'app de production doit
utiliser `https://API_DOMAIN/v1` : à mettre dans `apps/mobile/eas.json`
(profil `production`), avec les identifiants AdMob, puis
`npx eas-cli@latest build --platform android --profile production`.
