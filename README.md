# GestionPro

GestionPro est une application full-stack française de gestion de projets, tâches et membres. Elle fonctionne localement sur Windows avec MySQL, six services Spring Boot et le frontend React/Vite. Aucun conteneur n’est requis.

## Architecture

- Discovery Server Eureka — `8761`
- API Gateway — `8080`
- User Service — `8081`
- Project Service — `8082`
- Task Service — `8083`
- Member Service — `8084`
- Frontend React — `5173`
- MySQL — `3306`, avec une base par service métier

## Prérequis Windows

Installer Java 25, Maven, MySQL 8 et Node.js 22. Ouvrir PowerShell dans le dossier du dépôt et vérifier que les exécutables sont dans `PATH` :

```powershell
java -version
mvn -version
mysql --version
node --version
npm --version
```

Créer un fichier local `.env` à partir du modèle, puis y renseigner le mot de passe MySQL applicatif déjà utilisé et un secret JWT local d’au moins 32 caractères. Ne pas committer `.env` :

```powershell
Copy-Item .env.example .env
notepad .env
([guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N'))
```

La dernière commande génère une valeur à copier dans `JWT_SECRET`. Le script `scripts/load-local-env.ps1` charge `.env` dans le processus PowerShell courant sans afficher les secrets.

Pour initialiser un administrateur, renseigner également dans `.env` `GESTIONPRO_INITIAL_ADMIN_EMAIL` et `GESTIONPRO_INITIAL_ADMIN_PASSWORD` (au moins 12 caractères). Au démarrage, le User Service crée ce compte s’il n’existe pas, ou le promeut si nécessaire sans remplacer le mot de passe d’un compte déjà ADMIN; une inscription publique reste toujours `MEMBRE`. Garder ces identifiants hors du dépôt.

Un administrateur peut réinitialiser le mot de passe d’un compte via `PUT /api/users/{id}` en ajoutant `password` au profil; le mot de passe est encodé côté serveur et cette opération est refusée aux autres rôles. Réserver les mots de passe communs aux comptes locaux de démonstration.

Le `GESTIONPRO_INTERNAL_SERVICE_TOKEN` de `.env` protège les appels de notification et de recherche entre services. Il est généré localement, ignoré par Git et doit être chargé par `scripts/load-local-env.ps1` avant de démarrer ou redémarrer les services.

Les notifications sont stockées dans `gestionpro_users.notifications` et le frontend les actualise périodiquement. Les routes authentifiées sont `GET /api/notifications`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/{id}/read`, `PATCH /api/notifications/read-all` et `DELETE /api/notifications/{id}`. La recherche globale passe par `GET /api/search?q=...`; les résultats sont filtrés par les projets et tâches accessibles au rôle connecté.

Le tableau de bord ADMIN agrège les utilisateurs, projets, tâches et affectations depuis les API. `GET /api/members/statistics` est réservé au rôle ADMIN. La gestion des utilisateurs permet la recherche, les filtres, la pagination, la consultation des projets/tâches associés, la modification des rôles et statuts et la réinitialisation de mot de passe.

Le JDK Java 25 de l’environnement actuel se trouve dans `C:\Program Files\Java\jdk-25`. Dans chaque nouvelle fenêtre PowerShell utilisée pour lancer un service Java, sélectionner ce JDK (adapter le chemin si Java est installé ailleurs) :

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-25'
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
```

## 1. Démarrer MySQL et vérifier l’accès aux bases existantes

Dans PowerShell, trouver et démarrer le service MySQL installé :

Si Windows refuse le démarrage du service, relancer PowerShell en tant qu’administrateur.

```powershell
$mysqlService = Get-Service | Where-Object { $_.Name -like 'MySQL*' } | Select-Object -First 1
if ($null -eq $mysqlService) { throw 'Aucun service Windows MySQL trouvé.' }
if ($mysqlService.Status -ne 'Running') { Start-Service -Name $mysqlService.Name }
Get-Service -Name $mysqlService.Name
```

Les quatre bases existantes et l’utilisateur applicatif `gestionpro` sont conservés. Ne pas réinitialiser leurs mots de passe ni recréer les bases. Vérifier l’accès avec le mot de passe saisi dans `.env` :

```powershell
mysql -h 127.0.0.1 -u gestionpro -p gestionpro_users -e "SELECT DATABASE();"
```

Saisir le mot de passe MySQL existant à l’invite. Cette vérification ne modifie aucune donnée.

## 2. Démarrer les six services Spring Boot

Ouvrir une nouvelle fenêtre PowerShell pour chaque commande ci-dessous. Dans chaque fenêtre, exécuter les commandes suivantes avant la commande du service. Garder les fenêtres ouvertes.

