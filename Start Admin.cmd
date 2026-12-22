@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $url='http://localhost:4185/admin'; function Test-ShowroomStudio { try { $page=Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 2; return $page.Content.Contains('showcase-data.js') -and $page.Content.Contains('admin.js') } catch { return $false } }; if (-not (Test-ShowroomStudio)) { Start-Process -FilePath node.exe -ArgumentList 'preview.cjs' -WindowStyle Hidden }; for ($i=0; $i -lt 12; $i++) { if (Test-ShowroomStudio) { Start-Process $url; exit 0 }; Start-Sleep -Milliseconds 250 }; throw 'Could not open Showroom Studio. Check that Node is installed and port 4185 is available.'"
if errorlevel 1 pause
