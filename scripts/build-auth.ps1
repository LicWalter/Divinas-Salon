$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$work = Join-Path $root '.local/auth-build'
New-Item -ItemType Directory -Force -Path $work | Out-Null
function Get-VerifiedSource([string]$Uri, [string]$File, [string]$Checksum) {
  if (!(Test-Path -LiteralPath $File)) { Invoke-WebRequest -UseBasicParsing $Uri -OutFile $File }
  $stream = [IO.File]::OpenRead((Resolve-Path -LiteralPath $File).Path)
  $sha = [Security.Cryptography.SHA256]::Create()
  try {
    $actual = [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '')
    if ($actual -ne $Checksum) { throw "Checksum incorrecto de $File" }
  } finally { $sha.Dispose(); $stream.Dispose() }
}
Push-Location $work
try {
  Get-VerifiedSource 'https://go.dev/dl/go1.27.5.windows-amd64.zip' 'go.zip' 'd32fac0b088b92c35df5c230fd5e8a71f3b68c5196c5c53dd349cbcb989e1847'
  if (!(Test-Path 'go/bin/go.exe')) { tar.exe -xf go.zip }
  Get-VerifiedSource 'https://codeload.github.com/supabase/auth/tar.gz/refs/tags/v2.200.0' 'auth.tar.gz' '17C4C5795F37BB3EA434826F0CB356C81F686AB09AA18F2C28E68E6C9867458A'
  tar.exe -xf auth.tar.gz
  if ($LASTEXITCODE -ne 0) { throw 'Error al extraer Supabase Auth' }
  Set-Location auth-2.200.0
  # El servidor de desarrollo usa un único socket. SO_REUSEPORT solo existe en Unix.
  $source = Get-Content 'cmd/serve_cmd.go' -Raw
  $first = $source.IndexOf('lc := net.ListenConfig{')
  $last = $source.IndexOf('listener, err := lc.Listen(')
  if ($first -lt 0 -or $last -le $first) { throw 'Revisa la versión de Supabase Auth' }
  $source = $source.Substring(0,$first) + 'lc := net.ListenConfig{}' + [Environment]::NewLine + $source.Substring($last)
  [IO.File]::WriteAllText((Resolve-Path 'cmd/serve_cmd.go').Path, $source.Replace('"syscall"', '').Replace('"golang.org/x/sys/unix"', ''))
  $env:GOPATH="$work/gopath"
  $env:GOCACHE="$work/cache"
  $env:CGO_ENABLED='0'
  $env:GOTOOLCHAIN='local'
  & "$work/go/bin/go.exe" build -mod=readonly -trimpath -o "$root/.local/supabase-auth.exe" .
  if ($LASTEXITCODE -ne 0) { throw 'Falló la compilación de Auth' }
} finally { Pop-Location }
