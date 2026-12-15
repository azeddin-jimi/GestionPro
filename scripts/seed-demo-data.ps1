param(
    [string]$ApiBaseUrl = "http://127.0.0.1:8080"
)

$ErrorActionPreference = "Stop"
$baseUri = [Uri]$ApiBaseUrl
if ($baseUri.Scheme -ne "http" -or $baseUri.Host -notin @("localhost", "127.0.0.1")) {
    throw "Les donnees de demonstration sont reservees a une API locale."
}

$environmentLoader = Join-Path $PSScriptRoot "load-local-env.ps1"
if (Test-Path -LiteralPath $environmentLoader) {
    . $environmentLoader
}

$demoPassword = $env:GESTIONPRO_DEMO_PASSWORD
$adminEmail = $env:GESTIONPRO_INITIAL_ADMIN_EMAIL
$adminPassword = $env:GESTIONPRO_INITIAL_ADMIN_PASSWORD
if ([string]::IsNullOrWhiteSpace($demoPassword) -or $demoPassword.Length -lt 8) {
    throw "Configurez GESTIONPRO_DEMO_PASSWORD (au moins 8 caracteres) dans .env."
}
if ([string]::IsNullOrWhiteSpace($adminEmail) -or [string]::IsNullOrWhiteSpace($adminPassword)) {
    throw "Configurez le compte initial ADMIN dans .env avant de lancer les donnees de demonstration."
}

