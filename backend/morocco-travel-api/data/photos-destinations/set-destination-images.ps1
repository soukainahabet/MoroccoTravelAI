<#
  Renseigne l'image (imageUrl) des destinations a partir de photos-destinations.json, par l'API REST d'administration.

  Modes :
    set-destination-images.ps1           apercu (dry-run, mode par defaut) : lectures GET uniquement, aucune connexion,
                                         aucune ecriture
    set-destination-images.ps1 -Apply    mise a jour reelle : sauvegarde verifiee, connexion administrateur (mot de passe
                                         saisi masque), nouvel apercu, confirmation tapee "IMAGES", puis un PUT par
                                         destination dont l'image est vide

  Garanties :
    - seul imageUrl change, et seulement s'il est vide (null ou blanc) : une image deja renseignee est conservee telle
      quelle, quelle qu'elle soit ; une destination absente du jeu de donnees n'est pas touchee ;
    - PUT /api/destinations/{id} exige tous les champs : ils sont relus juste avant l'envoi et renvoyes a l'identique
      (refus si la destination a change depuis l'apercu, ou si une valeur serait modifiee par le serveur : espaces en
      debut ou fin, nombre mal restitue) ; relecture apres chaque PUT : tous les autres champs doivent etre inchanges ;
    - methodes limitees : GET, POST /auth/login et PUT /destinations/{id} ; aucun appel aux medias autres que leur
      lecture (les medias existants, dont celui de Marrakech, sont compares avant et apres) ;
    - chaque photo doit avoir son credit identique dans le frontend (photo-credits.ts : auteur, licence, lien de
      licence, page source) et une URL directe qui repond par une image ;
    - a la premiere erreur, arret immediat sans autre ecriture ni tentative de correction.
#>
param(
    [switch]$Apply,
    [string]$ApiBase = 'http://localhost:8088/api',
    [string]$Dataset = (Join-Path $PSScriptRoot 'photos-destinations.json'),
    [string]$CreditsFile = '',
    [string]$ReportDir = $env:TEMP,
    [string]$BackupFile = ''        # -Apply : sauvegarde mysqldump de morocco_travel_db faite juste avant (obligatoire)
)

Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch {}

$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
if (-not $CreditsFile) { $CreditsFile = Join-Path $ProjectRoot '..\..\frontend\src\app\features\destinations\photo-credits.ts' }
$Utf8 = New-Object System.Text.UTF8Encoding($false)
$ExpectedApiBase = 'http://localhost:8088/api'
$ExpectedDatabase = 'morocco_travel_db'
$Confirmation = 'IMAGES'
$Fields = 'name', 'description', 'city', 'region', 'category', 'latitude', 'longitude'

function Stop-Here([string]$why) { throw "ARRET : $why" }

# ------------------------------------------------------------------------------------------------------------------
# HTTP
# ------------------------------------------------------------------------------------------------------------------
Add-Type -AssemblyName System.Net.Http
$script:Http = New-Object System.Net.Http.HttpClient
$script:Http.Timeout = [TimeSpan]::FromSeconds(60)
$script:Token = $null

function Invoke-Api([string]$method, [string]$path, $body = $null) {
    $allowed = ($method -eq 'GET') -or ($method -eq 'POST' -and $path -eq '/auth/login') -or ($method -eq 'PUT' -and $path -match '^/destinations/[0-9]+$')
    if (-not $allowed) { Stop-Here "appel interdit par ce script : $method $path" }
    $request = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::new($method), [Uri]($ApiBase + $path))
    if ($script:Token) { $request.Headers.Authorization = New-Object System.Net.Http.Headers.AuthenticationHeaderValue('Bearer', $script:Token) }
    if ($null -ne $body) {
        $json = $body | ConvertTo-Json -Depth 4 -Compress
        $request.Content = [System.Net.Http.ByteArrayContent]::new([byte[]]$Utf8.GetBytes($json))
        $request.Content.Headers.ContentType = New-Object System.Net.Http.Headers.MediaTypeHeaderValue('application/json')
        $request.Content.Headers.ContentType.CharSet = 'utf-8'
    }
    try { $response = $script:Http.SendAsync($request).GetAwaiter().GetResult() }
    catch { Stop-Here "API injoignable ($ApiBase) : $($_.Exception.GetBaseException().Message)" }
    $text = $Utf8.GetString($response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult())
    $data = $null
    if ($text) { try { $data = $text | ConvertFrom-Json } catch { $data = $null } }
    return @{ Status = [int]$response.StatusCode; Data = $data; Text = $text }
}

