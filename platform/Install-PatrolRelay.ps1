param([Parameter(Mandatory=$true)][string]$Vps)
$ErrorActionPreference = 'Stop'
$address = [Net.IPAddress]::Parse($Vps)
if ($address.AddressFamily -ne 'InterNetwork') { throw 'Use the public IPv4 address of the VPS.' }
$target = 'root@' + $address.IPAddressToString
$tools = Join-Path $PSScriptRoot 'relay'
$profileDir = Join-Path $env:LOCALAPPDATA 'Patrol\Relay'
New-Item -ItemType Directory -Force $profileDir | Out-Null

# Send setup and receive the hosting identity over one authenticated SSH session.
# Only setup progress goes to the console. The VPS private key stays on the VPS.
$payload = @'
set -eu
setup_dir=$(mktemp -d)
trap 'rm -rf "$setup_dir"' EXIT
cd "$setup_dir"
cat > frps.toml <<'PATROL_CONFIG'
__CONFIG__
PATROL_CONFIG
(
__INSTALL__
) >&2
cat /etc/patrol-relay/relay.crt
cat /etc/patrol-relay/token
'@
$payload = $payload.Replace('__CONFIG__', [IO.File]::ReadAllText((Join-Path $tools 'frps.toml'))).Replace('__INSTALL__', [IO.File]::ReadAllText((Join-Path $tools 'install-relay.sh')))
$identity = @($payload | & ssh -T $target "tr -d '\r' | sh")
if ($LASTEXITCODE) { throw 'SSH login or VPS setup failed.' }
$first = [Array]::IndexOf($identity,'-----BEGIN CERTIFICATE-----')
$last = [Array]::IndexOf($identity,'-----END CERTIFICATE-----')
if ($first -lt 0 -or $last -le $first -or $identity[-1] -notmatch '^[0-9a-f]{64}$') { throw 'Incomplete relay identity from VPS.' }

$stage = Join-Path $profileDir ([Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $stage | Out-Null
try {
    $identity[$first..$last] | Set-Content (Join-Path $stage 'relay.crt') -Encoding ascii
    $identity[-1] | Set-Content (Join-Path $stage 'token') -Encoding ascii
    $zip = Join-Path $stage 'frp.zip'
    Invoke-WebRequest -UseBasicParsing 'https://github.com/fatedier/frp/releases/download/v0.72.0/frp_0.72.0_windows_amd64.zip' -OutFile $zip
    if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne '5197c1b69564089cdc229fc1260a0e25db1e722b1b7db45fe1542c3c43edf9ae') { throw 'frpc download checksum mismatch.' }
    Expand-Archive $zip $stage
    Copy-Item (Join-Path $stage 'frp_0.72.0_windows_amd64\frpc.exe') $stage
    Copy-Item (Join-Path $tools 'frpc.toml') $stage
    $env:PATROL_RELAY_HOST = $address.IPAddressToString
    Push-Location $stage
    try {
        & .\frpc.exe verify -c frpc.toml
        if ($LASTEXITCODE) { throw 'Invalid host relay configuration.' }
    } finally { Pop-Location }
    foreach ($file in 'frpc.exe','relay.crt','token','frpc.toml') {
        Copy-Item (Join-Path $stage $file) $profileDir -Force
    }
    Set-Content (Join-Path $profileDir 'address') $env:PATROL_RELAY_HOST -Encoding ascii
} finally { Remove-Item -LiteralPath $stage -Recurse -Force }
Write-Host "Relay installed. Friends join $Vps on UDP 8882."
