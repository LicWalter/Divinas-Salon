$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../.local')).Path
$pidFile = Join-Path $root 'auth.pid'
if (Test-Path -LiteralPath $pidFile) {
  $service = Get-Process -Id ([int](Get-Content $pidFile)) -ErrorAction SilentlyContinue
  if ($service -and $service.Path -eq (Join-Path $root 'supabase-auth.exe')) {
    Stop-Process -InputObject $service
  }
}
