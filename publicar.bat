@echo off
REM ============================================================
REM  Memecoin Check - publicar en GitHub Pages
REM  Crea el repo (si no existe), pushea y activa Pages.
REM  Requiere: git config con credenciales de GitHub guardadas.
REM ============================================================
setlocal
cd /d "%~dp0"

REM --- usuario de github desde git config o variable ---
for /f "delims=" %%u in ('git config --global user.name') do set GH_USER=%%u
if "%GH_USER%"=="" set GH_USER=fleexxo
set REPO=memecoin-check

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
powershell -NoProfile -Command ^
  "$t=(git credential fill 2>$null | Select-String '^password=').ToString().Replace('password=','');" ^
  "if(!$t){Write-Host '  (no hay token guardado - activa Pages a mano en Settings>Pages)';exit 0};" ^
  "$h=@{Authorization='Bearer '+$t;Accept='application/vnd.github+json';'User-Agent'='hermes'};" ^
  "try{Invoke-RestMethod -Method Post -Uri 'https://api.github.com/repos/%GH_USER%/%REPO%/pages' -Headers $h -ContentType 'application/json' -Body '{\"source\":{\"branch\":\"main\",\"path\":\"/\"}}' | Out-Null;Write-Host '  Pages activado!'}catch{Write-Host ('  Pages: '+$_.Exception.Message)}"

echo.
echo ============================================================
echo  Listo. Tu sitio queda en:
echo  https://%GH_USER%.github.io/%REPO%/
echo  (la primera build tarda 1-2 min)
echo ============================================================
pause
