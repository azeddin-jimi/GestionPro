param(
    [string]$ApiBaseUrl = "http://127.0.0.1:8080"
)

$ErrorActionPreference = "Stop"
$baseUri = [Uri]$ApiBaseUrl
if ($baseUri.Scheme -ne "http" -or $baseUri.Host -notin @("localhost", "127.0.0.1")) {
    throw "Les donnees de demonstration sont reservees a une API locale."
}

$demoPassword = "123456789"
$accounts = @(
    @{ nom = "Martin"; prenom = "Sophie"; email = "sophie.martin.demo@example.com"; project = "Portail client collaboratif"; status = "EN_COURS" },
    @{ nom = "Bernard"; prenom = "Lucas"; email = "lucas.bernard.demo@example.com"; project = "Application mobile inventaire"; status = "PLANIFIE" },
    @{ nom = "Laurent"; prenom = "Ines"; email = "ines.laurent.demo@example.com"; project = "Suivi de stock intelligent"; status = "EN_PAUSE" },
    @{ nom = "Moreau"; prenom = "Adam"; email = "adam.moreau.demo@example.com"; project = "Automatisation de la facturation"; status = "TERMINE" },
    @{ nom = "El Amrani"; prenom = "Ahmed"; email = "ahmed.elamrani.demo@example.com"; project = "Refonte de l espace client"; status = "EN_COURS" },
    @{ nom = "Benali"; prenom = "Youssef"; email = "youssef.benali.demo@example.com"; project = "Application de livraison locale"; status = "PLANIFIE" },
    @{ nom = "Alaoui"; prenom = "Ali"; email = "ali.alaoui.demo@example.com"; project = "Gestion des commandes"; status = "EN_PAUSE" },
    @{ nom = "Berrada"; prenom = "Karim"; email = "karim.berrada.demo@example.com"; project = "Lancement boutique en ligne"; status = "EN_COURS" },
    @{ nom = "Idrissi"; prenom = "Sara"; email = "sara.idrissi.demo@example.com"; project = "Campagne marketing digitale"; status = "PLANIFIE" },
    @{ nom = "Bennani"; prenom = "Fatima"; email = "fatima.bennani.demo@example.com"; project = "Suivi de la formation"; status = "EN_PAUSE" },
    @{ nom = "Chraibi"; prenom = "Omar"; email = "omar.chraibi.demo@example.com"; project = "Gestion des ressources"; status = "EN_COURS" },
    @{ nom = "Mansouri"; prenom = "Nadia"; email = "nadia.mansouri.demo@example.com"; project = "Optimisation logistique"; status = "PLANIFIE" }
)

function Invoke-GestionProApi {
    param(
        [string]$Method,
        [string]$Path,
        [string]$Token,
        [object]$Body
    )

    $headers = @{}
    if ($Token) {
        $headers.Authorization = "Bearer $Token"
    }

    $request = @{
        Uri = "$ApiBaseUrl$Path"
        Method = $Method
        Headers = $headers
        ErrorAction = "Stop"
    }
    if ($null -ne $Body) {
        $request.ContentType = "application/json"
        $request.Body = ConvertTo-Json -InputObject $Body -Depth 8
    }

    $response = Invoke-WebRequest @request
    if ([string]::IsNullOrWhiteSpace($response.Content)) {
        return $null
    }

    ConvertFrom-Json -InputObject $response.Content
}

function Get-OrCreateDemoAccount {
    param([hashtable]$Account)

    $credentials = @{ email = $Account.email; password = $demoPassword }
    try {
        return Invoke-GestionProApi -Method "POST" -Path "/api/auth/login" -Token "" -Body $credentials
    } catch {
        $statusCode = 0
        if ($_.Exception.Response -and $_.Exception.Response.StatusCode) {
            $statusCode = [int]$_.Exception.Response.StatusCode
        }
        if ($statusCode -ne 401) {
            throw
        }
    }

    Invoke-GestionProApi -Method "POST" -Path "/api/auth/register" -Token "" -Body @{
        nom = $Account.nom
        prenom = $Account.prenom
        email = $Account.email
        password = $demoPassword
        telephone = ""
    }
}

