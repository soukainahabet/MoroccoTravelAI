<#
  Import ADDITIF du catalogue national (catalogue-national.json) par l'API REST d'administration existante.

  Modes :
    import-catalogue.ps1                 apercu (dry-run, mode par defaut) : lectures publiques GET uniquement,
                                         aucune connexion, aucune ecriture
    import-catalogue.ps1 -Apply          import reel : connexion administrateur (mot de passe saisi masque), nouvel
                                         apercu avec les donnees vues par l'administrateur (statuts INACTIVE compris),
                                         confirmation tapee "IMPORTER", puis POST des seuls nouveaux enregistrements

  Garanties :
    - seules les methodes GET et POST sont possibles (aucun PUT, PATCH ni DELETE) : rien d'existant n'est modifie ;
    - idempotent : chaque enregistrement deja present (nom + ville, nom + destination, nom proche dans la meme
      destination, ou position a moins de 25 m d'un service du meme type) est ignore et signale ; une seconde
      execution n'ajoute rien ;
    - validation locale avant tout envoi : champs obligatoires, longueurs des DTO, categories lues dans les enums Java
      du projet, coordonnees dans l'emprise MoroccoBounds du projet, distance a la destination, statut ACTIVE ;
    - chaque POST est une transaction du serveur ; l'import n'est pas une transaction globale : a la premiere erreur
      inattendue, le script s'arrete sans autre ecriture et une nouvelle execution reprend la ou il s'est arrete ;
    - le serveur garde ses propres controles (validation des DTO, unicite -> 409 compte comme doublon ignore).
#>
param(
    [switch]$Apply,
    [string]$ApiBase = 'http://localhost:8088/api',
    [string]$Dataset = (Join-Path $PSScriptRoot 'catalogue-national.json'),
    [string]$ReportDir = $env:TEMP,
    [string]$BackupFile = ''        # -Apply : sauvegarde mysqldump de morocco_travel_db faite juste avant (obligatoire)
)

Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch {}

$ProjectRoot   = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$Sources       = Join-Path $ProjectRoot 'src\main\java\ma\moroccotravel\api'
$DuplicateRadiusMeters = 25          # meme type de service a moins de 25 m : doublon probable
$MaxDistanceToDestinationKm = 60     # un lieu doit etre a moins de 60 km de sa ville
$Utf8 = New-Object System.Text.UTF8Encoding($false)
$ExpectedApiBase = 'http://localhost:8088/api'
$ExpectedDatabase = 'morocco_travel_db'

function Stop-Here([string]$why) { throw "ARRET : $why" }

# ------------------------------------------------------------------------------------------------------------------
# Regles du projet lues dans les sources Java (aucune valeur recopiee a la main)
# ------------------------------------------------------------------------------------------------------------------
function Get-EnumValues([string]$relativePath) {
    $path = Join-Path $Sources $relativePath
    if (-not (Test-Path -LiteralPath $path)) { Stop-Here "enum introuvable : $path" }
    $text = [IO.File]::ReadAllText($path, $Utf8)
    $text = [regex]::Replace($text, '/\*.*?\*/', '', 'Singleline')
    $text = [regex]::Replace($text, '//[^\n]*', '')
    $m = [regex]::Match($text, 'enum\s+\w+\s*\{([^;}]*)')
    if (-not $m.Success) { Stop-Here "enum illisible : $path" }
    $values = @($m.Groups[1].Value -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ -match '^[A-Z_]+$' })
    if ($values.Count -eq 0) { Stop-Here "enum vide : $path" }
    return $values
}
function Get-BoundsConstant([string]$text, [string]$name) {
    $m = [regex]::Match($text, "$name\s*=\s*(-?[0-9.]+)")
    if (-not $m.Success) { Stop-Here "constante $name introuvable dans MoroccoBounds.java" }
    return [double]::Parse($m.Groups[1].Value, [Globalization.CultureInfo]::InvariantCulture)
}

