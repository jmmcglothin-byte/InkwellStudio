# Installs an older build, updates it to the new one, closes it and uninstalls it, checking each step on a real Windows computer.
$ErrorActionPreference = 'Stop'
function Check($what, $ok) { if ($ok) { Write-Host "PASS  $what" } else { Write-Host "FAIL  $what"; $script:failed = $true } }
function Installed { Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like 'Inkwell Studio*' } }
function WaitFor($seconds, [scriptblock]$test) { for ($i = 0; $i -lt $seconds; $i++) { if (& $test) { return $true }; Start-Sleep 1 }; return $false }
function Answering { try { (Invoke-WebRequest 'http://127.0.0.1:4747/' -UseBasicParsing -TimeoutSec 2).Content -match 'Inkwell Studio' } catch { $false } }
function Running { Get-Process 'Inkwell Studio' -ErrorAction SilentlyContinue }
$failed = $false; $new = (Get-Content package.json | ConvertFrom-Json).version
$work = Join-Path $env:RUNNER_TEMP 'inkwell test'; $vault = Join-Path $work 'Test Vault'; $studio = Join-Path $work 'settings'
New-Item -ItemType Directory -Force "$vault\.obsidian", "$vault\Comic\Notes", $studio | Out-Null
$note = "$vault\Comic\Notes\First note.md"; [IO.File]::WriteAllText($note, "# First note`n`nHello.`n")
$set = @{ projects = @(@{ id = 't1'; name = 'Test Comic'; vault = $vault; folder = 'Comic' }) } | ConvertTo-Json -Depth 5; [IO.File]::WriteAllText("$studio\settings.json", $set)
$env:STUDIO_HOME = $studio; $env:INKWELL_FEED = 'http://127.0.0.1:5080'

$old = Get-ChildItem 'dist-old\*Setup*.exe' | Select-Object -First 1
Start-Process $old.FullName '/S' -Wait
Check 'installs' (WaitFor 60 { Installed })
$exe = Join-Path (Split-Path ((Installed).UninstallString -replace '"([^"]+)".*', '$1')) 'Inkwell Studio.exe'
Check 'program is there' (Test-Path $exe)
Check 'Start menu shortcut' ([bool](Get-ChildItem "$env:APPDATA\Microsoft\Windows\Start Menu\Programs" -Recurse -Filter 'Inkwell Studio*.lnk'))
Check 'desktop shortcut' (Test-Path (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Inkwell Studio.lnk'))
Check 'starts at the old version' ((Installed).DisplayVersion -eq '0.0.1')

$feed = Start-Process node 'test/feed.js dist' -PassThru -WindowStyle Hidden
Start-Process $exe '--remote-debugging-port=9333'
node test/drive.js update; Check 'finds, downloads and offers the update' ($LASTEXITCODE -eq 0)
Check 'updates itself' (WaitFor 150 { (Installed).DisplayVersion -eq $new })
Check 'work typed before the update is in the vault' ([IO.File]::ReadAllText($note) -match 'TYPED BEFORE UPDATE')
Check 'opens again by itself' (WaitFor 90 { Answering })
Start-Sleep 4
Check 'one copy of the app folder' ((Get-Item $exe).VersionInfo.ProductVersion -like "$new*")

$window = Running | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
Check 'window is showing' ([bool]$window)
if ($window) { [void]$window.CloseMainWindow() }
Check 'closes from the window button' (WaitFor 30 { -not (Running) })
Start-Process $exe '--remote-debugging-port=9333'
node test/drive.js type; Check 'opens and takes typing after the update' ($LASTEXITCODE -eq 0)
node test/drive.js video; Check 'draws every effect, cuts out a layer and makes a video with sound' ($LASTEXITCODE -eq 0)
$window = Running | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1; if ($window) { [void]$window.CloseMainWindow() }
Check 'closes again' (WaitFor 30 { -not (Running) })
Check 'work typed before closing is in the vault' ([IO.File]::ReadAllText($note) -match 'TYPED BEFORE CLOSING')

$un = (Installed).UninstallString -replace '"([^"]+)".*', '$1'
Start-Process $un '/S' -Wait
Check 'uninstalls' (WaitFor 60 { -not (Installed) -and -not (Test-Path $exe) })
Check 'uninstalling keeps settings and vault' ((Test-Path "$studio\settings.json") -and (Test-Path $note))
Stop-Process -Id $feed.Id -ErrorAction SilentlyContinue
if ($failed) { exit 1 }
