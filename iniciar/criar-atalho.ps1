# Cria o atalho do Calc3D na Area de Trabalho e no menu Iniciar.
# Roda uma vez. Rodar de novo so sobrescreve os mesmos dois atalhos.

$ErrorActionPreference = 'Stop'

$raiz  = Split-Path -Parent $PSScriptRoot
$alvo  = Join-Path $PSScriptRoot 'Calc3D.ps1'
$icone = Join-Path $PSScriptRoot 'calc3d.ico'

if (-not (Test-Path $icone)) {
    & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'gerar-icone.ps1')
}

$ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'

$destinos = @(
    (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Calc3D.lnk'),
    (Join-Path ([Environment]::GetFolderPath('Programs')) 'Calc3D.lnk')
)

$shell = New-Object -ComObject WScript.Shell
foreach ($destino in $destinos) {
    $lnk = $shell.CreateShortcut($destino)
    $lnk.TargetPath       = $ps
    $lnk.Arguments        = "-NoProfile -ExecutionPolicy Bypass -File `"$alvo`""
    $lnk.WorkingDirectory = $raiz
    $lnk.IconLocation     = "$icone,0"
    $lnk.Description      = 'Abrir o Calc3D'
    $lnk.WindowStyle      = 1   # janela normal: mostra o progresso e serve de "desligar"
    $lnk.Save()
    Write-Host "Atalho criado: $destino"
}