```powershell
Set-Location (git rev-parse --show-toplevel)
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-25'
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
$maven = Get-Command mvn.cmd -ErrorAction SilentlyContinue
if ($maven) { $mavenCommand = $maven.Source }
else {
  $mavenCommand = Get-ChildItem "$env:USERPROFILE\.m2\wrapper\dists" -Filter mvn.cmd -File -Recurse -ErrorAction SilentlyContinue |
    Select-Object -First 1 -ExpandProperty FullName
}
if (-not $mavenCommand) { throw 'Maven is not installed or available in the local Maven wrapper cache.' }
. .\scripts\load-local-env.ps1
```

Démarrer Eureka en premier et attendre son interface sur `http://localhost:8761` :

```powershell
& $mavenCommand -pl discovery-server spring-boot:run
```

Démarrer ensuite les quatre services métier, chacun dans sa propre fenêtre :

```powershell
& $mavenCommand -pl user-service spring-boot:run
```

```powershell
& $mavenCommand -pl project-service spring-boot:run
```

```powershell
& $mavenCommand -pl task-service spring-boot:run
```

```powershell
& $mavenCommand -pl member-service spring-boot:run
```

Quand Eureka et les services métier sont démarrés, lancer la passerelle dans une autre fenêtre :

```powershell
& $mavenCommand -pl api-gateway spring-boot:run
```

Les services utilisent par défaut `localhost` pour MySQL et Eureka, et les ports listés dans l’architecture. Le Discovery Server ne s’enregistre pas lui-même dans Eureka ; les cinq autres applications doivent y apparaître.

## 3. Démarrer le frontend

Dans une nouvelle fenêtre PowerShell :

```powershell
Set-Location frontend
. ..\scripts\load-local-env.ps1
npm ci
npm run dev -- --host 127.0.0.1
```

Le frontend utilise `http://localhost:8080` comme URL de l’API par défaut. Pour changer cette URL, définir `VITE_API_URL` avant `npm run dev`.

## 4. Vérifications rapides

Depuis une autre fenêtre PowerShell ouverte à la racine du dépôt :

```powershell
$eureka = Invoke-RestMethod -Uri 'http://localhost:8761/eureka/apps' -Headers @{ Accept = 'application/json' }
$eureka.applications.application | Select-Object name
```

Tester une route du Gateway et le serveur frontend :

```powershell
$credentials = Get-Credential -Message 'Compte GestionPro'
$body = @{ email = $credentials.UserName; password = $credentials.GetNetworkCredential().Password } | ConvertTo-Json
$auth = Invoke-RestMethod -Method Post -Uri 'http://localhost:8080/api/auth/login' -ContentType 'application/json' -Body $body
$headers = @{ Authorization = "Bearer $($auth.token)" }
Invoke-RestMethod -Uri 'http://localhost:8080/api/projects' -Headers $headers
Invoke-WebRequest -Uri 'http://localhost:5173' | Select-Object StatusCode
```

URLs : application `http://localhost:5173`, API Gateway `http://localhost:8080`, Eureka `http://localhost:8761`.

## Arrêt

Dans chaque fenêtre de service/frontend, appuyer sur `Ctrl+C`. Arrêter MySQL seulement si nécessaire :

```powershell
$mysqlService = Get-Service | Where-Object { $_.Name -like 'MySQL*' } | Select-Object -First 1
if ($null -ne $mysqlService) { Stop-Service -Name $mysqlService.Name }
```

## Données de démonstration persistantes

Après le démarrage des six services, configurer `GESTIONPRO_DEMO_PASSWORD` dans `.env`, puis exécuter :

```powershell
.\scripts\seed-demo-data.ps1
```

Le seed exige un compte ADMIN configuré et n’accepte qu’une API HTTP sur `localhost` ou `127.0.0.1`. Il ajoute ou synchronise 12 comptes d’équipe, 12 projets, leurs rôles/membres et cinq tâches par projet dans les quatre bases MySQL existantes. Il ne supprime pas de lignes; les tâches terminées déterminent la progression des projets. Les comptes publics créés hors de ce seed reçoivent uniquement le rôle `MEMBRE`.

Le seed est idempotent et conserve les données après redémarrage. Pour tester avec plusieurs comptes, utiliser la même valeur locale de `GESTIONPRO_DEMO_PASSWORD` pour les 12 adresses affichées à la fin du script. Le bouton de cloche affiche les notifications persistantes du compte connecté et interroge le serveur à intervalles réguliers; les rappels d’échéances sont enregistrés côté serveur.
