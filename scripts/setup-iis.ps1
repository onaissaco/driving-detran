param(
    [string]$PublishPath = 'C:\sites\driving-detran',
    [ValidateRange(1024, 49151)][int]$PreferredPort = 3180,
    [ValidateRange(1, 20)][int]$PortCandidates = 20
)
$ErrorActionPreference = 'Stop'
Import-Module WebAdministration -ErrorAction Stop
$siteName = 'DriveSP'
$fullPath = [IO.Path]::GetFullPath($PublishPath).TrimEnd('\')
if (-not (Test-Path -LiteralPath (Join-Path $fullPath 'index.html'))) {
    throw 'Publique o build com deploy-windows.ps1 antes de configurar o IIS.'
}
$existingSite = Get-Website | Where-Object { $_.Name -eq $siteName }
if ($existingSite) {
    if ([IO.Path]::GetFullPath([Environment]::ExpandEnvironmentVariables($existingSite.physicalPath)).TrimEnd('\') -ne $fullPath) {
        throw 'Ja existe um site DriveSP com outra pasta. Nenhuma configuracao foi alterada.'
    }
    Write-Host 'O site DriveSP ja existe. Seus bindings foram preservados:'
    Get-WebBinding -Name $siteName | Select-Object protocol, bindingInformation
    return
}
# Consultar todos os bindings, inclusive sites parados e com hostnames diferentes.
$occupied = [Collections.Generic.HashSet[int]]::new()
foreach ($reservedProjectPort in @(3000, 3100, 4100, 8080, 8090, 4433)) {
    [void]$occupied.Add($reservedProjectPort)
}
foreach ($binding in Get-WebBinding) {
    if ($binding.bindingInformation -match ':(\d+):[^:]*$') { [void]$occupied.Add([int]$Matches[1]) }
}
foreach ($listener in [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()) {
    [void]$occupied.Add($listener.Port)
}
# Respeitar reservas de portas do Windows (Hyper-V, HNS e outros servicos).
foreach ($family in @('ipv4', 'ipv6')) {
    $ranges = & netsh interface $family show excludedportrange protocol=tcp
    if ($LASTEXITCODE -ne 0) { throw "Nao foi possivel conferir reservas TCP $family. Nenhum site foi criado." }
    foreach ($line in $ranges) {
        if ($line -match '^\s*(\d+)\s+(\d+)\s*\*?\s*$') {
            $first = [int]$Matches[1]; $last = [int]$Matches[2]
            for ($candidate = $PreferredPort; $candidate -lt ($PreferredPort + $PortCandidates); $candidate++) {
                if ($candidate -ge $first -and $candidate -le $last) { [void]$occupied.Add($candidate) }
            }
        }
    }
}
$selectedPort = $null
for ($candidate = $PreferredPort; $candidate -lt [Math]::Min(49152, $PreferredPort + $PortCandidates); $candidate++) {
    if ($occupied.Contains($candidate)) { continue }
    # Confirmar que e possivel reservar a porta antes de criar o binding.
    $probe = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Any, $candidate)
    try { $probe.Start(); $selectedPort = $candidate }
    catch [Net.Sockets.SocketException] { continue }
    finally { $probe.Stop() }
    break
}
if ($null -eq $selectedPort) { throw 'Nenhuma porta livre na faixa solicitada. Nenhum site foi criado.' }
& icacls $fullPath /grant '*S-1-5-32-568:(OI)(CI)RX' /T | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Nao foi possivel conceder leitura ao IIS.' }
# Criar apenas o novo site; nunca parar ou reconfigurar sites/projetos existentes.
New-Website -Name $siteName -Port $selectedPort -PhysicalPath $fullPath | Out-Null
$ruleName = "DriveSP-HTTP-$selectedPort"
if (-not (Get-NetFirewallRule -Name $ruleName -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -Name $ruleName -DisplayName "Drive SP HTTP $selectedPort" -Direction Inbound -Protocol TCP -LocalPort $selectedPort -Action Allow | Out-Null
}
Write-Host "Drive SP configurado: http://localhost:$selectedPort/"
Write-Host "Acesso externo: http://IP-DA-VPS:$selectedPort/"
Write-Host "Se necessario, libere somente TCP $selectedPort no firewall do provedor."
