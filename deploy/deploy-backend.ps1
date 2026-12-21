# Deploy rag-backend su IIS: backup, app_offline, copia senza appsettings, health check.
# Da lanciare sul server (runner self-hosted). Rollback: ricopiare il backup con robocopy /MIR.
param(
    [Parameter(Mandatory = $true)][string]$Source,
    [string]$Destination = "C:\inetpub\rag-backend",
    [string]$BackupRoot = "C:\inetpub\rag-backups",
    [string]$HealthUrl = "http://localhost:5001/"
)

$ErrorActionPreference = "Stop"
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backup = Join-Path $BackupRoot "backend-$stamp"
$exclude = @("appsettings.json", "appsettings.Development.json", "appsettings.Production.json", "web.config", "app_offline.htm")

if (-not (Test-Path $Source)) { throw "Cartella di staging non trovata: $Source" }

New-Item -ItemType Directory -Force -Path $backup | Out-Null
robocopy $Destination $backup /E /XF $exclude /NFL /NDL /NJH /NJS | Out-Null
if ($LASTEXITCODE -ge 8) { throw "Backup fallito (robocopy $LASTEXITCODE)" }

# app_offline.htm ferma l'app ASP.NET Core e libera le DLL per la copia.
Set-Content -Path (Join-Path $Destination "app_offline.htm") -Value "Aggiornamento in corso" -Encoding ascii
Start-Sleep -Seconds 3

try {
    robocopy $Source $Destination /MIR /XF $exclude /NFL /NDL /NJH /NJS | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "Copia fallita (robocopy $LASTEXITCODE)" }
}
finally {
    Remove-Item (Join-Path $Destination "app_offline.htm") -Force -ErrorAction SilentlyContinue
}

# Health check con qualche tentativo: l'app deve ripartire.
for ($i = 1; $i -le 10; $i++) {
    try {
        $r = Invoke-WebRequest -Uri $HealthUrl -UseBasicParsing -TimeoutSec 10
        if ($r.StatusCode -lt 500) {
            Write-Host "Backend OK ($($r.StatusCode)). Backup: $backup"
            exit 0
        }
    } catch {
        if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -lt 500) {
            Write-Host "Backend risponde ($([int]$_.Exception.Response.StatusCode)). Backup: $backup"
            exit 0
        }
    }
    Start-Sleep -Seconds 3
}

throw "Health check fallito su $HealthUrl. Rollback dal backup: $backup"