function Get-AllPages([string]$path) {
    $items = New-Object System.Collections.Generic.List[object]
    $page = 0
    while ($true) {
        $sep = if ($path.Contains('?')) { '&' } else { '?' }
        $r = Invoke-Api 'GET' "$path${sep}size=100&page=$page"
        if ($r.Status -ne 200) { Stop-Here "GET $path : statut $($r.Status)" }
        foreach ($x in @($r.Data.content)) { $items.Add($x) }
        if ($r.Data.last -or $page -ge 1000) { break }
        $page++
    }
    return , $items
}

# Verification de l'URL directe : en-tetes seulement (le corps de l'image n'est pas lu ni enregistre)
$script:ImageHttp = New-Object System.Net.Http.HttpClient
$script:ImageHttp.Timeout = [TimeSpan]::FromSeconds(30)
$script:ImageHttp.DefaultRequestHeaders.UserAgent.ParseAdd('catalog-data-script/1.0')
function Test-ImageUrl([string]$url) {
    for ($attempt = 1; $attempt -le 3; $attempt++) {
        $request = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::Get, [Uri]$url)
        $request.Headers.Range = New-Object System.Net.Http.Headers.RangeHeaderValue(0, 1023)
        try {
            $response = $script:ImageHttp.SendAsync($request, [System.Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
        } catch { return "URL injoignable : $($_.Exception.GetBaseException().Message)" }
        try {
            $status = [int]$response.StatusCode
            $type = if ($response.Content.Headers.ContentType) { $response.Content.Headers.ContentType.MediaType } else { '' }
        } finally { $response.Dispose() }
        if (($status -eq 200 -or $status -eq 206) -and $type -like 'image/*') { return $null }
        if ($status -ne 429 -and $status -lt 500) { return "URL directe : statut $status, type '$type'" }
        Start-Sleep -Seconds (5 * $attempt)
    }
    return "URL directe : statut $status apres 3 essais"
}

# ------------------------------------------------------------------------------------------------------------------
# Credits du frontend (photo-credits.ts) : chaque photo doit y figurer a l'identique
# ------------------------------------------------------------------------------------------------------------------
function Read-FrontendCredits([string]$path) {
    if (-not (Test-Path -LiteralPath $path)) { Stop-Here "fichier de credits du frontend introuvable : $path" }
    $text = [IO.File]::ReadAllText((Resolve-Path -LiteralPath $path).Path, $Utf8)
    $credits = @{}
    foreach ($block in [regex]::Matches($text, '\{([^{}]*?imageUrl:[^{}]*?)\}', 'Singleline')) {
        $entry = @{}
        foreach ($m in [regex]::Matches($block.Groups[1].Value, "(\w+): '((?:[^'\\]|\\.)*)'")) {
            $entry[$m.Groups[1].Value] = [regex]::Replace($m.Groups[2].Value, '\\(.)', '$1')
        }
        if ($entry.ContainsKey('imageUrl')) { $credits[$entry['imageUrl']] = $entry }
    }
    return $credits
}

# ------------------------------------------------------------------------------------------------------------------
# Plan
# ------------------------------------------------------------------------------------------------------------------
function Get-NormalizedName([string]$s) {
    if (-not $s) { return '' }
    $d = $s.Normalize([Text.NormalizationForm]::FormD)
    $sb = New-Object System.Text.StringBuilder
    foreach ($ch in $d.ToCharArray()) {
        if ([Globalization.CharUnicodeInfo]::GetUnicodeCategory($ch) -ne [Globalization.UnicodeCategory]::NonSpacingMark) { [void]$sb.Append($ch) }
    }
    return (($sb.ToString().ToLowerInvariant() -replace "[^a-z0-9]+", ' ').Trim())
}
function Test-Blank($value) { return ($null -eq $value -or ([string]$value).Trim() -eq '') }
function Test-SameValue($a, $b) {
    if ($null -eq $a -or $null -eq $b) { return ($null -eq $a -and $null -eq $b) }
    if (($a -is [string]) -or ($b -is [string])) { return ([string]$a -ceq [string]$b) }
    return ([double]$a -eq [double]$b)
}

# Corps du PUT : tous les champs actuels, seule l'image change
function New-UpdateBody($destination, [string]$imageUrl) {
    $body = [ordered]@{}
    foreach ($f in $Fields) { $body[$f] = $destination.$f }
    $body['imageUrl'] = $imageUrl
    return $body
}

# Raisons pour lesquelles un PUT a l'identique modifierait quand meme un champ (le serveur applique trim())
function Get-PreservationProblems($destination, [string]$imageUrl) {
    $problems = @()
    foreach ($f in 'name', 'description', 'city', 'region') {
        $v = [string]$destination.$f
        if (Test-Blank $v) { $problems += "$f vide (le PUT serait refuse)" }
        elseif ($v -cne $v.Trim()) { $problems += "$f commence ou finit par un espace (le serveur le modifierait)" }
    }
    if (Test-Blank $destination.category) { $problems += 'categorie absente' }
    $echo = (New-UpdateBody $destination $imageUrl) | ConvertTo-Json -Depth 4 -Compress | ConvertFrom-Json
    foreach ($f in $Fields) { if (-not (Test-SameValue $echo.$f $destination.$f)) { $problems += "$f mal restitue en JSON ($($destination.$f) -> $($echo.$f))" } }
    if ($echo.imageUrl -cne $imageUrl) { $problems += 'imageUrl mal restituee en JSON' }
    return $problems
}

function Test-Photo($p, $credits) {
    $errors = @()
    foreach ($k in 'imageUrl', 'description', 'author', 'license', 'licenseUrl', 'sourceUrl') {
        if (-not $p.PSObject.Properties[$k] -or (Test-Blank $p.$k)) { $errors += "$k absent" }
    }
    if ($errors) { return $errors }
    if ($p.imageUrl -notmatch '^https://(thumb|upload)\.wikimedia\.org/wikipedia/commons/') { $errors += 'imageUrl hors de Wikimedia Commons' }
    if ($p.imageUrl.Length -gt 500) { $errors += 'imageUrl depasse 500 caracteres' }
    if ($p.imageUrl -match '[?&]utm_') { $errors += 'imageUrl avec parametres de suivi' }
    if ($p.license -notmatch '^CC BY(-SA)? [0-9]\.[0-9]$') { $errors += "licence non retenue : $($p.license)" }
    if ($p.licenseUrl -notmatch '^https://creativecommons\.org/licenses/by(-sa)?/[0-9]\.[0-9]/?$') { $errors += 'lien de licence invalide' }
    if ($p.sourceUrl -notmatch '^https://commons\.wikimedia\.org/wiki/File:') { $errors += 'page source hors de Commons' }
    $c = $credits[$p.imageUrl]
    if (-not $c) { $errors += 'credit absent du frontend (photo-credits.ts)' }
    else { foreach ($k in 'description', 'author', 'license', 'licenseUrl', 'sourceUrl') { if ($c[$k] -cne $p.$k) { $errors += "credit du frontend different : $k" } } }
    return $errors
}

function New-Plan($photos, $existing, $credits, [bool]$checkUrls) {
    $plan = New-Object System.Collections.Generic.List[object]
    $seenUrls = @{}; $seenDest = @{}
    foreach ($p in $photos) {
        $name = [string]$p.destination.name; $city = [string]$p.destination.city
        $entry = [ordered]@{ Name = $name; City = $city; Id = $null; Action = ''; Reason = ''; ImageUrl = $p.imageUrl
                             License = $p.license; Author = $p.author; Before = $null }
        $errors = @(Test-Photo $p $credits)
        if ($seenUrls.ContainsKey([string]$p.imageUrl)) { $errors += 'photo deja attribuee a une autre destination' } else { $seenUrls[[string]$p.imageUrl] = $true }
        $key = (Get-NormalizedName $name) + '|' + (Get-NormalizedName $city)
        if ($seenDest.ContainsKey($key)) { $errors += 'destination en double dans le jeu de donnees' } else { $seenDest[$key] = $true }
        $found = @($existing | Where-Object { (Get-NormalizedName $_.name) -eq (Get-NormalizedName $name) -and (Get-NormalizedName $_.city) -eq (Get-NormalizedName $city) })
        if ($found.Count -eq 0) { $errors += 'destination introuvable dans la base' }
        elseif ($found.Count -gt 1) { $errors += "plusieurs destinations correspondent (ids $(@($found | ForEach-Object { $_.id }) -join ', '))" }
        else { $entry.Id = $found[0].id; $entry.Before = $found[0] }
        if (-not $errors -and $checkUrls) { $e = Test-ImageUrl $p.imageUrl; if ($e) { $errors += $e } }

        if ($errors) { $entry.Action = 'REJETE'; $entry.Reason = ($errors -join ' ; ') }
        elseif ([string]$entry.Before.imageUrl -ceq [string]$p.imageUrl) { $entry.Action = 'DEJA'; $entry.Reason = 'cette photo est deja en place' }
        elseif (-not (Test-Blank $entry.Before.imageUrl)) { $entry.Action = 'CONSERVE'; $entry.Reason = "image existante conservee, non remplacee : $($entry.Before.imageUrl)" }
        else {
            $problems = @(Get-PreservationProblems $entry.Before $p.imageUrl)
            if ($problems) { $entry.Action = 'REJETE'; $entry.Reason = ($problems -join ' ; ') } else { $entry.Action = 'MAJ' }
        }
        $plan.Add([pscustomobject]$entry)
    }
    return , $plan
}

function Write-Plan($plan, $existing, [string]$title) {
    $lines = New-Object System.Collections.Generic.List[string]
    $lines.Add("=== $title ===")
    foreach ($p in $plan) {
        $lines.Add(("[{0,-8}] {1,-12} id {2,-4} | {3} | {4}{5}" -f $p.Action, $p.Name, $p.Id, $p.License, $p.Author, $(if ($p.Reason) { "  -> $($p.Reason)" } else { '' })))
    }
    $planned = @($plan | ForEach-Object { $_.Id })
    $others = @($existing | Where-Object { $planned -notcontains $_.id })
    $lines.Add('')
    $lines.Add(("Destinations a mettre a jour (imageUrl vide) : {0}" -f @($plan | Where-Object Action -eq 'MAJ').Count))
    $lines.Add(("Deja a jour : {0} ; images existantes conservees : {1} ; rejetees : {2}" -f
        @($plan | Where-Object Action -eq 'DEJA').Count, @($plan | Where-Object Action -eq 'CONSERVE').Count, @($plan | Where-Object Action -eq 'REJETE').Count))
    $lines.Add("Destinations de la base hors jeu de donnees (non touchees) : $($others.Count)$(if ($others) { ' : ' + (@($others | ForEach-Object { "$($_.name) (id $($_.id))" }) -join ', ') })")
    foreach ($l in $lines) { Write-Host $l }
    return , $lines
}

function Save-Report($lines, [string]$mode) {
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $path = Join-Path $ReportDir "photos-destinations-$mode-$stamp.txt"
    [IO.File]::WriteAllLines($path, [string[]]$lines, $Utf8)
    Write-Host "`nRapport : $path" -ForegroundColor Cyan
}

function Get-MediaIds($id) {
    $r = Invoke-Api 'GET' "/destinations/$id/media"
    if ($r.Status -ne 200) { Stop-Here "GET /destinations/$id/media : statut $($r.Status)" }
    return ((@($r.Data) | Where-Object { $null -ne $_ } | ForEach-Object { "$($_.id):$($_.url)" }) -join '|')
}

# ------------------------------------------------------------------------------------------------------------------
# Execution
# ------------------------------------------------------------------------------------------------------------------
if (-not (Test-Path -LiteralPath $Dataset)) { Stop-Here "jeu de donnees introuvable : $Dataset" }
$data = [IO.File]::ReadAllText($Dataset, $Utf8) | ConvertFrom-Json
if ($data.format -ne 'moroccotravel-destination-photos/1') { Stop-Here "format de jeu de donnees inattendu : $($data.format)" }
$photos = @($data.photos)
$credits = Read-FrontendCredits $CreditsFile
Write-Host "Jeu de donnees : $Dataset ($($photos.Count) photos)"
Write-Host "Credits du frontend : $CreditsFile ($($credits.Count) credits)"
Write-Host "API : $ApiBase"

if (-not $Apply) {
    $existing = Get-AllPages '/destinations'
    Write-Host "Existant : $($existing.Count) destinations"
    $plan = New-Plan $photos $existing $credits $true
    $lines = Write-Plan $plan $existing 'APERCU (dry-run) : aucune ecriture'
    Save-Report $lines 'dry-run'
    exit 0
}

# ---- Mise a jour reelle ----
if ($ApiBase -ne $ExpectedApiBase) { Stop-Here "mise a jour refusee : l'API doit etre $ExpectedApiBase (recu : $ApiBase)" }
foreach ($scope in 'Process', 'User', 'Machine') {
    foreach ($n in 'SPRING_PROFILES_ACTIVE', 'SPRING_DATASOURCE_URL') {
        $v = [Environment]::GetEnvironmentVariable($n, $scope)
        if ($v -and -not ($n -eq 'SPRING_PROFILES_ACTIVE' -and $v -eq 'dev')) { Stop-Here "variable $n definie ($scope) : profil ou base du backend incertains" }
    }
}
$devProps = [IO.File]::ReadAllText((Join-Path $ProjectRoot 'src\main\resources\application-dev.properties'), $Utf8)
$urlMatch = [regex]::Match($devProps, '(?m)^spring\.datasource\.url=jdbc:mysql://localhost:3306/([A-Za-z0-9_]+)')
if (-not $urlMatch.Success -or $urlMatch.Groups[1].Value -ne $ExpectedDatabase) { Stop-Here "application-dev.properties ne cible pas $ExpectedDatabase sur localhost:3306" }

if (-not $BackupFile) { Stop-Here "mise a jour refusee : -BackupFile <sauvegarde mysqldump de $ExpectedDatabase> est obligatoire" }
if (-not (Test-Path -LiteralPath $BackupFile -PathType Leaf)) { Stop-Here "sauvegarde introuvable : $BackupFile" }
$bk = Get-Item -LiteralPath $BackupFile
if ($bk.Length -lt 1024) { Stop-Here "sauvegarde trop petite ($($bk.Length) octets) : $BackupFile" }
if ($bk.LastWriteTime -lt (Get-Date).AddHours(-2)) { Stop-Here "sauvegarde de plus de 2 heures ($($bk.LastWriteTime)) : refaites-la juste avant la mise a jour" }
$useLines = New-Object System.Collections.Generic.List[string]; $tables = 0; $last = ''; $hasDestinations = $false
$reader = New-Object System.IO.StreamReader($bk.FullName, $Utf8)
try {
    while ($null -ne ($line = $reader.ReadLine())) {
        if ($line.StartsWith('USE ')) { $useLines.Add($line) }
        elseif ($line.StartsWith('CREATE TABLE ')) { $tables++; if ($line.StartsWith('CREATE TABLE `destinations`')) { $hasDestinations = $true } }
        if ($line.Trim()) { $last = $line }
    }
} finally { $reader.Dispose() }
if ($useLines.Count -ne 1 -or $useLines[0] -ne "USE ``$ExpectedDatabase``;") { Stop-Here "la sauvegarde ne contient pas exactement la base $ExpectedDatabase (USE trouves : $($useLines -join ' | '))" }
if (-not $hasDestinations) { Stop-Here "la sauvegarde ne contient pas la table destinations" }
if (-not $last.StartsWith('-- Dump completed')) { Stop-Here "sauvegarde incomplete (pas de marque de fin '-- Dump completed')" }
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $bk.FullName).Hash
$BackupSummary = "OK : $($bk.FullName) ($([math]::Round($bk.Length / 1KB)) Ko, $tables tables, base $ExpectedDatabase seule, terminee, $($bk.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss')), SHA-256 $hash)"
Write-Host "Sauvegarde verifiee : $BackupSummary" -ForegroundColor Green

