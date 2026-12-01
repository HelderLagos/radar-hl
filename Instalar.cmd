@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if not errorlevel 1 goto versao
echo O Node.js nao foi encontrado neste computador.
choice /c SN /m "Instalar o Node.js LTS agora com o winget"
if errorlevel 2 goto manual
winget install -e --id OpenJS.NodeJS.LTS
set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>nul
if errorlevel 1 goto manual
:versao
node -e "process.exit(+process.versions.node.split('.')[0]>=22?0:1)"
if errorlevel 1 goto manual
node scripts\instalar.mjs %*
set "codigo=%errorlevel%"
if "%~1"=="" pause
exit /b %codigo%
:manual
echo Instale o Node.js 22 ou mais novo em https://nodejs.org e abra este arquivo de novo.
pause
exit /b 1