$DestinationCategories = Get-EnumValues 'entity\DestinationCategory.java'
$ActivityCategories    = Get-EnumValues 'entity\ActivityCategory.java'
$ListingStatuses       = Get-EnumValues 'entity\ListingStatus.java'
if ($ListingStatuses -notcontains 'ACTIVE') { Stop-Here "statut ACTIVE absent de ListingStatus" }
$boundsText = [IO.File]::ReadAllText((Join-Path $Sources 'geo\MoroccoBounds.java'), $Utf8)
$Bounds = @{
    MinLat = Get-BoundsConstant $boundsText 'MIN_LATITUDE'; MaxLat = Get-BoundsConstant $boundsText 'MAX_LATITUDE'
    MinLon = Get-BoundsConstant $boundsText 'MIN_LONGITUDE'; MaxLon = Get-BoundsConstant $boundsText 'MAX_LONGITUDE'
}

# ------------------------------------------------------------------------------------------------------------------
# HTTP : GET et POST uniquement, corps lus et envoyes en UTF-8
# ------------------------------------------------------------------------------------------------------------------
Add-Type -AssemblyName System.Net.Http
$script:Http = New-Object System.Net.Http.HttpClient
$script:Http.Timeout = [TimeSpan]::FromSeconds(60)
$script:Token = $null

