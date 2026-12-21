# Deploy rag-frontend (Angular statico) su IIS: backup, copia senza web.config, health check.
param(
    [Parameter(Mandatory = $true)][string]$Source,
    [string]$Destination = "C:\inetpub\rag-frontend",
    [string]$BackupRoot = "C:\inetpub\rag-backups",
    [string]$HealthUrl = "http://localhost:5005/"
)

$ErrorActionPreference = "Stop"
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backup = Join-Path $BackupRoot "frontend-$stamp"

if (-not (Test-Path (Join-Path $Source "index.html"))) {
    throw "index.html non trovato in $Source : percorso dist da verificare"
}

New-Item -ItemType Directory -Force -Path $backup | Out-Null
robocopy $Destination $backup /E /XF web.config /NFL /NDL /NJH /NJS | Out-Null
if ($LASTEXITCODE -ge 8) { throw "Backup fallito (robocopy $LASTEXITCODE)" }

robocopy $Source $Destination /MIR /XF web.config /NFL /NDL /NJH /NJS | Out-Null
if ($LASTEXITCODE -ge 8) { throw "Copia fallita (robocopy $LASTEXITCODE)" }

$r = Invoke-WebRequest -Uri $HealthUrl -UseBasicParsing -TimeoutSec 10
if ($r.StatusCode -ge 400) { throw "Health check fallito: $($r.StatusCode) su $HealthUrl" }

Write-Host "Frontend OK ($($r.StatusCode)). Backup: $backup"
# robocopy esce con 1 quando ha copiato file: senza exit esplicito
# PowerShell riporta quel codice e GitHub Actions segna lo step fallito.
exit 0
