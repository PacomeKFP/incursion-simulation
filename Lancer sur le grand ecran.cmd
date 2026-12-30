@echo off
rem Ouvre la simulation en plein ecran sur l'ecran externe (ou sur l'ecran principal s'il est seul). F11 ou Alt+F4 pour quitter.
setlocal
set "PAGE=%~dp0Incursion de trois Terres.html"
if not exist "%PAGE%" ( echo Fichier introuvable : %PAGE% & pause & exit /b 1 )
powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; $e=[System.Windows.Forms.Screen]::AllScreens | Sort-Object Primary, @{e={-$_.Bounds.Width*$_.Bounds.Height}} | Select-Object -First 1; $n=@('C:\Program Files\Google\Chrome\Application\chrome.exe','C:\Program Files (x86)\Google\Chrome\Application\chrome.exe','C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe','C:\Program Files\Microsoft\Edge\Application\msedge.exe') | Where-Object { Test-Path $_ } | Select-Object -First 1; $u=([Uri]$env:PAGE).AbsoluteUri; Start-Process $n -ArgumentList ('--app=\"'+$u+'\"'),('--window-position='+($e.Bounds.X+40)+','+($e.Bounds.Y+40)),'--window-size=1280,720','--start-fullscreen','--no-first-run','--no-default-browser-check',('--user-data-dir=\"'+$env:TEMP+'\incursion-trois-terres\"')"
endlocal
