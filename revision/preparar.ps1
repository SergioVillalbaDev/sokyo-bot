# Prepara las 4 carpetas de la revision (principal, probador, producto, calidad) en el PC.
# Uso (PowerShell):  powershell -ExecutionPolicy Bypass -File preparar.ps1
# Se puede repetir sin miedo: lo que ya esta hecho se salta.
param([string]$Base = "C:\sokyo")

$repo     = "https://github.com/SergioVillalbaDev/sokyo-bot.git"
$rama     = "feature/frontend-redesign"
$informes = "revision-informes"
$agentes  = @("principal", "probador", "producto", "calidad")

function Paso($t) { Write-Host "`n== $t ==" -ForegroundColor Cyan }
function Fallo($t) { Write-Host "ERROR: $t" -ForegroundColor Red; exit 1 }

Paso "Comprobando programas"
foreach ($c in "git", "node", "npm", "claude") {
    if (-not (Get-Command $c -ErrorAction SilentlyContinue)) { Fallo "falta '$c'. Instalalo y abre una terminal nueva." }
}
if (-not (git config --global user.email)) {
    Fallo "git no sabe quien eres. Ejecuta: git config --global user.name ""Tu nombre""  y  git config --global user.email ""tu@correo"""
}
$conDocker = $false
if (Get-Command docker -ErrorAction SilentlyContinue) {
    docker info *> $null
    if ($LASTEXITCODE -eq 0) { $conDocker = $true }
}

New-Item -ItemType Directory -Force -Path $Base | Out-Null

if ($conDocker) {
    Paso "MongoDB en Docker (para el simulador)"
    $existe = docker ps -a --filter "name=^sokyo-mongo$" --format "{{.Names}}"
    if (-not $existe) {
        docker run -d --name sokyo-mongo --restart unless-stopped -p 27017:27017 mongo:7 --replSet rs0 | Out-Null
        if ($LASTEXITCODE -ne 0) { Fallo "no se pudo arrancar MongoDB" }
        Start-Sleep -Seconds 10
    } else {
        docker start sokyo-mongo | Out-Null
        Start-Sleep -Seconds 3
    }
    docker exec sokyo-mongo mongosh --quiet --eval "try { rs.status().ok } catch (e) { rs.initiate({_id: 'rs0', members: [{_id: 0, host: '127.0.0.1:27017'}]}).ok }"
} else {
    Paso "MongoDB sin Docker (C:\sokyo\mongo)"
    $mongo = Join-Path $Base "mongo"
    New-Item -ItemType Directory -Force -Path $mongo | Out-Null
    Copy-Item (Join-Path $PSScriptRoot "mongo-local\*") $mongo -Force
    Push-Location $mongo
    npm install --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { Fallo "no se pudo preparar MongoDB" }
    Pop-Location
}

New-Item -ItemType Directory -Force -Path $Base | Out-Null

foreach ($a in $agentes) {
    $dir = Join-Path $Base $a
    Paso "Carpeta $a ($dir)"
    if (-not (Test-Path (Join-Path $dir ".git"))) {
        git clone --branch $rama $repo $dir
        if ($LASTEXITCODE -ne 0) { Fallo "no se pudo clonar el repositorio (inicia sesion en GitHub cuando lo pida)" }
    }
    Push-Location $dir
    git fetch origin

    # Rama de informes montada en .informes (la crea la primera carpeta si aun no existe en GitHub)
    if (-not (Test-Path ".informes")) {
        git ls-remote --exit-code --heads origin $informes *> $null
        if ($LASTEXITCODE -ne 0) {
            git worktree add --orphan -b $informes .informes
            if ($LASTEXITCODE -ne 0) { Fallo "git es demasiado viejo para --orphan: actualiza Git for Windows" }
            foreach ($s in "probador", "producto", "calidad", "principal") {
                New-Item -ItemType Directory -Force ".informes\$s" | Out-Null
                Set-Content ".informes\$s\.gitkeep" ""
            }
            Set-Content ".informes\LEEME.md" "Informes de la revision total. Protocolo: revision/README.md en la rama $rama."
            git -C .informes add -A
            git -C .informes commit -m "Empieza la revision total"
            git -C .informes push -u origin $informes
            if ($LASTEXITCODE -ne 0) { Fallo "no se pudo subir la rama $informes" }
        } else {
            git worktree add .informes $informes
            if ($LASTEXITCODE -ne 0) { Fallo "no se pudo montar .informes" }
        }
    }
    $excl = ".git\info\exclude"
    if (-not (Select-String -Path $excl -Pattern "^\.informes/" -Quiet)) { Add-Content $excl ".informes/" }

    Write-Host "Instalando dependencias (tarda unos minutos la primera vez)..."
    npm install --no-audit --no-fund
    npm --prefix sokyo-panelFRONTEND install --no-audit --no-fund
    Pop-Location
}

Paso "Listo"
if (-not $conDocker) {
    Write-Host "Sin Docker: abre una pestana aparte y deja SIEMPRE abierto:  node C:\sokyo\mongo\mongo.js" -ForegroundColor Yellow
}
Write-Host "Ahora abre 4 pestanas de terminal y arranca un agente en cada una (revision/ARRANCAR.md)." -ForegroundColor Green