Write-Host "`nMISE A JOUR REELLE : connexion administrateur requise." -ForegroundColor Yellow
$email = Read-Host 'Email administrateur'
$secure = Read-Host 'Mot de passe' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $login = Invoke-Api 'POST' '/auth/login' ([ordered]@{ email = $email; password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr); $secure.Dispose() }
if ($login.Status -ne 200 -or -not $login.Data.accessToken) { Stop-Here "connexion refusee (statut $($login.Status))" }
if (@($login.Data.user.roles) -notcontains 'ADMIN') { Stop-Here "le compte n'a pas le role ADMIN" }
$script:Token = $login.Data.accessToken
Write-Host "Connecte (jeton valable $($login.Data.expiresIn) s)."

$existing = Get-AllPages '/destinations'
$beforeAll = @{}; foreach ($d in $existing) { $beforeAll[[string]$d.id] = $d }
$plan = New-Plan $photos $existing $credits $true
$lines = Write-Plan $plan $existing 'PLAN DE MISE A JOUR (vue administrateur)'
$toUpdate = @($plan | Where-Object Action -eq 'MAJ')
$rejected = @($plan | Where-Object Action -eq 'REJETE')
if ($rejected.Count -gt 0) { $lines.Add("Arret sans ecriture : $($rejected.Count) photo(s) rejetee(s), a corriger d'abord."); Write-Host $lines[$lines.Count - 1] -ForegroundColor Red; Save-Report $lines 'apply'; exit 1 }
if ($toUpdate.Count -eq 0) { $lines.Add('Rien a mettre a jour.'); Save-Report $lines 'apply'; exit 0 }
$mediaBefore = @{}; foreach ($p in $toUpdate) { $mediaBefore[[string]$p.Id] = Get-MediaIds $p.Id }
$summary = @(
    '', '=== AVANT CONFIRMATION ===',
    "URL du backend              : $ApiBase",
    "Base ciblee                 : $ExpectedDatabase (profil dev : application-dev.properties, aucune surcharge par variable d'environnement)",
    "Destinations a mettre a jour : $($toUpdate.Count) (seul imageUrl, actuellement vide : $(@($toUpdate | ForEach-Object { $_.Name }) -join ', '))",
    "Images existantes conservees : $(@($plan | Where-Object Action -eq 'CONSERVE').Count) ; deja a jour : $(@($plan | Where-Object Action -eq 'DEJA').Count) ; rejetees : 0",
    "Sauvegarde                  : $BackupSummary")