function Invoke-Api([string]$method, [string]$path, $body = $null) {
    if ($method -ne 'GET' -and $method -ne 'POST') { Stop-Here "methode HTTP interdite par ce script : $method" }
    $request = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::new($method), [Uri]($ApiBase + $path))
    if ($script:Token) { $request.Headers.Authorization = New-Object System.Net.Http.Headers.AuthenticationHeaderValue('Bearer', $script:Token) }
    if ($null -ne $body) {
        $json = $body | ConvertTo-Json -Depth 6 -Compress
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

# ------------------------------------------------------------------------------------------------------------------
# Outils : normalisation des noms, distance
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
function Get-DistanceMeters([double]$lat1, [double]$lon1, [double]$lat2, [double]$lon2) {
    $r = 6371008.8; $p1 = $lat1 * [Math]::PI / 180; $p2 = $lat2 * [Math]::PI / 180
    $dp = ($lat2 - $lat1) * [Math]::PI / 180; $dl = ($lon2 - $lon1) * [Math]::PI / 180
    $h = [Math]::Sin($dp / 2) * [Math]::Sin($dp / 2) + [Math]::Cos($p1) * [Math]::Cos($p2) * [Math]::Sin($dl / 2) * [Math]::Sin($dl / 2)
    return 2 * $r * [Math]::Asin([Math]::Min(1.0, [Math]::Sqrt($h)))
}
function Test-Coordinates($lat, $lon) {
    if ($null -eq $lat -or $null -eq $lon) { return 'coordonnees absentes' }
    if (-not ($lat -is [double] -or $lat -is [decimal] -or $lat -is [int]) -or -not ($lon -is [double] -or $lon -is [decimal] -or $lon -is [int])) { return 'coordonnees non numeriques' }
    if ([double]$lat -lt $Bounds.MinLat -or [double]$lat -gt $Bounds.MaxLat -or [double]$lon -lt $Bounds.MinLon -or [double]$lon -gt $Bounds.MaxLon) { return "coordonnees hors de l'emprise du Maroc ($lat, $lon)" }
    return $null
}
function Test-Text($value, [int]$max, [bool]$required, [string]$label) {
    if ($null -eq $value -or ([string]$value).Trim() -eq '') { if ($required) { return "$label obligatoire" } else { return $null } }
    if (([string]$value).Length -gt $max) { return "$label depasse $max caracteres" }
    return $null
}
function Test-Sources($sources) {
    if (-not $sources -or @($sources).Count -eq 0) { return 'aucune source' }
    foreach ($s in @($sources)) { if (-not $s.url -or $s.url -notmatch '^https://') { return "source invalide ($($s.type))" } }
    return $null
}

# ------------------------------------------------------------------------------------------------------------------
# Plan : validation locale puis comparaison avec l'existant
# ------------------------------------------------------------------------------------------------------------------
function New-Plan($data, $existingDestinations, $existingActivities, $existingRestaurants) {
    $plan = New-Object System.Collections.Generic.List[object]
    $destByKey = @{}
    $seenKeys = @{}

    foreach ($d in @($data.destinations)) {
        $errors = @()
        if (-not $d.key -or $seenKeys.ContainsKey("D:$($d.key)")) { $errors += 'cle absente ou en double' } else { $seenKeys["D:$($d.key)"] = $true }
        foreach ($e in @((Test-Text $d.name 150 $true 'nom'), (Test-Text $d.description 5000 $true 'description'),
                (Test-Text $d.city 100 $true 'ville'), (Test-Text $d.region 100 $true 'region'),
                (Test-Coordinates $d.latitude $d.longitude), (Test-Sources $d.sources))) { if ($e) { $errors += $e } }
        if ($DestinationCategories -notcontains $d.category) { $errors += "categorie de destination inconnue : $($d.category)" }

        $entry = [ordered]@{ Kind = 'Destination'; Key = $d.key; Name = $d.name; City = $d.city; Category = $d.category
                             Latitude = $d.latitude; Longitude = $d.longitude; Action = ''; Reason = ''; ExistingId = $null; Item = $d }
        if ($errors) { $entry.Action = 'REJETE'; $entry.Reason = ($errors -join ' ; ') }
        else {
            $n = Get-NormalizedName $d.name; $c = Get-NormalizedName $d.city
            $same = @($existingDestinations | Where-Object { (Get-NormalizedName $_.name) -eq $n -and (Get-NormalizedName $_.city) -eq $c })
            $close = @($existingDestinations | Where-Object { $null -ne $_.latitude -and $null -ne $_.longitude -and
                       (Get-NormalizedName $_.city) -eq $c -and (Get-DistanceMeters $d.latitude $d.longitude $_.latitude $_.longitude) -le 2000 })
            if ($same.Count -gt 0) {
                $entry.Action = 'EXISTANT'; $entry.ExistingId = $same[0].id
                $entry.Reason = "destination deja presente (id $($same[0].id), nom + ville) : reutilisee, non modifiee"
            } elseif ($close.Count -gt 0) {
                $entry.Action = 'EXISTANT'; $entry.ExistingId = $close[0].id
                $entry.Reason = "destination de la meme ville deja presente a moins de 2 km (id $($close[0].id), '$($close[0].name)') : reutilisee, non modifiee"
            } else { $entry.Action = 'AJOUT' }
        }
        $obj = [pscustomobject]$entry
        $plan.Add($obj)
        $destByKey[$d.key] = $obj
    }

    $groups = @(
        @{ Kind = 'Activite';   Items = @($data.activities);  Existing = $existingActivities },
        @{ Kind = 'Restaurant'; Items = @($data.restaurants); Existing = $existingRestaurants }
    )
    foreach ($g in $groups) {
        foreach ($l in $g.Items) {
            $errors = @()
            if (-not $l.key -or $seenKeys.ContainsKey("L:$($l.key)")) { $errors += 'cle absente ou en double' } else { $seenKeys["L:$($l.key)"] = $true }
            foreach ($e in @((Test-Text $l.name 150 $true 'nom'), (Test-Text $l.description 5000 $true 'description'),
                    (Test-Text $l.address 255 $false 'adresse'), (Test-Coordinates $l.latitude $l.longitude), (Test-Sources $l.sources))) { if ($e) { $errors += $e } }
            if ($g.Kind -eq 'Activite' -and $ActivityCategories -notcontains $l.activityCategory) { $errors += "categorie d'activite inconnue : $($l.activityCategory)" }
            if ($g.Kind -eq 'Restaurant') { $e = Test-Text $l.cuisine 100 $false 'cuisine'; if ($e) { $errors += $e } }
            $dest = $destByKey[$l.destination]
            if (-not $dest) { $errors += "destination inconnue dans le jeu de donnees : $($l.destination)" }
            elseif ($dest.Action -eq 'REJETE') { $errors += "destination rejetee : $($l.destination)" }
            elseif (-not (Test-Coordinates $l.latitude $l.longitude)) {
                $km = (Get-DistanceMeters $l.latitude $l.longitude $dest.Latitude $dest.Longitude) / 1000
                if ($km -gt $MaxDistanceToDestinationKm) { $errors += ("a {0:N0} km de {1} (maximum {2} km)" -f $km, $dest.Name, $MaxDistanceToDestinationKm) }
            }
            $entry = [ordered]@{ Kind = $g.Kind; Key = $l.key; Name = $l.name; City = $(if ($dest) { $dest.City } else { '?' })
                                 Category = $(if ($g.Kind -eq 'Activite') { $l.activityCategory } else { $l.cuisine })
                                 Latitude = $l.latitude; Longitude = $l.longitude; Action = ''; Reason = ''; ExistingId = $null; Item = $l; Destination = $dest }
            if ($errors) { $entry.Action = 'REJETE'; $entry.Reason = ($errors -join ' ; ') }
            else {
                $n = Get-NormalizedName $l.name
                $sameDest = @()
                if ($dest.Action -eq 'EXISTANT') { $sameDest = @($g.Existing | Where-Object { $_.destinationId -eq $dest.ExistingId }) }
                $exact = @($sameDest | Where-Object { (Get-NormalizedName $_.name) -eq $n })
                $similar = @($sameDest | Where-Object { $o = Get-NormalizedName $_.name
                              $o.Length -ge 5 -and $n.Length -ge 5 -and ($o.Contains($n) -or $n.Contains($o)) })
                $near = @($g.Existing | Where-Object { $null -ne $_.latitude -and $null -ne $_.longitude -and
                           (Get-DistanceMeters $l.latitude $l.longitude $_.latitude $_.longitude) -le $DuplicateRadiusMeters })
                if ($exact.Count -gt 0) { $entry.Action = 'IGNORE'; $entry.ExistingId = $exact[0].id; $entry.Reason = "doublon : meme nom dans la meme destination (id $($exact[0].id))" }
                elseif ($similar.Count -gt 0) { $entry.Action = 'IGNORE'; $entry.ExistingId = $similar[0].id; $entry.Reason = "doublon probable : nom proche de '$($similar[0].name)' (id $($similar[0].id)) dans la meme destination" }
                elseif ($near.Count -gt 0) { $entry.Action = 'IGNORE'; $entry.ExistingId = $near[0].id; $entry.Reason = "doublon probable : '$($near[0].name)' (id $($near[0].id)) a moins de $DuplicateRadiusMeters m" }
                else { $entry.Action = 'AJOUT' }
            }
            $plan.Add([pscustomobject]$entry)
        }
    }
    return , $plan
}

function Get-ExistingCatalog {
    $destinations = Get-AllPages '/destinations'
    $activities = Get-AllPages '/activities'
    $restaurants = Get-AllPages '/restaurants'
    # destinationId a plat pour la comparaison (la reponse imbrique la destination)
    foreach ($x in @($activities.ToArray()) + @($restaurants.ToArray())) {
        $id = $null
        if ($x.PSObject.Properties['destination'] -and $x.destination) { $id = $x.destination.id }
        elseif ($x.PSObject.Properties['destinationId']) { $id = $x.destinationId }
        $x | Add-Member -NotePropertyName destinationId -NotePropertyValue $id -Force
    }
    return @{ Destinations = $destinations; Activities = $activities; Restaurants = $restaurants }
}

function Write-Plan($plan, [string]$title) {
    $lines = New-Object System.Collections.Generic.List[string]
    $lines.Add("=== $title ===")
    foreach ($p in $plan) {
        $lines.Add(("[{0,-8}] {1,-11} | {2,-11} | {3} | {4} | {5},{6}{7}" -f $p.Action, $p.Kind, $p.City, $p.Name, $p.Category,
            $p.Latitude, $p.Longitude, $(if ($p.Reason) { "  -> $($p.Reason)" } else { '' })))
    }
    $lines.Add('')
    foreach ($k in 'Destination', 'Activite', 'Restaurant') {
        $sub = @($plan | Where-Object { $_.Kind -eq $k })
        $lines.Add(("{0,-11} : {1,3} a ajouter, {2,3} deja presents, {3,3} doublons ignores, {4,3} rejetes" -f $k,
            @($sub | Where-Object Action -eq 'AJOUT').Count, @($sub | Where-Object Action -eq 'EXISTANT').Count,
            @($sub | Where-Object Action -eq 'IGNORE').Count, @($sub | Where-Object Action -eq 'REJETE').Count))
    }
    $add = @($plan | Where-Object Action -eq 'AJOUT')
    $lines.Add("TOTAL a ajouter : $($add.Count) enregistrement(s), tous avec coordonnees GPS valides, statut ACTIVE.")
    $lines.Add('Repartition par ville des ajouts et lieux deja presents :')
    foreach ($grp in @($plan | Where-Object { $_.Action -eq 'AJOUT' -or $_.Action -eq 'EXISTANT' } | Group-Object City | Sort-Object Name)) {
        $lines.Add(("  {0,-12} {1,3}" -f $grp.Name, $grp.Count))
    }
    foreach ($l in $lines) { Write-Host $l }
    return , $lines
}

function Save-Report($lines, [string]$mode) {
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $path = Join-Path $ReportDir "catalogue-national-$mode-$stamp.txt"
    [IO.File]::WriteAllLines($path, [string[]]$lines, $Utf8)
    Write-Host "`nRapport : $path" -ForegroundColor Cyan
}

# ------------------------------------------------------------------------------------------------------------------
# Execution
# ------------------------------------------------------------------------------------------------------------------
if (-not (Test-Path -LiteralPath $Dataset)) { Stop-Here "jeu de donnees introuvable : $Dataset" }
$data = [IO.File]::ReadAllText($Dataset, $Utf8) | ConvertFrom-Json
if ($data.format -ne 'moroccotravel-catalogue/1') { Stop-Here "format de jeu de donnees inattendu : $($data.format)" }
Write-Host "Jeu de donnees : $Dataset"
Write-Host "API : $ApiBase"
Write-Host "Regles du projet : categories de destination [$($DestinationCategories -join ', ')], d'activite [$($ActivityCategories -join ', ')], emprise lat $($Bounds.MinLat)..$($Bounds.MaxLat) lon $($Bounds.MinLon)..$($Bounds.MaxLon)"

if (-not $Apply) {
    $existing = Get-ExistingCatalog
    Write-Host ("Existant (lecture publique, services ACTIVE seulement) : {0} destinations, {1} activites, {2} restaurants" -f
        $existing.Destinations.Count, $existing.Activities.Count, $existing.Restaurants.Count)
    $plan = New-Plan $data $existing.Destinations $existing.Activities $existing.Restaurants
    $lines = Write-Plan $plan 'APERCU (dry-run) : aucune ecriture'
    $lines.Add('Limite du dry-run : les services INACTIVE ne sont visibles qu''avec un compte administrateur ; le mode -Apply refait cette comparaison connecte.')
    Write-Host $lines[$lines.Count - 1] -ForegroundColor Yellow
    Save-Report $lines 'dry-run'
    exit 0
}

# ---- Import reel ----
# Cible : uniquement le backend local 8088, profil dev, base morocco_travel_db
if ($ApiBase -ne $ExpectedApiBase) { Stop-Here "import reel refuse : l'API doit etre $ExpectedApiBase (recu : $ApiBase)" }
foreach ($scope in 'Process', 'User', 'Machine') {
    foreach ($n in 'SPRING_PROFILES_ACTIVE', 'SPRING_DATASOURCE_URL') {
        $v = [Environment]::GetEnvironmentVariable($n, $scope)
        if ($v -and -not ($n -eq 'SPRING_PROFILES_ACTIVE' -and $v -eq 'dev')) { Stop-Here "variable $n definie ($scope) : profil ou base du backend incertains" }
    }
}
$devProps = [IO.File]::ReadAllText((Join-Path $ProjectRoot 'src\main\resources\application-dev.properties'), $Utf8)
$urlMatch = [regex]::Match($devProps, '(?m)^spring\.datasource\.url=jdbc:mysql://localhost:3306/([A-Za-z0-9_]+)')
if (-not $urlMatch.Success -or $urlMatch.Groups[1].Value -ne $ExpectedDatabase) { Stop-Here "application-dev.properties ne cible pas $ExpectedDatabase sur localhost:3306" }

# Sauvegarde obligatoire, verifiee avant toute connexion
if (-not $BackupFile) { Stop-Here "import reel refuse : -BackupFile <sauvegarde mysqldump de $ExpectedDatabase> est obligatoire" }
if (-not (Test-Path -LiteralPath $BackupFile -PathType Leaf)) { Stop-Here "sauvegarde introuvable : $BackupFile" }
$bk = Get-Item -LiteralPath $BackupFile
if ($bk.Length -lt 1024) { Stop-Here "sauvegarde trop petite ($($bk.Length) octets) : $BackupFile" }
if ($bk.LastWriteTime -lt (Get-Date).AddHours(-2)) { Stop-Here "sauvegarde de plus de 2 heures ($($bk.LastWriteTime)) : refaites-la juste avant l'import" }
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

Write-Host "`nIMPORT REEL : connexion administrateur requise." -ForegroundColor Yellow
$email = Read-Host 'Email administrateur'
$secure = Read-Host 'Mot de passe' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $login = Invoke-Api 'POST' '/auth/login' ([ordered]@{ email = $email; password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr); $secure.Dispose() }
if ($login.Status -ne 200 -or -not $login.Data.accessToken) { Stop-Here "connexion refusee (statut $($login.Status))" }
if (@($login.Data.user.roles) -notcontains 'ADMIN') { Stop-Here "le compte n'a pas le role ADMIN" }
$script:Token = $login.Data.accessToken
Write-Host "Connecte (jeton valable $($login.Data.expiresIn) s)."

$existing = Get-ExistingCatalog
$before = @{
    Destinations = @($existing.Destinations | ForEach-Object { $_.id })
    Activities   = @($existing.Activities | ForEach-Object { $_.id })
    Restaurants  = @($existing.Restaurants | ForEach-Object { $_.id })
}
Write-Host ("Existant (vue administrateur, tous statuts) : {0} destinations, {1} activites, {2} restaurants" -f
    $before.Destinations.Count, $before.Activities.Count, $before.Restaurants.Count)
$plan = New-Plan $data $existing.Destinations $existing.Activities $existing.Restaurants
$lines = Write-Plan $plan 'PLAN D''IMPORT (vue administrateur)'
$toAdd = @($plan | Where-Object Action -eq 'AJOUT')
if ($toAdd.Count -eq 0) { $lines.Add('Rien a ajouter : catalogue deja a jour.'); Save-Report $lines 'apply'; exit 0 }
$summary = @(
    '', '=== AVANT CONFIRMATION ===',
    "URL du backend          : $ApiBase",
    "Base ciblee             : $ExpectedDatabase (profil dev : application-dev.properties, aucune surcharge par variable d'environnement)",
    "Enregistrements a ajouter : $($toAdd.Count) (destinations $(@($toAdd | Where-Object Kind -eq 'Destination').Count), activites $(@($toAdd | Where-Object Kind -eq 'Activite').Count), restaurants $(@($toAdd | Where-Object Kind -eq 'Restaurant').Count))",
    "Doublons ignores        : $(@($plan | Where-Object Action -eq 'IGNORE').Count) ; destinations deja presentes reutilisees : $(@($plan | Where-Object Action -eq 'EXISTANT').Count) ; rejetes : $(@($plan | Where-Object Action -eq 'REJETE').Count)",
    "Sauvegarde              : $BackupSummary")
foreach ($l in $summary) { $lines.Add($l); Write-Host $l -ForegroundColor Cyan }
$answer = Read-Host "`nTapez exactement IMPORTER pour ajouter $($toAdd.Count) enregistrement(s) (toute autre reponse arrete sans ecriture)"
if ($answer -cne 'IMPORTER') { Write-Host 'Arret sans ecriture.'; $lines.Add('Arret sans ecriture (confirmation absente).'); Save-Report $lines 'apply'; exit 1 }

$lines.Add(''); $lines.Add('=== EXECUTION ===')
$created = @{ Destination = 0; Activite = 0; Restaurant = 0 }
$ignoredByServer = 0
$failure = $null
foreach ($p in $plan) {
    if ($failure) { break }
    if ($p.Action -ne 'AJOUT') { continue }
    $i = $p.Item
    if ($p.Kind -eq 'Destination') {
        $path = '/destinations'
        $body = [ordered]@{ name = $i.name; description = $i.description; city = $i.city; region = $i.region; category = $i.category
                            imageUrl = $null; latitude = [double]$i.latitude; longitude = [double]$i.longitude }
    } else {
        $destId = $p.Destination.ExistingId   # id existant, ou id attribue a la creation ci-dessus
        if (-not $destId) { $lines.Add("[NON FAIT] $($p.Kind) $($p.Name) : destination non creee"); continue }
        $common = [ordered]@{ destinationId = $destId; name = $i.name; description = $i.description; address = $i.address
                              latitude = [double]$i.latitude; longitude = [double]$i.longitude; imageUrl = $null; status = 'ACTIVE' }
        if ($p.Kind -eq 'Activite') {
            $path = '/activities'; $body = $common; $body.activityCategory = $i.activityCategory; $body.durationMinutes = $null; $body.price = $null
        } else {
            $path = '/restaurants'; $body = $common; $body.cuisine = $i.cuisine; $body.priceRange = $null; $body.averagePrice = $null; $body.openingHours = @()
        }
    }
    $r = Invoke-Api 'POST' $path $body
    if ($r.Status -eq 201) {
        $p.ExistingId = $r.Data.id; $p.Action = 'AJOUTE'; $created[$p.Kind]++
        $lines.Add("[AJOUTE ] $($p.Kind) id $($r.Data.id) : $($p.Name) ($($p.City))")
    } elseif ($r.Status -eq 409) {
        $ignoredByServer++; $p.Action = 'IGNORE'
        $lines.Add("[IGNORE ] $($p.Kind) $($p.Name) : doublon refuse par le serveur (409)")
        if ($p.Kind -eq 'Destination') { $failure = "destination $($p.Name) refusee comme doublon : relancez le script (elle sera reutilisee)" }
    } else {
        $failure = "$($p.Kind) $($p.Name) : statut $($r.Status) $($r.Text)"
    }
}
if ($failure) { $lines.Add("ARRET : $failure"); Write-Host "ARRET : $failure" -ForegroundColor Red }

# ---- Verifications apres import ----
$after = Get-ExistingCatalog
$afterIds = @{
    Destinations = @($after.Destinations | ForEach-Object { $_.id })
    Activities   = @($after.Activities | ForEach-Object { $_.id })
    Restaurants  = @($after.Restaurants | ForEach-Object { $_.id })
}
$missing = @()
foreach ($k in 'Destinations', 'Activities', 'Restaurants') { $missing += @($before[$k] | Where-Object { $afterIds[$k] -notcontains $_ } | ForEach-Object { "$k#$_" }) }
$lines.Add('')
$lines.Add("Ajoutes : $($created.Destination) destination(s), $($created.Activite) activite(s), $($created.Restaurant) restaurant(s) ; doublons refuses par le serveur : $ignoredByServer")
$lines.Add("Anciens enregistrements absents apres import : $(if ($missing) { $missing -join ', ' } else { 'aucun (tous conserves)' })")
$lines.Add(("Totaux apres import : {0} destinations, {1} activites, {2} restaurants" -f $afterIds.Destinations.Count, $afterIds.Activities.Count, $afterIds.Restaurants.Count))
foreach ($l in $lines[($lines.Count - 3)..($lines.Count - 1)]) { Write-Host $l }
Save-Report $lines 'apply'
$script:Token = $null
if ($failure -or $missing) { exit 1 }
exit 0
