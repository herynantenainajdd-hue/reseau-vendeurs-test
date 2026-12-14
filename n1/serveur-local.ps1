# Serveur local minimal, sans installation. Adresse http://localhost:8080/
# localhost est un contexte securise : le service worker et l'installation fonctionnent.
param([int]$Port=8080)
$root=(Resolve-Path $PSScriptRoot).Path.TrimEnd('\')+'\'
$mime=@{'.html'='text/html; charset=utf-8';'.js'='text/javascript; charset=utf-8';'.json'='application/json';'.webmanifest'='application/manifest+json';'.png'='image/png';'.svg'='image/svg+xml';'.css'='text/css';'.txt'='text/plain; charset=utf-8'}
$l=New-Object System.Net.HttpListener
$l.Prefixes.Add("http://localhost:$Port/")
try{$l.Start()}catch{Write-Host "Port $Port indisponible. Essayez : .\serveur-local.ps1 -Port 8090";exit 1}
Write-Host "Marketing automatique : http://localhost:$Port/  (fermez cette fenetre pour arreter)"
Start-Process "http://localhost:$Port/"
while($l.IsListening){
  $c=$l.GetContext()
  try{
    $p=[Uri]::UnescapeDataString($c.Request.Url.AbsolutePath.TrimStart('/'))
    if(-not $p){$p='index.html'}
    $f=[System.IO.Path]::GetFullPath((Join-Path $root $p))
    if($f.StartsWith($root) -and (Test-Path $f -PathType Leaf)){
      $e=[System.IO.Path]::GetExtension($f).ToLower()
      $c.Response.ContentType=$(if($mime.ContainsKey($e)){$mime[$e]}else{'application/octet-stream'})
      $b=[System.IO.File]::ReadAllBytes($f)
      $c.Response.ContentLength64=$b.Length
      $c.Response.OutputStream.Write($b,0,$b.Length)
    } else {$c.Response.StatusCode=404}
  }catch{$c.Response.StatusCode=500}
  $c.Response.Close()
}