foreach ($l in $summary) { $lines.Add($l); Write-Host $l -ForegroundColor Cyan }
$answer = Read-Host "`nTapez exactement $Confirmation pour renseigner l'image de $($toUpdate.Count) destination(s) (toute autre reponse arrete sans ecriture)"
if ($answer -cne $Confirmation) { Write-Host 'Arret sans ecriture.'; $lines.Add('Arret sans ecriture (confirmation absente).'); Save-Report $lines 'apply'; exit 1 }

$lines.Add(''); $lines.Add('=== EXECUTION ===')
$updated = 0
$failure = $null
foreach ($p in $toUpdate) {
    # Relecture juste avant l'ecriture : rien ne doit avoir change depuis l'apercu
    $r = Invoke-Api 'GET' "/destinations/$($p.Id)"
    if ($r.Status -ne 200) { $failure = "$($p.Name) : relecture impossible (statut $($r.Status))"; break }
    $current = $r.Data
    $changed = @($Fields + 'imageUrl', 'updatedAt' | Where-Object { -not (Test-SameValue $current.$_ $p.Before.$_) })
    if ($changed) { $failure = "$($p.Name) : la destination a change depuis l'apercu ($($changed -join ', '))"; break }
    if (-not (Test-Blank $current.imageUrl)) { $failure = "$($p.Name) : imageUrl n'est plus vide"; break }

    $r = Invoke-Api 'PUT' "/destinations/$($p.Id)" (New-UpdateBody $current $p.ImageUrl)
    if ($r.Status -ne 200) { $failure = "$($p.Name) : PUT statut $($r.Status) $($r.Text)"; break }

    $r = Invoke-Api 'GET' "/destinations/$($p.Id)"
    if ($r.Status -ne 200) { $failure = "$($p.Name) : relecture apres ecriture impossible (statut $($r.Status))"; break }
    $diff = @($Fields | Where-Object { -not (Test-SameValue $r.Data.$_ $current.$_) })
    if ($diff) { $failure = "$($p.Name) : champs modifies par erreur ($($diff -join ', '))"; break }
    if ($r.Data.imageUrl -cne $p.ImageUrl) { $failure = "$($p.Name) : imageUrl relue differente"; break }
    if ((Get-MediaIds $p.Id) -ne $mediaBefore[[string]$p.Id]) { $failure = "$($p.Name) : medias modifies"; break }
    $updated++
    $lines.Add("[MIS A JOUR] $($p.Name) (id $($p.Id)) : imageUrl renseignee ; autres champs et medias inchanges")
}
if ($failure) { $lines.Add("ARRET : $failure"); Write-Host "ARRET : $failure" -ForegroundColor Red }

