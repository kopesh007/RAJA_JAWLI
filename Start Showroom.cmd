@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $url='http://127.0.0.1:4185/'; Start-Process -FilePath node.exe -ArgumentList 'preview.cjs' -WindowStyle Hidden; for ($i=0; $i -lt 12; $i++) { try { $page=Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 2; if ($page.Content.Contains('Raja Jawli') -and $page.Content.Contains('try-on.js')) { Start-Process ($url+'#category-rack'); exit 0 } } catch {}; Start-Sleep -Milliseconds 250 }; throw 'Could not open the showroom. Check that port 4185 is available.'"
if errorlevel 1 pause
