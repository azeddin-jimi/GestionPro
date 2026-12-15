$ErrorActionPreference = 'Stop'

$repositoryRoot = Split-Path -Parent $PSScriptRoot
$environmentFile = Join-Path $repositoryRoot '.env'
$allowedVariables = @(
    'DB_USERNAME', 'DB_PASSWORD', 'JWT_SECRET', 'EUREKA_URL', 'VITE_API_URL',
    'GESTIONPRO_INITIAL_ADMIN_EMAIL', 'GESTIONPRO_INITIAL_ADMIN_PASSWORD',
    'GESTIONPRO_INITIAL_ADMIN_FIRST_NAME', 'GESTIONPRO_INITIAL_ADMIN_LAST_NAME',
    'GESTIONPRO_DEMO_PASSWORD', 'GESTIONPRO_INTERNAL_SERVICE_TOKEN'
)
$requiredVariables = @('DB_PASSWORD', 'JWT_SECRET')

if (-not (Test-Path -LiteralPath $environmentFile)) {
    throw 'Missing .env. Copy .env.example to .env and fill in the existing MySQL password and a JWT secret.'
}

foreach ($line in Get-Content -LiteralPath $environmentFile) {
    if ([string]::IsNullOrWhiteSpace($line) -or $line.TrimStart().StartsWith('#')) {
        continue
    }

    if ($line -notmatch '^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$') {
        throw 'Invalid .env line. Use KEY=value without quotes.'
    }

    $name = $Matches[1]
    if ($name -notin $allowedVariables) {
        throw "Unsupported .env variable: $name"
    }

    [Environment]::SetEnvironmentVariable($name, $Matches[2], 'Process')
}

foreach ($name in $requiredVariables) {
    if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($name, 'Process'))) {
        throw "Required .env variable is empty: $name"
    }
}

if ($env:JWT_SECRET.Length -lt 32) {
    throw 'JWT_SECRET must contain at least 32 characters.'
}

if ([string]::IsNullOrWhiteSpace($env:DB_USERNAME)) {
    $env:DB_USERNAME = 'gestionpro'
}

if ([string]::IsNullOrWhiteSpace($env:EUREKA_URL)) {
    $env:EUREKA_URL = 'http://localhost:8761/eureka/'
}

if ([string]::IsNullOrWhiteSpace($env:VITE_API_URL)) {
    $env:VITE_API_URL = 'http://localhost:8080'
}