# ---- Verifications apres mise a jour ----
$after = Get-AllPages '/destinations'
$afterById = @{}; foreach ($d in $after) { $afterById[[string]$d.id] = $d }
$updatedIds = @($lines | Where-Object { $_ -match '^\[MIS A JOUR\].*\(id ([0-9]+)\)' } | ForEach-Object { [regex]::Match($_, '\(id ([0-9]+)\)').Groups[1].Value })
$problems = @()
foreach ($id in $beforeAll.Keys) {
    $b = $beforeAll[$id]; $a = $afterById[$id]
    if (-not $a) { $problems += "destination $id absente"; continue }
    $check = if ($updatedIds -contains $id) { $Fields } else { $Fields + 'imageUrl', 'updatedAt' }
    $diff = @($check | Where-Object { -not (Test-SameValue $a.$_ $b.$_) })
    if ($diff) { $problems += "destination $id ($($b.name)) : $($diff -join ', ') modifie(s)" }
}
$lines.Add('')
$lines.Add("Mises a jour : $updated / $($toUpdate.Count)")
$lines.Add("Controle de toutes les destinations : $(if ($problems) { $problems -join ' ; ' } else { "aucune autre modification ($($after.Count) destinations, autres champs et autres destinations inchanges)" })")
foreach ($l in $lines[($lines.Count - 2)..($lines.Count - 1)]) { Write-Host $l }
Save-Report $lines 'apply'
$script:Token = $null
if ($failure -or $problems) { exit 1 }
exit 0
