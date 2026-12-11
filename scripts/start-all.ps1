param(
    [switch]$Worker,
    [string]$Service
)

$root = Split-Path $PSScriptRoot -Parent

if ($Worker) {
    Set-Location $root

    $env:JAVA_HOME = 'C:\Program Files\Java\jdk-25'
    $env:Path = "$env:JAVA_HOME\bin;$env:Path"

    . "$root\scripts\load-local-env.ps1"

    if ($Service -eq "frontend") {
        $env:Path = "C:\Program Files\nodejs;$env:Path"
        Set-Location "$root\frontend"
        npm run dev -- --host 127.0.0.1
        exit $LASTEXITCODE
    }

    $mavenCommand = "C:\Users\JIMI AZEDDINE\.m2\wrapper\dists\apache-maven-3.10.2\029671b4cede4cdd1ecdf50317a87c5a891b68e78ab1d012b4086b815835387d\bin\mvn.cmd"

    Set-Location $root
    & $mavenCommand -f "$root\$Service\pom.xml" spring-boot:run
    exit $LASTEXITCODE
}

$runtime = Join-Path $PSScriptRoot ".runtime"
New-Item -ItemType Directory -Force -Path $runtime | Out-Null

$pidFile = Join-Path $runtime "processes.json"

if (Test-Path $pidFile) {
    $oldProcesses = Get-Content $pidFile -Raw | ConvertFrom-Json
    $running = @($oldProcesses | Where-Object {
        Get-Process -Id $_.PID -ErrorAction SilentlyContinue
    })

    if ($running.Count -gt 0) {
        Write-Host "GestionPro semble deja demarre." -ForegroundColor Yellow
        Write-Host "Utilise scripts\stop-all.ps1 avant de le relancer."
        exit
    }
}

$services = @(
    "discovery-server",
    "user-service",
    "project-service",
    "task-service",
    "member-service",
    "api-gateway",
    "frontend"
)

$processes = @()

foreach ($name in $services) {
    Write-Host "Demarrage de $name ..." -ForegroundColor Cyan

    $arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Worker -Service $name"

    $process = Start-Process -FilePath "powershell.exe" `
        -ArgumentList $arguments `
        -PassThru

    $processes += [PSCustomObject]@{
        Service = $name
        PID = $process.Id
    }

    $processes | ConvertTo-Json | Set-Content $pidFile

    if ($name -eq "discovery-server") {
        Start-Sleep -Seconds 10
    } else {
        Start-Sleep -Seconds 4
    }
}

Write-Host "`nGestionPro : lancement demande !" -ForegroundColor Green
Write-Host "Eureka : http://localhost:8761"
Write-Host "Frontend : http://localhost:5173"
Write-Host "Gateway : http://localhost:8080"
Write-Host "`nLes fenetres PowerShell affichent les logs des services."
