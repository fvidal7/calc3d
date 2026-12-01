# Gera o calc3d.ico usado pelo atalho.
# Roda uma vez; so precisa rodar de novo se quiser mudar o desenho.

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$saida = Join-Path $PSScriptRoot 'calc3d.ico'
$L     = 256   # desenha grande e reduz, fica mais limpo

$fundo    = [System.Drawing.Color]::FromArgb(255, 30, 41, 59)    # slate escuro
$faceTopo = [System.Drawing.Color]::FromArgb(255, 251, 191, 36)  # ambar claro
$faceEsq  = [System.Drawing.Color]::FromArgb(255, 217, 119, 6)   # ambar medio
$faceDir  = [System.Drawing.Color]::FromArgb(255, 180, 83, 9)    # ambar escuro

function NovoPonto($x, $y) { New-Object System.Drawing.PointF($x, $y) }

$mestre = New-Object System.Drawing.Bitmap($L, $L, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($mestre)
$g.SmoothingMode     = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic

# fundo: quadrado de cantos arredondados
$r = 56
$caminho = New-Object System.Drawing.Drawing2D.GraphicsPath
$caminho.AddArc(0, 0, 2*$r, 2*$r, 180, 90)
$caminho.AddArc($L - 2*$r, 0, 2*$r, 2*$r, 270, 90)
$caminho.AddArc($L - 2*$r, $L - 2*$r, 2*$r, 2*$r, 0, 90)
$caminho.AddArc(0, $L - 2*$r, 2*$r, 2*$r, 90, 90)
$caminho.CloseFigure()
$g.FillPath((New-Object System.Drawing.SolidBrush($fundo)), $caminho)

# cubo isometrico: topo, face esquerda, face direita
$topo = @((NovoPonto 128 57), (NovoPonto 198 97), (NovoPonto 128 137), (NovoPonto 58 97))
$esq  = @((NovoPonto 58 97), (NovoPonto 128 137), (NovoPonto 128 199), (NovoPonto 58 159))
$dir  = @((NovoPonto 198 97), (NovoPonto 128 137), (NovoPonto 128 199), (NovoPonto 198 159))

$g.FillPolygon((New-Object System.Drawing.SolidBrush($faceEsq)),  [System.Drawing.PointF[]]$esq)
$g.FillPolygon((New-Object System.Drawing.SolidBrush($faceDir)),  [System.Drawing.PointF[]]$dir)
$g.FillPolygon((New-Object System.Drawing.SolidBrush($faceTopo)), [System.Drawing.PointF[]]$topo)

$g.Dispose()

# ICO moderno: cada tamanho entra como PNG embutido
$tamanhos = @(16, 24, 32, 48, 64, 128, 256)
$pngs = @()
foreach ($t in $tamanhos) {
    $bmp = New-Object System.Drawing.Bitmap($t, $t, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $gg = [System.Drawing.Graphics]::FromImage($bmp)
    $gg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $gg.PixelOffsetMode   = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $gg.DrawImage($mestre, 0, 0, $t, $t)
    $gg.Dispose()

    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $pngs += ,$ms.ToArray()
    $ms.Dispose(); $bmp.Dispose()
}
$mestre.Dispose()

$fs = [System.IO.File]::Create($saida)
$w  = New-Object System.IO.BinaryWriter($fs)

$w.Write([uint16]0)                    # reservado
$w.Write([uint16]1)                    # tipo: icone
$w.Write([uint16]$tamanhos.Count)

$offset = 6 + (16 * $tamanhos.Count)
for ($i = 0; $i -lt $tamanhos.Count; $i++) {
    $t = $tamanhos[$i]
    $dim = 0
    if ($t -lt 256) { $dim = $t }      # 0 significa 256 no formato ICO
    $w.Write([byte]$dim)               # largura
    $w.Write([byte]$dim)               # altura
    $w.Write([byte]0)                  # cores da paleta
    $w.Write([byte]0)                  # reservado
    $w.Write([uint16]1)                # planos
    $w.Write([uint16]32)               # bits por pixel
    $w.Write([uint32]$pngs[$i].Length)
    $w.Write([uint32]$offset)
    $offset += $pngs[$i].Length
}
foreach ($png in $pngs) { $w.Write($png) }

$w.Flush(); $w.Dispose(); $fs.Dispose()

Write-Host "Icone gerado: $saida"
