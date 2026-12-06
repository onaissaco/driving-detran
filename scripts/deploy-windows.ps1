param(
    [string]$PublishPath = 'C:\sites\driving-detran',
    [switch]$Pull
)
$ErrorActionPreference = 'Stop'
$repoPath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$publishFullPath = [IO.Path]::GetFullPath($PublishPath)
if ($publishFullPath.TrimEnd('\') -eq [IO.Path]::GetPathRoot($publishFullPath).TrimEnd('\')) {
    throw 'Informe uma subpasta dedicada para publicar o site.'
}
if ($publishFullPath.StartsWith($repoPath.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase) -or $publishFullPath.TrimEnd('\') -eq $repoPath.TrimEnd('\')) {
    throw 'A pasta publicada deve ficar fora do repositorio para separar o site dos fontes e do cerebro.'
}
Push-Location $repoPath
try {
    if ($Pull) {
        & git pull --ff-only origin main
        if ($LASTEXITCODE -ne 0) { throw 'Falha no git pull. Resolva as alteracoes locais antes de publicar.' }
    }
    & npm.cmd ci --ignore-scripts
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar dependencias.' }
    & npm.cmd test
    if ($LASTEXITCODE -ne 0) { throw 'Os testes falharam. Publicacao cancelada.' }
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'O build falhou. Publicacao cancelada.' }
    $distPath = Join-Path $repoPath 'dist'
    if (-not (Test-Path -LiteralPath (Join-Path $distPath 'index.html'))) { throw 'Build sem index.html.' }
    New-Item -ItemType Directory -Path $publishFullPath -Force | Out-Null
    # Publicar os assets antes do HTML evita referencias a arquivos ainda nao copiados.
    Get-ChildItem -LiteralPath $distPath | Where-Object { $_.Name -ne 'index.html' } | Copy-Item -Destination $publishFullPath -Recurse -Force
    Copy-Item -LiteralPath (Join-Path $distPath 'index.html') -Destination (Join-Path $publishFullPath 'index.html') -Force
    Write-Host "Publicado em $publishFullPath. Configure o IIS para servir somente essa pasta."
    Write-Host 'Assets antigos sao mantidos para nao interromper sessoes ja abertas.'
}
finally { Pop-Location }
