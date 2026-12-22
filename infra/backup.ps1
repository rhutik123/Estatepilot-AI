param(
    [string]$Container = "estatepilot-postgres",
    [string]$User = "estatepilot",
    [string]$Database = "estatepilot",
    [string]$OutputDir = ".\backups"
)

New-Item -ItemType Directory -Force $OutputDir | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$target = Join-Path $OutputDir "estatepilot-$stamp.dump"

docker exec $Container pg_dump -U $User -Fc $Database > $target
if ($LASTEXITCODE -ne 0) {
    throw "Backup failed for $Database"
}
Write-Output "Backup written to $target"