$accounts = @(
    @{ nom = "Martin"; prenom = "Sophie"; email = "sophie.martin.demo@example.com"; role = "CHEF_PROJET"; lead = "sophie.martin.demo@example.com"; project = "Portail client collaboratif"; status = "EN_COURS" },
    @{ nom = "Bernard"; prenom = "Lucas"; email = "lucas.bernard.demo@example.com"; role = "MEMBRE"; lead = "sophie.martin.demo@example.com"; project = "Application mobile inventaire"; status = "PLANIFIE" },
    @{ nom = "Laurent"; prenom = "Ines"; email = "ines.laurent.demo@example.com"; role = "MEMBRE"; lead = "sophie.martin.demo@example.com"; project = "Suivi de stock intelligent"; status = "EN_PAUSE" },
    @{ nom = "Moreau"; prenom = "Adam"; email = "adam.moreau.demo@example.com"; role = "MEMBRE"; lead = "sophie.martin.demo@example.com"; project = "Automatisation de la facturation"; status = "TERMINE" },
    @{ nom = "El Amrani"; prenom = "Ahmed"; email = "ahmed.elamrani.demo@example.com"; role = "CHEF_PROJET"; lead = "ahmed.elamrani.demo@example.com"; project = "Refonte de l espace client"; status = "EN_COURS" },
    @{ nom = "Benali"; prenom = "Youssef"; email = "youssef.benali.demo@example.com"; role = "CHEF_PROJET"; lead = "youssef.benali.demo@example.com"; project = "Application de livraison locale"; status = "PLANIFIE" },
    @{ nom = "Alaoui"; prenom = "Ali"; email = "ali.alaoui.demo@example.com"; role = "MEMBRE"; lead = "ahmed.elamrani.demo@example.com"; project = "Gestion des commandes"; status = "EN_PAUSE" },
    @{ nom = "Berrada"; prenom = "Karim"; email = "karim.berrada.demo@example.com"; role = "MEMBRE"; lead = "ahmed.elamrani.demo@example.com"; project = "Lancement boutique en ligne"; status = "EN_COURS" },
    @{ nom = "Idrissi"; prenom = "Sara"; email = "sara.idrissi.demo@example.com"; role = "MEMBRE"; lead = "ahmed.elamrani.demo@example.com"; project = "Campagne marketing digitale"; status = "PLANIFIE" },
    @{ nom = "Bennani"; prenom = "Fatima"; email = "fatima.bennani.demo@example.com"; role = "MEMBRE"; lead = "youssef.benali.demo@example.com"; project = "Suivi de la formation"; status = "EN_PAUSE" },
    @{ nom = "Chraibi"; prenom = "Omar"; email = "omar.chraibi.demo@example.com"; role = "MEMBRE"; lead = "youssef.benali.demo@example.com"; project = "Gestion des ressources"; status = "EN_COURS" },
    @{ nom = "Mansouri"; prenom = "Nadia"; email = "nadia.mansouri.demo@example.com"; role = "MEMBRE"; lead = "youssef.benali.demo@example.com"; project = "Optimisation logistique"; status = "PLANIFIE" }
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
$adminAuth = Invoke-GestionProApi -Method "POST" -Path "/api/auth/login" -Token "" -Body @{
    email = $adminEmail
    password = $adminPassword
}
if ($adminAuth.user.role -ne "ADMIN") {
    throw "Le compte configure dans GESTIONPRO_INITIAL_ADMIN_EMAIL n'a pas le role ADMIN."
}

$sessions = @()
foreach ($account in $accounts) {
    $auth = Get-OrCreateDemoAccount -Account $account
    $sessions += [PSCustomObject]@{
        Account = $account
        Auth = $auth
        Project = $null
        Leader = $null
    }
}

$sessionsByEmail = @{}
foreach ($session in $sessions) {
    Invoke-GestionProApi -Method "PUT" -Path "/api/users/$($session.Auth.user.id)" -Token $adminAuth.token -Body @{
        nom = $session.Account.nom
        prenom = $session.Account.prenom
        telephone = $session.Auth.user.telephone
        role = $session.Account.role
        actif = $true
    } | Out-Null
    $session.Auth = Invoke-GestionProApi -Method "POST" -Path "/api/auth/login" -Token "" -Body @{
        email = $session.Account.email
        password = $demoPassword
    }
    $sessionsByEmail[$session.Account.email] = $session
}

$allProjects = @(Invoke-GestionProApi -Method "GET" -Path "/api/projects" -Token $adminAuth.token -Body $null)
foreach ($session in $sessions) {
    $leader = $sessionsByEmail[$session.Account.lead]
    $project = $allProjects | Where-Object { $_.nom -eq $session.Account.project } | Select-Object -First 1
    $projectEnd = if ($session.Account.status -eq "TERMINE") { $today.AddDays(-1) } else { $today.AddDays(45) }
    $projectBody = @{
        nom = $session.Account.project
        description = "Espace d'equipe pour $($session.Account.project), avec suivi des livrables et des echeances."
        dateDebut = $today.AddDays(-30).ToString("yyyy-MM-dd")
        dateFin = $projectEnd.ToString("yyyy-MM-dd")
        statut = $session.Account.status
        ownerId = $leader.Auth.user.id
    }
    if ($project) {
        $project = Invoke-GestionProApi -Method "PUT" -Path "/api/projects/$($project.id)" -Token $adminAuth.token -Body $projectBody
    } else {
        $project = Invoke-GestionProApi -Method "POST" -Path "/api/projects" -Token $adminAuth.token -Body $projectBody
        $allProjects += $project
    }
    $session.Project = $project
    $session.Leader = $leader
}

$azeddine = $null
if ($sessions.Count -gt 0) {
    $knownUsers = @(Invoke-GestionProApi -Method "GET" -Path "/api/users/options" -Token $adminAuth.token -Body $null)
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

foreach ($owner in $sessions) {
    $projectId = $owner.Project.id
    $members = @(Invoke-GestionProApi -Method "GET" -Path "/api/projects/$projectId/members" -Token $adminAuth.token -Body $null)
    $candidates = @($sessions | ForEach-Object {
        [PSCustomObject]@{
            userId = $_.Auth.user.id
            roleProjet = if ($_.Auth.user.id -eq $owner.Leader.Auth.user.id) { "RESPONSABLE" } else { "MEMBRE" }
        }
    })
    if ($azeddine) {
        $candidates += [PSCustomObject]@{ userId = $azeddine.id; roleProjet = "MEMBRE" }
    }

    foreach ($candidate in $candidates) {
        $existingMember = $members | Where-Object { $_.userId -eq $candidate.userId } | Select-Object -First 1
        if ($existingMember) {
            if ($existingMember.roleProjet -ne $candidate.roleProjet) {
                Invoke-GestionProApi -Method "PUT" -Path "/api/projects/$projectId/members/$($candidate.userId)" -Token $adminAuth.token -Body @{
                    roleProjet = $candidate.roleProjet
                } | Out-Null
            }
            continue
        }

        Invoke-GestionProApi -Method "POST" -Path "/api/projects/$projectId/members" -Token $adminAuth.token -Body @{
            userId = $candidate.userId
            roleProjet = $candidate.roleProjet
        } | Out-Null
    }
}

$allTasks = @(Invoke-GestionProApi -Method "GET" -Path "/api/tasks" -Token $adminAuth.token -Body $null)
foreach ($session in $sessions) {
    $templates = if ($session.Account.status -eq "TERMINE") {
        $taskTemplates | ForEach-Object { @{ titre = $_.titre; priorite = $_.priorite; statut = "DONE"; dueIn = $_.dueIn; progress = 100 } }
    } else {
        $taskTemplates
    }
    foreach ($template in $templates) {
        $title = "$($session.Account.prenom) - $($template.titre)"
        $existingTask = $allTasks | Where-Object {
            $_.projectId -eq $session.Project.id -and $_.titre -eq $title
        } | Select-Object -First 1
        $taskStart = if ($template.dueIn -lt -1) { $today.AddDays($template.dueIn - 7) } else { $today.AddDays(-1) }
        $taskBody = @{
            titre = $title
            description = "Livrable de demonstration pour $($session.Project.nom)."
            priorite = $template.priorite
            statut = $template.statut
            dateDebut = $taskStart.ToString("yyyy-MM-dd")
            dateEcheance = $today.AddDays($template.dueIn).ToString("yyyy-MM-dd")
            pourcentageAvancement = $template.progress
            projectId = $session.Project.id
            assignedUserId = $session.Auth.user.id
        }
        if ($existingTask) {
            Invoke-GestionProApi -Method "PUT" -Path "/api/tasks/$($existingTask.id)" -Token $adminAuth.token -Body $taskBody | Out-Null
        } else {
            $createdTask = Invoke-GestionProApi -Method "POST" -Path "/api/tasks" -Token $adminAuth.token -Body $taskBody
            $allTasks += $createdTask
        }
    }
}

Write-Host "Donnees de demonstration ajoutees ou synchronisees dans MySQL."
Write-Host "12 comptes de demonstration; mot de passe defini localement via GESTIONPRO_DEMO_PASSWORD."
foreach ($session in $sessions) {
    Write-Host "$($session.Account.prenom) $($session.Account.nom) [$($session.Account.role)]: $($session.Account.email) - Projet: $($session.Project.nom)"
}
