$ErrorActionPreference = 'Stop'
$mongoRoot = 'C:\devspace\MongoDB'
$mongod = Join-Path $mongoRoot 'server\8.2.12\bin\mongod.exe'
$config = Join-Path $mongoRoot 'mongod.cfg'

if (-not (Test-Path -LiteralPath $mongod)) {
  throw "mongod.exe not found at $mongod"
}

$probe = [System.Net.Sockets.TcpClient]::new()
try {
  $probe.Connect('127.0.0.1', 27017)
  $probe.Dispose()
  Write-Output 'MongoDB is already listening on 127.0.0.1:27017.'
  exit 0
} catch {
  $probe.Dispose()
}

$process = Start-Process -FilePath $mongod -ArgumentList @('--config', $config) -WindowStyle Hidden -PassThru
$deadline = [DateTime]::UtcNow.AddSeconds(20)
while ([DateTime]::UtcNow -lt $deadline) {
  if ($process.HasExited) {
    throw "MongoDB exited during startup. Check $mongoRoot\logs\mongod.log"
  }
  $probe = [System.Net.Sockets.TcpClient]::new()
  try {
    $probe.Connect('127.0.0.1', 27017)
    $probe.Dispose()
    Write-Output 'MongoDB is ready on 127.0.0.1:27017.'
    exit 0
  } catch {
    $probe.Dispose()
    Start-Sleep -Milliseconds 250
  }
}

throw "MongoDB did not become ready. Check $mongoRoot\logs\mongod.log"
