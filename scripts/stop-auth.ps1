$ErrorActionPreference = 'Stop'
$root = Join-Path (Split-Path -Parent $PSScriptRoot) '.local'
$pidFile = Join-Path $root 'auth.pid'
if (Test-Path -LiteralPath $pidFile) {
  $service = Get-Process -Id ([int](Get-Content $pidFile)) -ErrorAction SilentlyContinue
  if ($service -and $service.Path -eq (Join-Path $root 'supabase-auth.exe')) {
    Stop-Process -InputObject $service
  }
}