$today = (Get-Date).Date
$sessions = @()
foreach ($account in $accounts) {
    $auth = Get-OrCreateDemoAccount -Account $account
    $projects = @(Invoke-GestionProApi -Method "GET" -Path "/api/projects" -Token $auth.token -Body $null)
    $project = $projects | Where-Object { $_.nom -eq $account.project } | Select-Object -First 1

    if (-not $project) {
        $endDate = if ($account.status -eq "TERMINE") { $today.AddDays(-1) } else { $today.AddDays(45) }
        $project = Invoke-GestionProApi -Method "POST" -Path "/api/projects" -Token $auth.token -Body @{
            nom = $account.project
            description = "Espace de demonstration collaboratif GestionPro."
            dateDebut = $today.AddDays(-30).ToString("yyyy-MM-dd")
            dateFin = $endDate.ToString("yyyy-MM-dd")
            statut = $account.status
            ownerId = $auth.user.id
        }
    }

    $sessions += [PSCustomObject]@{
        Account = $account
        Auth = $auth
        Project = $project
    }
}

$azeddine = $null
if ($sessions.Count -gt 0) {
    $knownUsers = @(Invoke-GestionProApi -Method "GET" -Path "/api/users/options" -Token $sessions[0].Auth.token -Body $null)
    $azeddine = $knownUsers | Where-Object { $_.prenom -ieq "azeddine" -and $_.nom -ieq "jimi" } | Select-Object -First 1
}
if (-not $azeddine) {
    Write-Warning "Le compte Azeddine Jimi est introuvable; aucun doublon ne sera cree."
}

$taskTemplates = @(
    @{ titre = "Definir les objectifs"; priorite = "MEDIUM"; statut = "TODO"; dueIn = 2; progress = 10 },
    @{ titre = "Preparer le prototype"; priorite = "HIGH"; statut = "IN_PROGRESS"; dueIn = 8; progress = 45 },
    @{ titre = "Valider les parcours"; priorite = "MEDIUM"; statut = "IN_REVIEW"; dueIn = 1; progress = 85 },
    @{ titre = "Partager la premiere version"; priorite = "LOW"; statut = "DONE"; dueIn = -2; progress = 100 },
    @{ titre = "Finaliser les dependances"; priorite = "URGENT"; statut = "BLOCKED"; dueIn = 5; progress = 25 }
)

foreach ($session in $sessions) {
    $projectId = $session.Project.id
    $existingTasks = @(Invoke-GestionProApi -Method "GET" -Path "/api/tasks?projectId=$projectId" -Token $session.Auth.token -Body $null)
    $templates = if ($session.Account.status -eq "TERMINE") {
        $taskTemplates | ForEach-Object { @{ titre = $_.titre; priorite = $_.priorite; statut = "DONE"; dueIn = $_.dueIn; progress = 100 } }
    } else {
        $taskTemplates
    }

    foreach ($template in $templates) {
        $title = "$($session.Account.prenom) - $($template.titre)"
        if ($existingTasks | Where-Object { $_.titre -eq $title }) {
            continue
        }

        Write-Host "Creation de la tache: $title"
        $taskStart = if ($template.dueIn -lt -1) {
            $today.AddDays($template.dueIn - 7)
        } else {
            $today.AddDays(-1)
        }
        Invoke-GestionProApi -Method "POST" -Path "/api/tasks" -Token $session.Auth.token -Body @{
            titre = $title
            description = "Tache de demonstration pour $($session.Project.nom)."
            priorite = $template.priorite
            statut = $template.statut
            dateDebut = $taskStart.ToString("yyyy-MM-dd")
            dateEcheance = $today.AddDays($template.dueIn).ToString("yyyy-MM-dd")
            pourcentageAvancement = $template.progress
            projectId = $projectId
            assignedUserId = $session.Auth.user.id
        } | Out-Null
    }
}

foreach ($owner in $sessions) {
    $projectId = $owner.Project.id
    $members = @(Invoke-GestionProApi -Method "GET" -Path "/api/projects/$projectId/members" -Token $owner.Auth.token -Body $null)
    $candidates = @(
        $sessions |
            Where-Object { $_.Auth.user.id -ne $owner.Auth.user.id } |
            ForEach-Object {
                [PSCustomObject]@{ userId = $_.Auth.user.id; roleProjet = "MEMBRE" }
            }
    )
    if ($azeddine) {
        $candidates += [PSCustomObject]@{ userId = $azeddine.id; roleProjet = "RESPONSABLE" }
    }

    foreach ($candidate in $candidates) {
        if ($members | Where-Object { $_.userId -eq $candidate.userId }) {
            continue
        }

        Invoke-GestionProApi -Method "POST" -Path "/api/projects/$projectId/members" -Token $owner.Auth.token -Body @{
            userId = $candidate.userId
            roleProjet = $candidate.roleProjet
        } | Out-Null
    }
}

Write-Host "Comptes de demonstration crees/valides. Mot de passe local commun: $demoPassword"
foreach ($session in $sessions) {
    Write-Host "$($session.Account.prenom) $($session.Account.nom): $($session.Account.email) - Projet: $($session.Project.nom)"
}
