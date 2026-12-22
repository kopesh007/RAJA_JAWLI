@echo off
setlocal
cd /d "%~dp0"
echo Get your developer key at https://tryiton.now/app/developer
echo Paste it in the masked prompt. It will be saved in this project's .env.local file.
echo Press Enter with an empty key to cancel.
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $secret=Read-Host 'TryItOn API key' -AsSecureString; if (!$secret.Length) {exit 0}; $key=[Net.NetworkCredential]::new('', $secret).Password.Trim(); if ($key -notmatch '^[A-Za-z0-9._~+/=-]+$') {throw 'Enter the API key alone, without quotes.'}; $file=Join-Path (Get-Location) '.env.local'; $data=''; if (Test-Path -LiteralPath $file) {$data=[IO.File]::ReadAllText($file)}; $data=$data -replace '(?m)^[ \t]*TRYITON_API_KEY[ \t]*=.*(?:\n|$)',''; [IO.File]::WriteAllText($file,($data.TrimEnd()+[Environment]::NewLine+'TRYITON_API_KEY='+$key+[Environment]::NewLine),[Text.UTF8Encoding]::new($false)); Write-Host 'Saved. Reopen TryItOn in the showroom. No session has started.'"
pause
