# Calc3D - inicializador
#
# Sobe o servidor de producao e abre o app no navegador em modo janela.
# Reconstroi sozinho quando o codigo mudou desde o ultimo build, aplica
# migracao pendente e reaproveita o servidor se ja estiver rodando.
#
# Fechar esta janela encerra o Calc3D.

$ErrorActionPreference = 'Stop'

$raiz   = Split-Path -Parent $PSScriptRoot
$porta  = 3000
$url    = "http://localhost:$porta"
$stamp  = Join-Path $PSScriptRoot '.ultimo-check'

$Host.UI.RawUI.WindowTitle = 'Calc3D'

function Escrever($texto, $cor = 'Gray') {
    Write-Host $texto -ForegroundColor $cor
}

function Falhar($texto) {
    Write-Host ''
    Escrever "  X  $texto" 'Red'
    Write-Host ''
    Read-Host 'Pressione Enter para fechar'
    exit 1
}

# Ultima modificacao dentro de uma lista de caminhos (arquivos ou pastas).
function UltimaMudanca($caminhos) {
    $itens = @()
    foreach ($c in $caminhos) {
        if (-not (Test-Path $c)) { continue }
        if (Test-Path $c -PathType Container) {
            $itens += Get-ChildItem -Path $c -Recurse -File -Force -ErrorAction SilentlyContinue
        } else {
            $itens += Get-Item $c
        }
    }
    if ($itens.Count -eq 0) { return [datetime]::MinValue }
    return ($itens | Sort-Object LastWriteTime -Descending | Select-Object -First 1).LastWriteTime
}

function ServidorRespondendo {
    try {
        $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 3
        return ($r.StatusCode -ge 200 -and $r.StatusCode -lt 500)
    } catch {
        return $false
    }
}

function AbrirNavegador {
    $candidatos = @(
        (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'),
        (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe'),
        (Join-Path $env:LOCALAPPDATA 'Google\Chrome\Application\chrome.exe')
    )
    foreach ($exe in $candidatos) {
        if (Test-Path $exe) {
            # --app abre uma janela limpa, sem barra de endereco e sem abas.
            Start-Process -FilePath $exe -ArgumentList "--app=$url"
            return
        }
    }
    Start-Process $url   # navegador padrao, em aba comum
}

Write-Host ''
Escrever '  Calc3D' 'Yellow'
Escrever '  --------------------------------------------' 'DarkGray'
Write-Host ''

# --- 0. servidor ja no ar? -------------------------------------------------
if (ServidorRespondendo) {
    Escrever '  Ja estava rodando. Abrindo...' 'Green'
    AbrirNavegador
    Start-Sleep -Milliseconds 800
    exit 0
}

# --- 1. dependencias -------------------------------------------------------
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
    Falhar 'Node.js nao encontrado. Instale em https://nodejs.org e tente de novo.'
}

$npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $npm) { $npm = Get-Command npm -ErrorAction SilentlyContinue }
if (-not $npm) { Falhar 'npm nao encontrado no PATH.' }

Set-Location $raiz

if (-not (Test-Path (Join-Path $raiz 'node_modules'))) {
    Escrever '  Instalando dependencias (so na primeira vez, demora)...' 'Cyan'
    & $npm.Source install
    if ($LASTEXITCODE -ne 0) { Falhar 'npm install falhou.' }
}

# --- 2. prisma: client e migracoes ----------------------------------------
$schema      = Join-Path $raiz 'prisma\schema.prisma'
$clienteGer  = Join-Path $raiz 'src\generated\prisma'
$migracoes   = Join-Path $raiz 'prisma\migrations'

if ((UltimaMudanca @($schema)) -gt (UltimaMudanca @($clienteGer))) {
    Escrever '  Schema mudou, regerando o Prisma Client...' 'Cyan'
    & $npm.Source exec -- prisma generate
    if ($LASTEXITCODE -ne 0) { Falhar 'prisma generate falhou.' }
}

$stampEm = [datetime]::MinValue
if (Test-Path $stamp) { $stampEm = (Get-Item $stamp).LastWriteTime }

if ((UltimaMudanca @($migracoes)) -gt $stampEm) {
    # O banco e o unico historico que existe: antes de mudar a estrutura dele,
    # guarda uma copia. O nome foge do padrao calc3d-*.db de proposito, para a
    # rotacao de backups nao apagar esta.
    $banco = Join-Path $raiz 'dev.db'
    if (Test-Path $banco) {
        $pasta = Join-Path $raiz 'backups'
        if (-not (Test-Path $pasta)) { New-Item -ItemType Directory -Path $pasta | Out-Null }
        $copia = Join-Path $pasta ("pre-migracao-{0}.db" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
        & $node.Source (Join-Path $raiz 'scripts\copiar-banco.mjs') $banco $copia
        if ($LASTEXITCODE -ne 0) { Falhar 'Nao consegui copiar o banco. Nada foi mudado nele.' }
        Escrever "  Copia do banco em backups\$(Split-Path -Leaf $copia)" 'DarkGray'
    }

    Escrever '  Aplicando migracoes do banco...' 'Cyan'
    & $npm.Source exec -- prisma migrate deploy
    if ($LASTEXITCODE -ne 0) { Falhar 'prisma migrate deploy falhou.' }
    Set-Content -Path $stamp -Value '' -Encoding utf8
}

# --- 3. build de producao (so se o codigo mudou) --------------------------
$buildId = Join-Path $raiz '.next\BUILD_ID'
$buildEm = [datetime]::MinValue
if (Test-Path $buildId) { $buildEm = (Get-Item $buildId).LastWriteTime }

$fontes = @(
    (Join-Path $raiz 'src'),
    (Join-Path $raiz 'prisma\schema.prisma'),
    (Join-Path $raiz 'package.json'),
    (Join-Path $raiz 'next.config.ts'),
    (Join-Path $raiz 'postcss.config.mjs')
)

if ((UltimaMudanca $fontes) -gt $buildEm) {
    Escrever '  Codigo mudou desde o ultimo build. Compilando...' 'Cyan'
    Escrever '  (isso leva um minuto; so acontece quando algo muda)' 'DarkGray'
    Write-Host ''
    & $npm.Source run build
    if ($LASTEXITCODE -ne 0) { Falhar 'O build falhou. Veja o erro acima.' }
    Write-Host ''
}

# --- 4. servidor -----------------------------------------------------------
$nextBin = Join-Path $raiz 'node_modules\next\dist\bin\next'
if (-not (Test-Path $nextBin)) { Falhar 'Next.js nao encontrado em node_modules.' }

Escrever '  Iniciando o servidor...' 'Cyan'

$servidor = Start-Process -FilePath $node.Source `
    -ArgumentList @("`"$nextBin`"", 'start', '-p', $porta) `
    -WorkingDirectory $raiz -NoNewWindow -PassThru

try {
    $pronto = $false
    for ($i = 0; $i -lt 60; $i++) {
        if ($servidor.HasExited) { Falhar 'O servidor encerrou sozinho. Veja o erro acima.' }
        if (ServidorRespondendo) { $pronto = $true; break }
        Start-Sleep -Seconds 1
    }
    if (-not $pronto) { Falhar "O servidor nao respondeu em $url apos 60s." }

    Write-Host ''
    Escrever "  Calc3D no ar em $url" 'Green'
    Escrever '  Feche esta janela para encerrar.' 'DarkGray'
    Write-Host ''

    AbrirNavegador
    Wait-Process -Id $servidor.Id
}
finally {
    if ($servidor -and -not $servidor.HasExited) {
        Stop-Process -Id $servidor.Id -Force -ErrorAction SilentlyContinue
    }
}
