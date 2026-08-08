Add-Type -AssemblyName System.Net.Http
$client = New-Object System.Net.Http.HttpClient
$client.Timeout = [TimeSpan]::FromSeconds(5)

$urls = @(
  'http://localhost:5001/api/health',
  'http://localhost:5001/api/movies',
  'http://localhost:5001/api/movies/1/showtimes',
  'http://localhost:5001/api/showtimes/1/seats'
)

foreach ($u in $urls) {
  try {
    $r = $client.GetAsync($u).GetAwaiter().GetResult()
    $body = $r.Content.ReadAsStringAsync().GetAwaiter().GetResult()
    Write-Host "=== $u ==="
    Write-Host "Status: $($r.StatusCode)"
    Write-Host "Body: $body"
    Write-Host ""
  } catch {
    Write-Host "=== $u ==="
    Write-Host "EXCEPTION: $($_.Exception.Message)"
    Write-Host ""
  }
}
