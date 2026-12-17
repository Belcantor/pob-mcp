# InstallTcpApi.ps1
# Installs the PoB TCP API server into the standard PoB Community installation.
# Run from the pob-mcp directory:  .\InstallTcpApi.ps1
#
# What it does:
#   1. Creates an API\ folder in the PoB Community installation directory
#   2. Copies API\TcpServer.lua, API\Handlers.lua, API\BuildOps.lua
#   3. Patches Modules\Main.lua to start the TCP server when POB_API_TCP=1
#
# Safe to re-run after PoB updates - re-applies only what changed.
# LaunchPoBWithAPI.bat calls this automatically on every launch so you
# never have to think about it after an update.
#
# PoE2: .\InstallTcpApi.ps1 -Game poe2   targets the separate
# "Path of Building Community (PoE2)" install (LaunchPoE2PoBWithAPI.bat does this).
#
# -CheckUpdate: also ask GitHub for the latest PoB release. Our patch turns PoB's
# own updater off, so when a newer release exists this writes its version to
# API\update-available.txt and PoB shows it on the (disabled) update button.

param(
    [ValidateSet('poe1', 'poe2')]
    [string]$Game = 'poe1',
    [switch]$CheckUpdate
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# -- Locate PoB Community installation ----------------------------------------
$pobDir = if ($Game -eq 'poe2') {
    "$env:APPDATA\Path of Building Community (PoE2)"
} else {
    "$env:APPDATA\Path of Building Community"
}
if (-not (Test-Path $pobDir)) {
    Write-Error "Path of Building ($Game) not found at: $pobDir"
    exit 1
}
Write-Host "PoB installation: $pobDir" -ForegroundColor Cyan

# -- Locate source files (relative to this script) ----------------------------
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$forkApiDir = Join-Path $scriptDir "..\PathOfBuilding\src\API"
if (-not (Test-Path $forkApiDir)) {
    # Fall back: look for PathOfBuilding next to pob-mcp
    $forkApiDir = Join-Path $scriptDir "..\..\PathOfBuilding\src\API"
}
if (-not (Test-Path $forkApiDir)) {
    Write-Error "Cannot find the PathOfBuilding fork API directory. Expected at: $forkApiDir`nClone https://github.com/charleslucas/PathOfBuilding (api-stdio branch) next to pob-mcp."
    exit 1
}
$forkApiDir = Resolve-Path $forkApiDir
Write-Host "Source API dir:   $forkApiDir" -ForegroundColor Cyan

# -- Step 1: Create API directory ---------------------------------------------
$destApiDir = Join-Path $pobDir "API"
if (-not (Test-Path $destApiDir)) {
    New-Item -ItemType Directory -Path $destApiDir | Out-Null
    Write-Host "[1/3] Created $destApiDir" -ForegroundColor Green
} else {
    Write-Host "[1/3] API directory already exists" -ForegroundColor Yellow
}

# -- Step 2: Copy Lua API files ------------------------------------------------
$filesToCopy = @("TcpServer.lua", "Handlers.lua", "BuildOps.lua")
foreach ($file in $filesToCopy) {
    $src = Join-Path $forkApiDir $file
    $dst = Join-Path $destApiDir $file
    if (-not (Test-Path $src)) {
        Write-Error "Source file missing: $src"
        exit 1
    }
    Copy-Item -Path $src -Destination $dst -Force
    Write-Host "[2/3] Copied $file" -ForegroundColor Green
}

# -- Optional: is a newer PoB release out? ------------------------------------
# Never fails the install: no network, no manifest or an odd version string
# just means no notice.
$updateFile = Join-Path $destApiDir "update-available.txt"
if ($CheckUpdate) {
    try {
        $manifest = Join-Path $pobDir "manifest.xml"
        $localText = ([xml](Get-Content -Path $manifest -Raw)).PoBVersion.Version.number
        $repo = if ($Game -eq 'poe2') { 'PathOfBuilding-PoE2' } else { 'PathOfBuilding' }
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        $release = Invoke-RestMethod -Uri "https://api.github.com/repos/PathOfBuildingCommunity/$repo/releases/latest" -TimeoutSec 5
        $latestText = $release.tag_name.TrimStart('v')
        if ([version]$latestText -gt [version]$localText) {
            Set-Content -Path $updateFile -Value $latestText -Encoding ASCII -NoNewline
            Write-Host "[update] PoB $latestText is out (you have $localText). To update: close PoB, open it with the normal shortcut, click Update, then relaunch the 'with Claude' shortcut." -ForegroundColor Yellow
        } else {
            Remove-Item -Path $updateFile -ErrorAction SilentlyContinue
            Write-Host "[update] PoB $localText is the latest release" -ForegroundColor Green
        }
    } catch {
        Write-Host "[update] Could not check for a PoB update ($($_.Exception.Message)) - skipping" -ForegroundColor DarkGray
    }
} else {
    Remove-Item -Path $updateFile -ErrorAction SilentlyContinue
}

# -- Step 3: Patch Modules\Main.lua -------------------------------------------
$mainLua = Join-Path $pobDir "Modules\Main.lua"
if (-not (Test-Path $mainLua)) {
    Write-Error "Main.lua not found at: $mainLua"
    exit 1
}

$content = Get-Content -Path $mainLua -Raw -Encoding UTF8
$patchTag    = "-- [pob-mcp TCP API patch]"
$patchVersionTag = "-- [pob-mcp TCP API patch] v3"   # bump when the Lua block changes
$insertBefore = "function main:DetectUnicodeSupport()"

# An older patch version is present: strip its block (it sits just before the
# `end` that closes main:Init()) so the current block is re-inserted below.
if (($content -match [regex]::Escape($patchTag)) -and ($content -notmatch [regex]::Escape($patchVersionTag))) {
    $stripped = [regex]::Replace($content, '(?ms)^\t-- \[pob-mcp TCP API patch\].*?(?=^end\r?\n[\r\n]*function main:DetectUnicodeSupport\(\))', '')
    if ($stripped -ne $content) {
        $content = $stripped
        Write-Host "[3/3] Found an older TCP patch in Main.lua - upgrading it" -ForegroundColor Cyan
    }
}

if ($content -match [regex]::Escape($patchVersionTag)) {
    Write-Host "[3/3] Main.lua already patched - skipping" -ForegroundColor Yellow
} elseif ($content -notmatch [regex]::Escape($insertBefore)) {
    Write-Error "Could not find '$insertBefore' in Main.lua - PoB version may be incompatible."
    exit 1
} else {
    # Back up the original
    $backup = $mainLua + ".bak"
    if (-not (Test-Path $backup)) {
        Copy-Item -Path $mainLua -Destination $backup
        Write-Host "[3/3] Backed up Main.lua -> Main.lua.bak" -ForegroundColor Cyan
    }

    # The TCP block is inserted just before the closing `end` of main:Init() so that
    # `self` (the main object) is in scope for self.onFrameFuncs.
    # We locate that end by finding the blank line + DetectUnicodeSupport boundary,
    # then replace the `end\n\n` just before it with `end + our block + \n\n`.
    #
    # Single-quoted here-string: PowerShell will NOT interpolate $-variables inside,
    # so Lua code is preserved verbatim.
    $tcpBlock = @'
	-- [pob-mcp TCP API patch] v3
	-- Start the TCP API server when POB_API_TCP=1 (set by LaunchPoBWithAPI.bat).
	-- Pumped via onFrameFuncs each GUI frame so it never blocks the UI.
	if os.getenv('POB_API_TCP') == '1' then
		local tcpPort = tonumber(os.getenv('POB_API_TCP_PORT')) or 59166
		local apiBase = (GetScriptPath and GetScriptPath()) or '.'
		local ok_h, API
		ok_h, API = pcall(dofile, apiBase .. '/API/Handlers.lua')
		if not (ok_h and API) then ok_h, API = pcall(require, 'API.Handlers') end
		if ok_h and API then
			local ok_t, TcpServer
			ok_t, TcpServer = pcall(dofile, apiBase .. '/API/TcpServer.lua')
			if not (ok_t and TcpServer) then ok_t, TcpServer = pcall(require, 'API.TcpServer') end
			if ok_t and TcpServer and TcpServer.available then
				if TcpServer.init(API.handlers, tcpPort) then
					self.onFrameFuncs['TcpServer'] = function() TcpServer.pump() end
					ConPrintf('[PoB API] TCP server started on port %d', tcpPort)
					-- Hide the "Update Ready" button while the TCP API is active.
					-- Clicking it mid-session would replace Main.lua and break the connection.
					-- Users who want to update should close PoB and relaunch without the batch file.
					if self.controls and self.controls.applyUpdate then
						self.controls.applyUpdate.shown = function() return false end
					end
					-- The "Check for Update" button (same spot, shown when no update is pending)
					-- would call the stubbed CheckForUpdate below and silently do nothing.
					-- Grey it out and say why instead. If the launcher found a newer
					-- release (API/update-available.txt), name it so the user knows
					-- to update through the normal PoB shortcut.
					local newVersion
					local uf = io.open(apiBase .. '/API/update-available.txt', 'r')
					if uf then
						newVersion = (uf:read('*l') or ''):match('^%s*([%d%.]+)')
						uf:close()
					end
					if self.controls and self.controls.checkUpdate then
						local label = newVersion and ('^xFFD700v' .. newVersion .. ' out (API)') or 'Updates off (API)'
						self.controls.checkUpdate.label = function() return label end
						self.controls.checkUpdate.enabled = function() return false end
					end
					if newVersion then
						ConPrintf('[PoB API] PoB %s is available. Close PoB, open it with the normal shortcut, click Update, then relaunch via the Claude shortcut.', newVersion)
					end
					-- Suppress the "Update Available" toast that PoB pushes from Main:Tick()
					-- when launch.updateAvailable is set. Three layers of defense so the
					-- notification can't sneak through:
					--   1. clear any pre-set launch.updateAvailable now
					--   2. stub out launch.CheckForUpdate so it can't be re-set later
					--   3. preset Main.updateAvailableShown=true so the toast self-skips
					if _G.launch then
						_G.launch.updateAvailable = nil
						if _G.launch.CheckForUpdate then
							_G.launch._origCheckForUpdate = _G.launch._origCheckForUpdate or _G.launch.CheckForUpdate
							_G.launch.CheckForUpdate = function() end
						end
					end
					self.updateAvailableShown = true
				end
			else
				ConPrintf('[PoB API] TcpServer unavailable: %s', tostring(TcpServer))
			end
		else
			ConPrintf('[PoB API] Could not load API.Handlers: %s', tostring(API))
		end
	end

'@

    # Insert our block before the `end` that closes Init().
    # Pattern: `end` on its own line followed by blank line(s) then DetectUnicodeSupport.
    # We keep the `end` in place and inject inside it.
    # Insert BEFORE the bare `end` that closes Init(), so our code is inside Init()
    # and `self` is in scope. The block must come before `end`, not after.
    $patched = $content -replace `
        '(?m)^end(\r?\n[\r\n]*)(function main:DetectUnicodeSupport\(\))', `
        ($tcpBlock + 'end$1$2')

    if ($patched -eq $content) {
        # Simpler fallback: just insert before DetectUnicodeSupport
        $patched = $content.Replace($insertBefore, ($tcpBlock + $insertBefore))
    }

    Set-Content -Path $mainLua -Value $patched -Encoding UTF8 -NoNewline
    Write-Host "[3/3] Patched Main.lua (TCP block inserted inside Init())" -ForegroundColor Green
}

# -- Done ----------------------------------------------------------------------
Write-Host ""
Write-Host "Installation complete!" -ForegroundColor Green
Write-Host ""
Write-Host "To use TCP mode:"
Write-Host "  1. Launch PoB using LaunchPoBWithAPI.bat (or with POB_API_TCP=1 set)"
Write-Host "  2. Open a build in PoB"
Write-Host "  3. Set POB_API_TCP=true in your Claude Desktop config"
Write-Host "  4. Use any lua_* tool in Claude to connect"
Write-Host ""
Write-Host "If PoB updates and removes the patch, just run this script again."
Write-Host ""
Write-Host "WARNING: If you use the 'Check for Updates' / 'Update' button inside PoB," -ForegroundColor Yellow
Write-Host "         the update will overwrite Main.lua and the TCP server will stop" -ForegroundColor Yellow
Write-Host "         working on the NEXT launch. LaunchPoBWithAPI.bat will detect this" -ForegroundColor Yellow
Write-Host "         and automatically re-apply the patch, so just relaunch via the" -ForegroundColor Yellow
Write-Host "         batch file and it will self-heal." -ForegroundColor Yellow

exit 0
