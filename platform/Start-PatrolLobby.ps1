[CmdletBinding(DefaultParameterSetName='Host')]
param(
    [Parameter(ParameterSetName='Host')][switch]$HostLobby,
    [Parameter(Mandatory=$true,ParameterSetName='Guest')][string]$Join,
    [ValidatePattern('^[a-zA-Z0-9_-]{1,20}$')][string]$Callsign='Pilot',
    [string]$StatusFile,
    [switch]$Check,
    [switch]$Menu
)
$ErrorActionPreference = 'Stop'
if ($Menu) {
    $action = Read-Host 'Patrol lobby  [H]ost  [J]oin  [I]nstall VPS relay'
    switch ($action) {
        'I' { & (Join-Path $PSScriptRoot 'Install-PatrolRelay.ps1') -Vps (Read-Host 'VPS IPv4 address'); return }
        'H' { & $PSCommandPath -HostLobby -Callsign (Read-Host 'Your callsign'); return }
        'J' { & $PSCommandPath -Join (Read-Host 'Relay IPv4 address') -Callsign (Read-Host 'Your callsign'); return }
        default { throw 'Enter H, J, or I.' }
    }
}
$clayCmd = Get-Command clay.exe -ErrorAction SilentlyContinue
$clay = if ($clayCmd) { $clayCmd.Source } else { Join-Path $env:LOCALAPPDATA 'Programs\Clay Engine\clay.exe' }
$game = Split-Path $PSScriptRoot -Parent
$package = Join-Path $game 'Online\Patrol Lobby.claypkg'
$portable = Test-Path -LiteralPath $package
if ($portable) { $clay=Join-Path $game 'Online\clay.exe' }
$relay = Join-Path $env:LOCALAPPDATA 'Patrol\Relay'
$hosting = $PSCmdlet.ParameterSetName -eq 'Host'
$endpoint = if ($hosting) { [Net.IPAddress]::Loopback } else { [Net.IPAddress]::Parse($Join) }
if ($endpoint.AddressFamily -ne 'InterNetwork') { throw 'Enter the VPS IPv4 address.' }
$address = $endpoint.IPAddressToString
$port = 47100
$connectPort = if ($hosting -or [Net.IPAddress]::IsLoopback($endpoint)) { $port } else { 8882 }
# The native transport is selected at process start. Give this process its own
# manifest and allow only the chosen endpoint. The offline project stays usable.
$stage = Join-Path ([IO.Path]::GetTempPath()) ('patrol-lobby-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $stage | Out-Null
$server = $null
$agent = $null
function Show-ProgressText([string]$text) {
    if ($StatusFile) { [IO.File]::WriteAllText("$StatusFile.progress",$text) }
}
try {
    Show-ProgressText 'Loading the lobby...'
    if (!$portable) {
    foreach ($folder in 'assets','src') { Copy-Item (Join-Path $game $folder) $stage -Recurse }
    foreach ($file in 'main.ts','index.css') { Copy-Item (Join-Path $game $file) $stage }
    $config = @{
        title='Patrol Lobby'; multiplayer=@{maxPlayers=8;port=$port;tickRate=30}
        network=@{listenPorts=@($port);hosts=@(@{host=$address;ports=@($connectPort)})}
    }
    $config | ConvertTo-Json -Depth 5 | Set-Content -Encoding ascii (Join-Path $stage 'clay.json')
    }
    if ($Check -and !$portable) {
        & $clay check --project-root $stage
        if ($LASTEXITCODE) { throw 'Lobby compile failed.' }
        return
    }
    $hostArgs = @()
    if ($hosting) {
        if (Get-NetUDPEndpoint -LocalPort $port -ErrorAction SilentlyContinue) { throw 'Another local host is using the game port. Close that host or join its room.' }
        $key = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
        $hostArgs = @('--','--creator-key',$key)
        $serveArgs=if($portable) { @('serve',('"' + $package + '"')) } else { @('serve','--project-root',('"' + $stage + '"')) }
        $server = Start-Process $clay -WorkingDirectory (Split-Path $clay) -ArgumentList ($serveArgs + $hostArgs) -PassThru -NoNewWindow -RedirectStandardError (Join-Path $stage 'server.err')
        $deadline = (Get-Date).AddSeconds(90)
        while (!(Get-NetUDPEndpoint -LocalPort $port -ErrorAction SilentlyContinue)) {
            if ($server.HasExited -or (Get-Date) -gt $deadline) { throw ('Lobby server failed to start. ' + (Get-Content (Join-Path $stage 'server.err') -Tail 1 -ErrorAction SilentlyContinue)) }
            Start-Sleep -Milliseconds 300
        }
        if (Test-Path (Join-Path $relay 'address')) {
            $env:PATROL_RELAY_HOST = (Get-Content (Join-Path $relay 'address') -Raw).Trim()
            $log = Join-Path $stage 'relay.log'
            Show-ProgressText 'Connecting the host to the VPS...'
            $connected=$false
            for ($attempt=0; $attempt -lt 3 -and !$connected; $attempt++) {
                $agent = Start-Process (Join-Path $relay 'frpc.exe') -ArgumentList '-c frpc.toml' -WorkingDirectory $relay -RedirectStandardOutput $log -RedirectStandardError "$log.err" -NoNewWindow -PassThru
                $deadline = (Get-Date).AddSeconds(12)
                do {
                    Start-Sleep -Milliseconds 200
                    $details=(Get-Content $log,"$log.err" -ErrorAction SilentlyContinue) -join "`n"
                    $connected=$details.Contains('start proxy success')
                    $busy=$details -match 'already exists|port already used|port unavailable|port is in use'
                } until ($connected -or $busy -or $agent.HasExited -or (Get-Date) -gt $deadline)
                if (!$connected) {
                    if (!$agent.HasExited) { Stop-Process -Id $agent.Id; $agent.WaitForExit() }
                    if ($details -match 'authentication failed|token.*match|certificate') { throw 'The VPS rejected the host credentials. Run the Patrol relay installer to refresh them.' }
                    if ($attempt -lt 2) {
                        Show-ProgressText $(if ($busy) {'Waiting for the previous room to release the relay...'} else {'Retrying the VPS connection...'})
                        Start-Sleep -Seconds 2
                    }
                }
            }
            if (!$connected -and $busy) { throw 'Another room is using this VPS relay. Join it or close its host before creating a new room.' }
            if (!$connected) { throw "The host could not connect to $env:PATROL_RELAY_HOST on UDP 3479. Retry when the VPS is reachable." }
            Write-Host "Friends join $env:PATROL_RELAY_HOST"
        } else { Write-Host 'Local lobby. Configure the VPS relay for internet guests.' }
    }
    Show-ProgressText 'Connecting to the multiplayer lobby...'
    if ($portable) {
        $out=Join-Path $stage 'client.out'
        $err=Join-Path $stage 'client.err'
        $client = Start-Process $clay -WorkingDirectory (Split-Path $clay) -ArgumentList (@('play',('"' + $package + '"'),'--connect',"${address}:$connectPort",'--name',$Callsign) + $hostArgs) -PassThru -NoNewWindow -RedirectStandardOutput $out -RedirectStandardError $err
        $deadline=(Get-Date).AddSeconds(35)
        while (!$client.HasExited) {
            if ((Get-Content $out -Raw -ErrorAction SilentlyContinue) -like '*Patrol room connected*') {
                if ($StatusFile) {
                    $message=if($hosting -and $agent) { "Lobby open. Friends can join $env:PATROL_RELAY_HOST." } elseif($hosting) { 'Local lobby open. Internet hosting requires your relay setup.' } else { 'Joined the lobby.' }
                    [IO.File]::WriteAllText($StatusFile,$message)
                }
                [void](New-Object -ComObject WScript.Shell).AppActivate($client.Id)
                $client.WaitForExit()
                return
            }
            if ((Get-Date) -gt $deadline) {
                [void]$client.CloseMainWindow()
                throw 'Connection timed out. Check that the host is in the lobby and that both players use the latest Patrol ZIP.'
            }
            Start-Sleep -Milliseconds 200
        }
        $detail=Get-Content $err -Tail 1 -ErrorAction SilentlyContinue
        if ($detail) { throw "Room connection failed. $detail" }
        throw 'The room window closed before connecting.'
    }
    $clientProcessId=0
    & $clay run --project-root $stage --connect "${address}:$connectPort" --name $Callsign @hostArgs | ForEach-Object {
        if ($_ -match '^Log: .*[/\\](\d+)\.log$') { $clientProcessId=[int]$Matches[1] }
        if ($StatusFile -and $_ -like '*Patrol room connected*') {
            if ($clientProcessId) { [void](New-Object -ComObject WScript.Shell).AppActivate($clientProcessId) }
            $online=if ($hosting -and $agent) { "Lobby open in the new window. Friends can join $env:PATROL_RELAY_HOST." } elseif ($hosting) { 'Local lobby open in the new window. Internet hosting needs a configured VPS relay.' } else { 'Joined the lobby in the new window.' }
            [IO.File]::WriteAllText($StatusFile,$online)
        }
        Write-Host $_
    }
    if ($LASTEXITCODE) { throw 'Lobby client exited with an error.' }
} catch {
    if ($StatusFile) { [IO.File]::WriteAllText($StatusFile,$_.Exception.Message) }
    throw
} finally {
    if ($agent -and !$agent.HasExited) { Stop-Process -Id $agent.Id }
    if ($server -and !$server.HasExited) { Stop-Process -Id $server.Id }
    Remove-Item -LiteralPath $stage -Recurse -Force
}
