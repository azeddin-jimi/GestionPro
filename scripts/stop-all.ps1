$runtime = Join-Path $PSScriptRoot ".runtime"
$pidFile = Join-Path $runtime "processes.json"

if (-not (Test-Path $pidFile)) {
    Write-Host "Aucun lancement GestionPro enregistre." -ForegroundColor Yellow
    exit
}

$processes = Get-Content $pidFile -Raw | ConvertFrom-Json

foreach ($item in $processes) {
    $process = Get-Process -Id $item.PID -ErrorAction SilentlyContinue

    if ($process) {
        Write-Host "Arret de $($item.Service) (PID $($item.PID))..." -ForegroundColor Cyan

        & taskkill.exe /PID $item.PID /T /F 2>$null | Out-Null
    }
}

Remove-Item $pidFile -Force -ErrorAction SilentlyContinue

Write-Host "`nGestionPro est arrete." -ForegroundColor Green
Write-Host "MySQL et les bases de donnees ne sont pas arretes."
