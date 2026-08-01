@echo off
REM ============================================================
REM  Memecoin Check - publicar en GitHub Pages
REM  Crea el repo (si no existe), pushea y activa Pages.
REM  Requiere: git config con credenciales de GitHub guardadas.
REM ============================================================
setlocal
cd /d "%~dp0"

REM --- dueno del repo: variable GH_USER (opcional) o default ---
set REPO=memecoin-check
if not defined GH_USER set GH_USER=yoshwith

echo.
echo [1/4] Inicializando repo local...
if not exist .git (
  git init -b main
) else (
  echo       repo ya inicializado
)
git add -A
git add -f README.md
git status --short

echo.
echo [2/4] Commit...
git commit -m "Memecoin Check: analizador 8/12 en el navegador (DexScreener + GoPlus + CoinGecko)" 2>nul || echo       nada que commitear

echo.
echo [3/4] Configurando remoto y push...
git remote remove origin 2>nul
git remote add origin "https://github.com/%GH_USER%/%REPO%.git"
git push -u origin main

echo.
echo [4/4] Activando GitHub Pages (deploy desde main/root)...
powershell -NoProfile -Command "$t=''; Get-Content $env:USERPROFILE\.git-credentials -ErrorAction SilentlyContinue | ForEach-Object { if($_ -match 'github.com' -and !$t){ $t=$_ -replace '^https://[^:]+:([^@]+)@.*$','$1' } }; if(!$t){Write-Host '  (sin token guardado - activa Pages a mano en Settings>Pages)';exit 0}; $h=@{Authorization='Bearer '+$t;Accept='application/vnd.github+json';'User-Agent'='hermes'}; $b=@{source=@{branch='main';path='/'}}|ConvertTo-Json; try{Invoke-RestMethod -Method Post -Uri 'https://api.github.com/repos/%GH_USER%/%REPO%/pages' -Headers $h -ContentType 'application/json' -Body $b | Out-Null;Write-Host '  Pages activado!'}catch{Write-Host ('  Pages: '+$_.Exception.Message)}"

echo.
echo ============================================================
echo  Listo. Tu sitio queda en:
echo  https://%GH_USER%.github.io/%REPO%/
echo  (la primera build tarda 1-2 min)
echo ============================================================
pause
