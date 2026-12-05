param([switch]$HelperOnly)
$ErrorActionPreference = 'Stop'
$game = Split-Path $PSScriptRoot -Parent
$runtime = Join-Path $game 'Game\Patrol.exe'
$portable = Test-Path -LiteralPath $runtime
$clay = Join-Path $env:LOCALAPPDATA 'Programs\Clay Engine\clay.exe'
if (!$portable -and !(Test-Path $clay)) { $clay=(Get-Command clay.exe).Source }
$listener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,47629)
$listener.ExclusiveAddressUse=$true
try { $listener.Start() } catch [Net.Sockets.SocketException] {
    if ($_.Exception.SocketErrorCode -ne 'AddressAlreadyInUse') { throw }
    if (!$HelperOnly -and !$portable) { & $clay run --project-root $game }
    return
}
$menu=$null
$launches=@{}
function Remove-Launch($launch) {
    foreach($path in $launch.Status,($launch.Status+'.progress')) {
        if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path }
    }
    $launch.Process.Dispose()
    $launches.Remove($launch.Ticket)
}
try {
    if (!$HelperOnly) {
        if ($portable) { $menu=Start-Process $runtime -WorkingDirectory (Split-Path $runtime) -PassThru }
        else { $menu=Start-Process $clay -ArgumentList @('run','--project-root',('"' + $game + '"')) -PassThru }
    }
    while ($true) {
        $running=$false
        foreach ($launch in @($launches.Values)) {
            if (!$launch.Process.HasExited) {
                $running=$true
                if ($portable -and $menu -and !$menu.HasExited -and !$launch.MenuReplaced -and [IO.File]::ReadAllText($launch.Status)) {
                    $launch.MenuReplaced=$menu.CloseMainWindow()
                }
            }
            elseif ($launch.Process.ExitTime -lt (Get-Date).AddMinutes(-1)) { Remove-Launch $launch }
        }
        if (!$HelperOnly -and $menu.HasExited -and !$running) { break }
        if (!$listener.Pending()) { Start-Sleep -Milliseconds 150; continue }
        $client=$listener.AcceptTcpClient()
        try {
            $client.ReceiveTimeout=1500
            $stream=$client.GetStream()
            $reader=[IO.StreamReader]::new($stream,[Text.Encoding]::ASCII)
            $first=$reader.ReadLine()
            $local=$false; $fromGame=$false; $browser=$false
            for ($i=0; $i -lt 32; $i++) {
                $line=$reader.ReadLine()
                if ([string]::IsNullOrEmpty($line)) { break }
                if ($line -eq 'Host: 127.0.0.1:47629') { $local=$true }
                if ($line -eq 'X-Patrol-Room: 1') { $fromGame=$true }
                if ($line.StartsWith('Origin:',[StringComparison]::OrdinalIgnoreCase)) { $browser=$true }
            }
            $code='400 Bad Request'; $message='Invalid room request.'
            if ($local -and $fromGame -and !$browser -and $first -cmatch '^GET /relay HTTP/1\.[01]$') {
                $saved=Join-Path $env:LOCALAPPDATA 'Patrol\Relay\address'
                $message=if (Test-Path -LiteralPath $saved) { ([IO.File]::ReadAllText($saved)).Trim() } else {
                    $default=Join-Path $PSScriptRoot 'relay-address.txt'
                    if (Test-Path -LiteralPath $default) { ([IO.File]::ReadAllText($default)).Trim() } else { '' }
                }
                $code='200 OK'
            } elseif ($local -and $fromGame -and !$browser -and $first -cmatch '^GET /status/([a-f0-9]{32}) HTTP/1\.[01]$') {
                $launch=$launches[$Matches[1]]
                if (!$launch) { $code='404 Not Found'; $message='This launch has expired. Try again.' }
                else {
                    $status=$launch.Status
                    $message=[IO.File]::ReadAllText($status)
                    if ($launch.Process.HasExited) {
                        $code='410 Gone'
                        if (!$message -or $launch.Process.ExitCode -eq 0) { $message='The room window closed.' }
                    } elseif ($message) { $code='200 OK' }
                    else { $code='202 Accepted'; $message=[IO.File]::ReadAllText("$status.progress") }
                }
            } elseif ($local -and $fromGame -and !$browser -and $first -cmatch '^POST /(create|join)/([A-Za-z0-9_-]{1,20})(?:/([0-9.]{7,15}))? HTTP/1\.[01]$') {
                $action=$Matches[1]; $pilot=$Matches[2]; $address=$Matches[3]
                $ipv4=$null
                $valid=if ($action -eq 'create') { !$address } else { [Net.IPAddress]::TryParse($address,[ref]$ipv4) -and $ipv4.AddressFamily -eq 'InterNetwork' -and $ipv4.IPAddressToString -eq $address }
                if ($valid) {
                    $existing=$launches.Values | Where-Object {
                        !$_.Process.HasExited -and $_.Action -eq $action -and
                        ($action -eq 'create' -or ($_.Address -eq $address -and $_.Pilot -ceq $pilot))
                    } | Select-Object -First 1
                    if ($existing) { $message=$existing.Ticket; $code='201 Created' } else {
                        $ticket=[guid]::NewGuid().ToString('N')
                        $status=Join-Path ([IO.Path]::GetTempPath()) ("patrol-room-"+$ticket+".txt")
                        $params=@('-NoProfile','-ExecutionPolicy','Bypass','-File',('"' + (Join-Path $PSScriptRoot 'Start-PatrolLobby.ps1') + '"'),'-Callsign',$pilot,'-StatusFile',('"' + $status + '"'))
                        if ($action -eq 'join') { $params+=@('-Join',$address) } else { $params+='-HostLobby' }
                        [IO.File]::WriteAllText($status,'')
                        [IO.File]::WriteAllText("$status.progress",'Starting the room launcher...')
                        $room=Start-Process powershell.exe -ArgumentList $params -WindowStyle Hidden -PassThru
                        $launches[$ticket]=@{Ticket=$ticket; Status=$status; Process=$room; Action=$action; Address=$address; Pilot=$pilot; MenuReplaced=$false}
                        $message=$ticket; $code='201 Created'
                    }
                }
            }
            $body=[Text.Encoding]::UTF8.GetBytes($message)
            $headers=[Text.Encoding]::ASCII.GetBytes("HTTP/1.1 $code`r`nContent-Type: text/plain; charset=utf-8`r`nContent-Length: $($body.Length)`r`nConnection: close`r`n`r`n")
            $stream.Write($headers,0,$headers.Length); $stream.Write($body,0,$body.Length)
        } catch [IO.IOException] { } finally { $client.Close() }
    }
} finally {
    $listener.Stop()
    foreach($launch in @($launches.Values)) { Remove-Launch $launch }
}
