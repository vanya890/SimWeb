@echo off
REM EduRoboSim Build Script for Windows
REM Handles VMware Z: drive path issue

echo === EduRoboSim Build ===

REM Check if running from Z: drive
if "%CD:~0,2%"=="Z:" (
    echo WARNING: Running from Z: drive (VMware mapped)
    echo Vite cannot build from single-letter VMware drives.
    echo.
    echo Please copy the project to C: drive first:
    echo   xcopy Z:\DevSpace\SimWeb C:\projects\edurobosim\ /E /I /Y
    echo   cd C:\projects\edurobosim
    echo   npm run build
    echo.
    exit /b 1
)

REM Install dependencies if needed
if not exist "node_modules" (
    echo Installing dependencies...
    call npm install
)

REM Build
echo Building...
call npx vite build

if %ERRORLEVEL% EQU 0 (
    echo.
    echo === Build successful! ===
    echo Output: dist/
) else (
    echo.
    echo === Build failed! ===
    exit /b 1
)
