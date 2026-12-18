$d=Join-Path $PSScriptRoot 'vendor'
New-Item -ItemType Directory -Force $d | Out-Null
$u='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js'
try{Invoke-WebRequest -Uri $u -OutFile (Join-Path $d 'supabase.js') -UseBasicParsing;Write-Host 'OK : vendor\supabase.js enregistre. Le cloud ne depend plus du CDN.'}catch{Write-Host 'Echec : verifiez la connexion Internet puis recommencez.'}
