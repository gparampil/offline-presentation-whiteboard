# Starts the Whiteboard (if it is not already running) and opens it in its own window.
$ErrorActionPreference = 'Stop'
$port = 4173
$url = "http://localhost:$port"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path

function Test-Running {
    try {
        $client = New-Object System.Net.Sockets.TcpClient
        $client.Connect('127.0.0.1', $port)
        $client.Close()
        return $true
    } catch {
        return $false
    }
}

if (-not (Test-Running)) {
    $node = (Get-Command node -ErrorAction SilentlyContinue).Source
    if (-not $node) {
        Add-Type -AssemblyName System.Windows.Forms
        [System.Windows.Forms.MessageBox]::Show('Node.js was not found, so Whiteboard cannot start.', 'Whiteboard') | Out-Null
        exit 1
    }
    Start-Process -FilePath $node -ArgumentList "`"$here\serve.mjs`"" -WindowStyle Hidden
    for ($i = 0; $i -lt 50 -and -not (Test-Running); $i++) { Start-Sleep -Milliseconds 100 }
}

# Prefer a chromeless app window; fall back to the default browser.
$browsers = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
$browser = $browsers | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if ($browser) {
    Start-Process -FilePath $browser -ArgumentList "--app=$url", '--start-maximized'
} else {
    Start-Process $url
}
