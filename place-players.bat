@echo off
setlocal EnableExtensions
cd /d "%~dp0"
echo.
echo  Korova Publisher — place players\
echo.
py "%~dp0place-players.py"
if errorlevel 1 python "%~dp0place-players.py"
echo.
pause
