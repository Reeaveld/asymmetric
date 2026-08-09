@echo off
title ISSI Asymmetric Bet - Git Push
cd /d "%~dp0"
echo ===================================================
echo Pushing project to https://github.com/Reeaveld/asymmetric.git
echo ===================================================
git push -u origin main
echo.
if %ERRORLEVEL% EQU 0 (
    echo [SUCCESS] Git push berhasil!
) else (
    echo [ERROR] Git push gagal. Harap periksa koneksi atau autentikasi GitHub.
)
pause
