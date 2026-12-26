<#
  Import ADDITIF des hebergements (hebergements.json) par l'API REST d'administration existante.

  Modes :
    import-hebergements.ps1              apercu (dry-run, mode par defaut) : lectures publiques GET uniquement,
                                         aucune connexion, aucune ecriture
    import-hebergements.ps1 -Apply -BackupFile <sauvegarde.sql>
                                         import reel : verification de la cible (API locale 8088, profil dev,
                                         base morocco_travel_db) et de la sauvegarde, connexion administrateur (mot de
                                         passe saisi masque), nouvel apercu avec la vue administrateur (statuts INACTIVE
                                         compris), confirmation tapee "HEBERGEMENTS", puis un POST par nouvel hebergement

  Garanties :
    - seules les methodes GET et POST sont possibles (aucun PUT, PATCH ni DELETE) : aucun hebergement existant
      (LallaBaya compris), aucune destination ni aucune autre donnee n'est modifie ;
    - aucune destination n'est creee : chaque hebergement est rattache a une destination deja presente (meme ville) ;
    - idempotent : un hebergement deja present (meme nom dans la meme destination, nom proche dans la meme
      destination, ou hebergement a moins de 25 m) est ignore et signale ; une seconde execution n'ajoute rien ;
    - validation locale avant tout envoi : champs obligatoires et longueurs du DTO AccommodationRequest, type lu dans
      l'enum Java AccommodationType, etoiles 1 a 5, prix positif, coordonnees dans l'emprise MoroccoBounds, distance a
      la ville, sources en https, etoiles et prix accompagnes de leur source ;
    - photos : licence libre uniquement (CC BY, CC BY-SA, CC0 ; ni NC ni ND), URL Wikimedia Commons joignable et de
      type image, et credit identique dans le frontend (accommodation-photo-credits.ts : URL, auteur, licence, lien,
      source, description, marque "photo d'illustration") ;
    - apres import : chaque hebergement existant avant l'import est relu et compare champ par champ (il doit etre
      identique), et chaque hebergement cree est relu et compare au jeu de donnees ;
    - chaque POST est une transaction du serveur ; l'import n'est pas une transaction globale : a la premiere erreur
      inattendue, le script s'arrete sans autre ecriture et une nouvelle execution reprend sans doublon (le serveur
      refuse aussi les doublons : contrainte unique destination + type + nom -> 409, compte comme ignore).
#>
param(
    [switch]$Apply,
    [string]$ApiBase = 'http://localhost:8088/api',
    [string]$Dataset = (Join-Path $PSScriptRoot 'hebergements.json'),
    [string]$FrontendCredits = (Join-Path $PSScriptRoot '..\..\..\..\frontend\src\app\features\catalog\accommodations\accommodation-photo-credits.ts'),
    [string]$ReportDir = $env:TEMP,
    [string]$BackupFile = ''        # -Apply : sauvegarde mysqldump de morocco_travel_db faite juste avant (obligatoire)
)

Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch {}

$ProjectRoot   = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$Sources       = Join-Path $ProjectRoot 'src\main\java\ma\moroccotravel\api'
$DuplicateRadiusMeters = 25
$MaxDistanceToDestinationKm = 60
$Utf8 = New-Object System.Text.UTF8Encoding($false)
$ExpectedApiBase = 'http://localhost:8088/api'
$ExpectedDatabase = 'morocco_travel_db'
$Confirmation = 'HEBERGEMENTS'
$BackupTables = 'destinations', 'listings', 'accommodations', 'media'
$AllowedLicenses = @{
    'CC0'          = 'https://creativecommons.org/publicdomain/zero/1.0/'
    'CC BY 2.0'    = 'https://creativecommons.org/licenses/by/2.0/'
    'CC BY 3.0'    = 'https://creativecommons.org/licenses/by/3.0/'
    'CC BY 4.0'    = 'https://creativecommons.org/licenses/by/4.0/'
    'CC BY-SA 2.0' = 'https://creativecommons.org/licenses/by-sa/2.0/'
    'CC BY-SA 3.0' = 'https://creativecommons.org/licenses/by-sa/3.0/'
    'CC BY-SA 4.0' = 'https://creativecommons.org/licenses/by-sa/4.0/'
}
$RepresentativePrefix = "Photo d'illustration : "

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

$AccommodationTypes = Get-EnumValues 'entity\AccommodationType.java'
$ListingStatuses    = Get-EnumValues 'entity\ListingStatus.java'
if ($ListingStatuses -notcontains 'ACTIVE') { Stop-Here "statut ACTIVE absent de ListingStatus" }
$boundsText = [IO.File]::ReadAllText((Join-Path $Sources 'geo\MoroccoBounds.java'), $Utf8)
$Bounds = @{
    MinLat = Get-BoundsConstant $boundsText 'MIN_LATITUDE'; MaxLat = Get-BoundsConstant $boundsText 'MAX_LATITUDE'
    MinLon = Get-BoundsConstant $boundsText 'MIN_LONGITUDE'; MaxLon = Get-BoundsConstant $boundsText 'MAX_LONGITUDE'
}

# ------------------------------------------------------------------------------------------------------------------
# HTTP : GET et POST uniquement vers l'API, corps lus et envoyes en UTF-8
# ------------------------------------------------------------------------------------------------------------------
Add-Type -AssemblyName System.Net.Http
$script:Http = New-Object System.Net.Http.HttpClient
$script:Http.Timeout = [TimeSpan]::FromSeconds(60)
$script:ImageHttp = New-Object System.Net.Http.HttpClient
$script:ImageHttp.Timeout = [TimeSpan]::FromSeconds(30)
[void]$script:ImageHttp.DefaultRequestHeaders.UserAgent.TryParseAdd('MoroccoTravelAI-import/1.0 (academic project)')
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

function Test-ImageUrl([string]$url) {
    $status = 0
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
        if ($status -ne 429 -and $status -lt 500) { return "URL de la photo : statut $status, type '$type'" }
        Start-Sleep -Seconds (5 * $attempt)
    }
    return "URL de la photo : statut $status apres 3 essais"
}

# ------------------------------------------------------------------------------------------------------------------
# Credits du frontend (accommodation-photo-credits.ts) : chaque photo doit y figurer a l'identique
# ------------------------------------------------------------------------------------------------------------------
function Read-FrontendCredits([string]$path) {
    if (-not (Test-Path -LiteralPath $path)) { Stop-Here "fichier de credits du frontend introuvable : $path" }
    $text = [IO.File]::ReadAllText((Resolve-Path -LiteralPath $path).Path, $Utf8)
    $credits = @{}
    foreach ($block in [regex]::Matches($text, '\{([^{}]*?imageUrl:[^{}]*?)\}', 'Singleline')) {
        $entry = @{}
        foreach ($m in [regex]::Matches($block.Groups[1].Value, "(\w+):\s*(?:'((?:[^'\\]|\\.)*)'|""((?:[^""\\]|\\.)*)"")")) {
            $raw = if ($m.Groups[2].Success) { $m.Groups[2].Value } else { $m.Groups[3].Value }
            $entry[$m.Groups[1].Value] = [regex]::Replace($raw, '\\(.)', '$1')
        }
        $entry['representative'] = [regex]::IsMatch($block.Groups[1].Value, '\brepresentative:\s*true\b')
        if ($entry.ContainsKey('imageUrl')) {
            if ($credits.ContainsKey($entry['imageUrl'])) { Stop-Here "credit en double dans le frontend : $($entry['imageUrl'])" }
            $credits[$entry['imageUrl']] = $entry
        }
    }
    return $credits
}

# ------------------------------------------------------------------------------------------------------------------
# Outils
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
function Test-IsNumber($v) { return ($v -is [double] -or $v -is [decimal] -or $v -is [int] -or $v -is [long]) }
function Test-Coordinates($lat, $lon) {
    if ($null -eq $lat -or $null -eq $lon) { return 'coordonnees absentes' }
    if (-not (Test-IsNumber $lat) -or -not (Test-IsNumber $lon)) { return 'coordonnees non numeriques' }
    if ([double]$lat -lt $Bounds.MinLat -or [double]$lat -gt $Bounds.MaxLat -or [double]$lon -lt $Bounds.MinLon -or [double]$lon -gt $Bounds.MaxLon) { return "coordonnees hors de l'emprise du Maroc ($lat, $lon)" }
    return $null
}
function Test-Text($value, [int]$max, [bool]$required, [string]$label) {
    if ($null -eq $value -or ([string]$value).Trim() -eq '') { if ($required) { return "$label obligatoire" } else { return $null } }
    if (([string]$value).Length -gt $max) { return "$label depasse $max caracteres" }
    return $null
}
function Get-Prop($obj, [string]$name) {
    if ($null -eq $obj) { return $null }
    $p = $obj.PSObject.Properties[$name]
    if ($p) { return $p.Value } else { return $null }
}
# Forme canonique d'une valeur lue en JSON (texte comparable a l'identique). Toujours appeler avec -Value : sous
# PowerShell 5.1, la forme positionnelle "ConvertTo-Canonical @(<List[object]>)" echoue a la liaison du parametre
# ("Les types des arguments ne correspondent pas"). Les collections sont traitees avant les objets, et une collection
# est enumeree element par element (jamais par ses proprietes Count, Length...).
function ConvertTo-Canonical {
    param([AllowNull()][object]$Value)
    if ($null -eq $Value) { return 'null' }
    if ($Value -is [string]) { return 's:' + $Value }
    if ($Value -is [bool]) { return 'b:' + $Value }
    if ($Value -is [ValueType]) { return 'n:' + ([double]$Value).ToString('R', [Globalization.CultureInfo]::InvariantCulture) }
    if ($Value -is [System.Collections.IDictionary]) {
        return '{' + ((@($Value.Keys | ForEach-Object { [string]$_ } | Sort-Object | ForEach-Object { $_ + '=' + (ConvertTo-Canonical -Value $Value[$_]) })) -join ',') + '}'
    }
    if ($Value -is [System.Collections.IEnumerable]) {
        $parts = New-Object System.Collections.Generic.List[string]
        foreach ($item in $Value) { $parts.Add((ConvertTo-Canonical -Value $item)) }
        return '[' + ($parts -join ',') + ']'
    }
    if ($Value -is [System.Management.Automation.PSCustomObject]) {
        return '{' + ((@($Value.PSObject.Properties | Sort-Object Name | ForEach-Object { $_.Name + '=' + (ConvertTo-Canonical -Value $_.Value) })) -join ',') + '}'
    }
    return 'o:' + [string]$Value
}
# Forme canonique d'une liste d'enregistrements (List[object] renvoyee par Get-AllPages)
function ConvertTo-CanonicalList($items) {
    return (ConvertTo-Canonical -Value ([object[]]@($items | ForEach-Object { $_ })))
}

# ------------------------------------------------------------------------------------------------------------------
# Validation d'un hebergement du jeu de donnees (y compris sa photo)
# ------------------------------------------------------------------------------------------------------------------
function Test-Accommodation($a, $credits, [bool]$checkUrls) {
    $errors = @()
    foreach ($e in @((Test-Text $a.name 150 $true 'nom'), (Test-Text $a.description 5000 $true 'description'),
            (Test-Text $a.address 255 $false 'adresse'), (Test-Coordinates $a.latitude $a.longitude))) { if ($e) { $errors += $e } }
    if ($AccommodationTypes -notcontains $a.accommodationType) { $errors += "type d'hebergement inconnu : $($a.accommodationType)" }
    if ($null -ne $a.starRating) {
        if (-not ($a.starRating -is [int] -or $a.starRating -is [long]) -or $a.starRating -lt 1 -or $a.starRating -gt 5) { $errors += "etoiles invalides : $($a.starRating)" }
        if (-not (Get-Prop $a 'starSource')) { $errors += 'etoiles sans source (starSource)' }
    }
    if ($null -ne $a.pricePerNight) {
        if (-not (Test-IsNumber $a.pricePerNight) -or [decimal]$a.pricePerNight -lt 0 -or [decimal]$a.pricePerNight -ge 100000000) { $errors += "prix invalide : $($a.pricePerNight)" }
        if (-not (Get-Prop $a 'priceSource')) { $errors += 'prix sans source (priceSource)' }
    }
    foreach ($t in 'checkInTime', 'checkOutTime') { if ($null -ne (Get-Prop $a $t)) { $errors += "$t renseigne sans source verifiee" } }
    if (-not $a.sources -or @($a.sources).Count -eq 0) { $errors += 'aucune source' }
    else { foreach ($s in @($a.sources)) { if (-not $s.url -or $s.url -notmatch '^https://') { $errors += "source invalide ($($s.type))" } } }

    $p = Get-Prop $a 'photo'
    if (-not $p) { $errors += 'photo absente' }
    else {
        $representative = [bool](Get-Prop $p 'representative')
        if (-not $AllowedLicenses.ContainsKey([string]$p.license)) { $errors += "licence de photo non retenue : $($p.license)" }
        elseif ($AllowedLicenses[[string]$p.license] -ne $p.licenseUrl) { $errors += "lien de licence incoherent : $($p.licenseUrl)" }
        if (-not $p.author -or ([string]$p.author).Length -gt 60) { $errors += 'auteur de la photo absent ou trop long' }
        if ($p.imageUrl -notmatch '^https://(thumb|upload)\.wikimedia\.org/wikipedia/commons/' -or ([string]$p.imageUrl).Length -gt 500 -or $p.imageUrl -match 'utm_') { $errors += "URL de photo non conforme : $($p.imageUrl)" }
        if ($p.sourceUrl -notmatch '^https://commons\.wikimedia\.org/wiki/File:') { $errors += "page source de la photo non conforme : $($p.sourceUrl)" }
        if ($representative -ne ([string]$p.description).StartsWith($RepresentativePrefix)) { $errors += "description de photo incoherente avec la marque 'photo d'illustration'" }
        $c = $credits[[string]$p.imageUrl]
        if (-not $c) { $errors += 'photo absente des credits du frontend' }
        else {
            foreach ($f in 'description', 'author', 'license', 'licenseUrl', 'sourceUrl') { if ($c[$f] -cne [string]$p.$f) { $errors += "credit du frontend different ($f)" } }
            if ($c['representative'] -ne $representative) { $errors += "credit du frontend different (representative)" }
        }
        if ($checkUrls -and -not $errors) { $e = Test-ImageUrl ([string]$p.imageUrl); if ($e) { $errors += $e } }
    }
    return $errors
}

# ------------------------------------------------------------------------------------------------------------------
# Plan : validation locale puis comparaison avec l'existant
# ------------------------------------------------------------------------------------------------------------------
function New-Plan($data, $existingDestinations, $existingAccommodations, $credits, [bool]$checkUrls) {
    $plan = New-Object System.Collections.Generic.List[object]
    $seenKeys = @{}; $seenNames = @{}
    foreach ($a in @($data.accommodations)) {
        $errors = @()
        if (-not $a.key -or $seenKeys.ContainsKey($a.key)) { $errors += 'cle absente ou en double' } else { $seenKeys[$a.key] = $true }
        $errors += @(Test-Accommodation $a $credits $checkUrls)
        $c = Get-NormalizedName $a.destination
        $dests = @($existingDestinations | Where-Object { (Get-NormalizedName $_.city) -eq $c -and (Get-NormalizedName $_.name) -eq $c })
        $dest = $null
        if ($dests.Count -ne 1) { $errors += "destination '$($a.destination)' : $($dests.Count) correspondance(s) dans la base (une seule attendue ; aucune n'est creee)" }
        else {
            $dest = $dests[0]
            if (-not (Test-Coordinates $a.latitude $a.longitude) -and $null -ne $dest.latitude) {
                $km = (Get-DistanceMeters $a.latitude $a.longitude $dest.latitude $dest.longitude) / 1000
                if ($km -gt $MaxDistanceToDestinationKm) { $errors += ("a {0:N0} km de {1} (maximum {2} km)" -f $km, $dest.name, $MaxDistanceToDestinationKm) }
            }
        }
        $nameKey = "$c|$(Get-NormalizedName $a.name)"
        if ($seenNames.ContainsKey($nameKey)) { $errors += 'nom en double dans le jeu de donnees' } else { $seenNames[$nameKey] = $true }

        $entry = [ordered]@{ Key = $a.key; Name = $a.name; City = $a.destination; Type = $a.accommodationType
                             Latitude = $a.latitude; Longitude = $a.longitude; Action = ''; Reason = ''; ExistingId = $null
                             DestinationId = $(if ($dest) { $dest.id } else { $null }); Item = $a }
        if ($errors) { $entry.Action = 'REJETE'; $entry.Reason = ($errors -join ' ; ') }
        else {
            $n = Get-NormalizedName $a.name
            $sameDest = @($existingAccommodations | Where-Object { $_.destinationId -eq $dest.id })
            $exact = @($sameDest | Where-Object { (Get-NormalizedName $_.name) -eq $n })
            $similar = @($sameDest | Where-Object { $o = Get-NormalizedName $_.name
                          $o.Length -ge 5 -and $n.Length -ge 5 -and ($o.Contains($n) -or $n.Contains($o)) })
            $near = @($existingAccommodations | Where-Object { $null -ne $_.latitude -and $null -ne $_.longitude -and
                       (Get-DistanceMeters $a.latitude $a.longitude $_.latitude $_.longitude) -le $DuplicateRadiusMeters })
            if ($exact.Count -gt 0) { $entry.Action = 'IGNORE'; $entry.ExistingId = $exact[0].id; $entry.Reason = "doublon : meme nom dans la meme destination (id $($exact[0].id))" }
            elseif ($similar.Count -gt 0) { $entry.Action = 'IGNORE'; $entry.ExistingId = $similar[0].id; $entry.Reason = "doublon probable : nom proche de '$($similar[0].name)' (id $($similar[0].id))" }
            elseif ($near.Count -gt 0) { $entry.Action = 'IGNORE'; $entry.ExistingId = $near[0].id; $entry.Reason = "doublon probable : '$($near[0].name)' (id $($near[0].id)) a moins de $DuplicateRadiusMeters m" }
            else { $entry.Action = 'AJOUT' }
        }
        $plan.Add([pscustomobject]$entry)
    }
    return , $plan
}

function Get-Existing {
    $destinations = Get-AllPages '/destinations'
    $accommodations = Get-AllPages '/accommodations'
    foreach ($x in $accommodations) {
        $id = $null
        if ($x.PSObject.Properties['destination'] -and $x.destination) { $id = $x.destination.id }
        $x | Add-Member -NotePropertyName destinationId -NotePropertyValue $id -Force
    }
    return @{ Destinations = $destinations; Accommodations = $accommodations }
}

function Write-Plan($plan, $existing, [string]$title) {
    $lines = New-Object System.Collections.Generic.List[string]
    $lines.Add("=== $title ===")
    $lines.Add('Hebergements existants (conserves tels quels) :')
    foreach ($x in $existing.Accommodations) { $lines.Add(("  id {0,-4} | {1} | {2} | {3}" -f $x.id, $(if ($x.destination) { $x.destination.name } else { '?' }), $x.name, $x.accommodationType)) }
    $i = 0
    foreach ($p in $plan) {
        $i++
        $a = $p.Item
        $lines.Add(("{0,2}. [{1,-7}] {2,-11} | {3,-11} | {4}{5}" -f $i, $p.Action, $p.City, $p.Type, $p.Name, $(if ($p.Reason) { "  -> $($p.Reason)" } else { '' })))
        if ($p.Action -eq 'AJOUT') {
            $ph = $a.photo
            $lines.Add("      destination id $($p.DestinationId) ; GPS $($a.latitude), $($a.longitude) ; adresse : $(if ($a.address) { $a.address } else { '(non renseignee)' })")
            $lines.Add("      etoiles : $(if ($null -ne $a.starRating) { "$($a.starRating) ($($a.starSource))" } else { '(non renseignees)' }) ; prix/nuit : $(if ($null -ne $a.pricePerNight) { "$($a.pricePerNight) MAD ($($a.priceSource))" } else { '(non renseigne)' })")
            $lines.Add("      photo : $($ph.author) - $($ph.license)$(if (Get-Prop $ph 'representative') { " - PHOTO D'ILLUSTRATION" } else { " - l'etablissement lui-meme" })")
            $lines.Add("              $($ph.imageUrl)")
        }
    }
    $lines.Add('')
    $lines.Add(("A ajouter : {0} ; doublons ignores : {1} ; rejetes : {2}" -f @($plan | Where-Object Action -eq 'AJOUT').Count,
        @($plan | Where-Object Action -eq 'IGNORE').Count, @($plan | Where-Object Action -eq 'REJETE').Count))
    $add = @($plan | Where-Object Action -eq 'AJOUT')
    $lines.Add(("Photos des ajouts : {0} de l'etablissement, {1} d'illustration ; sans photo : {2}" -f
        @($add | Where-Object { -not (Get-Prop $_.Item.photo 'representative') }).Count, @($add | Where-Object { Get-Prop $_.Item.photo 'representative' }).Count,
        @($add | Where-Object { -not (Get-Prop $_.Item 'photo') }).Count))
    $lines.Add('Repartition des ajouts par type : ' + ((@($add | Group-Object Type | Sort-Object Name | ForEach-Object { "$($_.Name) $($_.Count)" })) -join ', '))
    $lines.Add('Repartition des ajouts par ville : ' + ((@($add | Group-Object City | Sort-Object Name | ForEach-Object { "$($_.Name) $($_.Count)" })) -join ', '))
    $lines.Add(("Total apres import prevu : {0} hebergement(s) ({1} existant(s) + {2})" -f ($existing.Accommodations.Count + $add.Count), $existing.Accommodations.Count, $add.Count))
    foreach ($l in $lines) { Write-Host $l }
    return , $lines
}

function Save-Report($lines, [string]$mode) {
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $path = Join-Path $ReportDir "hebergements-$mode-$stamp.txt"
    [IO.File]::WriteAllLines($path, [string[]]$lines, $Utf8)
    Write-Host "`nRapport : $path" -ForegroundColor Cyan
}

function New-Body($p) {
    $a = $p.Item
    return [ordered]@{
        destinationId = $p.DestinationId; name = $a.name; description = $a.description; address = $a.address
        latitude = [double]$a.latitude; longitude = [double]$a.longitude; imageUrl = $a.photo.imageUrl; status = 'ACTIVE'
        accommodationType = $a.accommodationType
        starRating = $(if ($null -ne $a.starRating) { [int]$a.starRating } else { $null })
        pricePerNight = $(if ($null -ne $a.pricePerNight) { [decimal]$a.pricePerNight } else { $null })
        checkInTime = $null; checkOutTime = $null
    }
}

# ------------------------------------------------------------------------------------------------------------------
# Execution
# ------------------------------------------------------------------------------------------------------------------
if (-not (Test-Path -LiteralPath $Dataset)) { Stop-Here "jeu de donnees introuvable : $Dataset" }
$data = [IO.File]::ReadAllText($Dataset, $Utf8) | ConvertFrom-Json
if ($data.format -ne 'moroccotravel-hebergements/1') { Stop-Here "format de jeu de donnees inattendu : $($data.format)" }
$credits = Read-FrontendCredits $FrontendCredits
Write-Host "Jeu de donnees : $Dataset ($(@($data.accommodations).Count) hebergements)"
Write-Host "Credits du frontend : $FrontendCredits ($($credits.Count) credits)"
Write-Host "API : $ApiBase"
Write-Host "Regles du projet : types [$($AccommodationTypes -join ', ')], emprise lat $($Bounds.MinLat)..$($Bounds.MaxLat) lon $($Bounds.MinLon)..$($Bounds.MaxLon)"

if (-not $Apply) {
    $existing = Get-Existing
    Write-Host ("Existant (lecture publique, services ACTIVE seulement) : {0} destinations, {1} hebergement(s)" -f $existing.Destinations.Count, $existing.Accommodations.Count)
    Write-Host 'Verification des 20 URL de photos (lecture du premier kilo-octet)...'
    $plan = New-Plan $data $existing.Destinations $existing.Accommodations $credits $true
    $lines = Write-Plan $plan $existing 'APERCU (dry-run) : aucune ecriture'
    $lines.Add('Limite du dry-run : les hebergements INACTIVE ne sont visibles qu''avec un compte administrateur ; le mode -Apply refait cette comparaison connecte.')
    Write-Host $lines[$lines.Count - 1] -ForegroundColor Yellow
    Save-Report $lines 'dry-run'
    if (@($plan | Where-Object Action -eq 'REJETE').Count -gt 0) { exit 1 }
    exit 0
}

# ---- Import reel ----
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

if (-not $BackupFile) { Stop-Here "import reel refuse : -BackupFile <sauvegarde mysqldump de $ExpectedDatabase> est obligatoire" }
if (-not (Test-Path -LiteralPath $BackupFile -PathType Leaf)) { Stop-Here "sauvegarde introuvable : $BackupFile" }
$bk = Get-Item -LiteralPath $BackupFile
if ($bk.Length -lt 1024) { Stop-Here "sauvegarde trop petite ($($bk.Length) octets) : $BackupFile" }
if ($bk.LastWriteTime -lt (Get-Date).AddHours(-2)) { Stop-Here "sauvegarde de plus de 2 heures ($($bk.LastWriteTime)) : refaites-la juste avant l'import" }
$useLines = New-Object System.Collections.Generic.List[string]; $tables = 0; $last = ''; $found = @{}
$reader = New-Object System.IO.StreamReader($bk.FullName, $Utf8)
try {
    while ($null -ne ($line = $reader.ReadLine())) {
        if ($line.StartsWith('USE ')) { $useLines.Add($line) }
        elseif ($line.StartsWith('CREATE TABLE ')) { $tables++; $t = [regex]::Match($line, '^CREATE TABLE `([^`]+)`'); if ($t.Success) { $found[$t.Groups[1].Value] = $true } }
        if ($line.Trim()) { $last = $line }
    }
} finally { $reader.Dispose() }
if ($useLines.Count -ne 1 -or $useLines[0] -ne "USE ``$ExpectedDatabase``;") { Stop-Here "la sauvegarde ne contient pas exactement la base $ExpectedDatabase (USE trouves : $($useLines -join ' | '))" }
$missingTables = @($BackupTables | Where-Object { -not $found.ContainsKey($_) })
if ($missingTables) { Stop-Here "la sauvegarde ne contient pas les tables : $($missingTables -join ', ')" }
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

$existing = Get-Existing
$before = @{}
foreach ($x in $existing.Accommodations) { $before[[string]$x.id] = ConvertTo-Canonical -Value $x }
$destinationsBefore = ConvertTo-CanonicalList $existing.Destinations
Write-Host ("Existant (vue administrateur, tous statuts) : {0} destinations, {1} hebergement(s)" -f $existing.Destinations.Count, $existing.Accommodations.Count)
$plan = New-Plan $data $existing.Destinations $existing.Accommodations $credits $true
$lines = Write-Plan $plan $existing 'PLAN D''IMPORT (vue administrateur)'
$toAdd = @($plan | Where-Object Action -eq 'AJOUT')
if (@($plan | Where-Object Action -eq 'REJETE').Count -gt 0) { $lines.Add('Arret sans ecriture : au moins un hebergement est rejete (voir le plan).'); Save-Report $lines 'apply'; exit 1 }
if ($toAdd.Count -eq 0) { $lines.Add('Rien a ajouter : hebergements deja a jour.'); Save-Report $lines 'apply'; exit 0 }
$summary = @(
    '', '=== AVANT CONFIRMATION ===',
    "URL du backend          : $ApiBase",
    "Base ciblee             : $ExpectedDatabase (profil dev : application-dev.properties, aucune surcharge par variable d'environnement)",
    "Hebergements a ajouter  : $($toAdd.Count) (POST uniquement ; aucun hebergement existant ni aucune destination modifies)",
    "Doublons ignores        : $(@($plan | Where-Object Action -eq 'IGNORE').Count)",
    "Sauvegarde              : $BackupSummary")
foreach ($l in $summary) { $lines.Add($l); Write-Host $l -ForegroundColor Cyan }
$answer = Read-Host "`nTapez exactement $Confirmation pour ajouter $($toAdd.Count) hebergement(s) (toute autre reponse arrete sans ecriture)"
if ($answer -cne $Confirmation) { Write-Host 'Arret sans ecriture.'; $lines.Add('Arret sans ecriture (confirmation absente).'); Save-Report $lines 'apply'; exit 1 }

$lines.Add(''); $lines.Add('=== EXECUTION ===')
$created = New-Object System.Collections.Generic.List[object]
$ignoredByServer = 0
$failure = $null
foreach ($p in $toAdd) {
    $body = New-Body $p
    $r = Invoke-Api 'POST' '/accommodations' $body
    if ($r.Status -eq 201) {
        $created.Add(@{ Plan = $p; Id = $r.Data.id; Body = $body })
        $lines.Add("[AJOUTE ] id $($r.Data.id) : $($p.Name) ($($p.City))")
    } elseif ($r.Status -eq 409) {
        $ignoredByServer++
        $lines.Add("[IGNORE ] $($p.Name) : doublon refuse par le serveur (409)")
    } else {
        $failure = "$($p.Name) : statut $($r.Status) $($r.Text)"
        break
    }
}
if ($failure) { $lines.Add("ARRET : $failure"); Write-Host "ARRET : $failure" -ForegroundColor Red }

# ---- Verifications apres import ----
$after = Get-Existing
$problems = @()
foreach ($id in $before.Keys) {
    $now = @($after.Accommodations | Where-Object { [string]$_.id -eq $id })
    if ($now.Count -ne 1) { $problems += "hebergement id $id absent apres import" }
    elseif ((ConvertTo-Canonical -Value $now[0]) -cne $before[$id]) { $problems += "hebergement id $id modifie" }
}
if ((ConvertTo-CanonicalList $after.Destinations) -cne $destinationsBefore) { $problems += 'destinations modifiees' }
foreach ($c in $created) {
    $r = Invoke-Api 'GET' "/accommodations/$($c.Id)"
    if ($r.Status -ne 200) { $problems += "hebergement cree id $($c.Id) illisible (statut $($r.Status))"; continue }
    $x = $r.Data; $b = $c.Body
    $checks = @{
        destination = ($x.destination.id -eq $b.destinationId); name = ($x.name -ceq $b.name); description = ($x.description -ceq $b.description)
        address = ((ConvertTo-Canonical -Value $x.address) -ceq (ConvertTo-Canonical -Value $b.address)); imageUrl = ($x.imageUrl -ceq $b.imageUrl)
        latitude = ([double]$x.latitude -eq $b.latitude); longitude = ([double]$x.longitude -eq $b.longitude); status = ($x.status -eq 'ACTIVE')
        type = ($x.accommodationType -eq $b.accommodationType); stars = ((ConvertTo-Canonical -Value $x.starRating) -eq (ConvertTo-Canonical -Value $b.starRating))
        price = ((ConvertTo-Canonical -Value $x.pricePerNight) -eq (ConvertTo-Canonical -Value $b.pricePerNight))
    }
    $bad = @($checks.Keys | Where-Object { -not $checks[$_] })
    if ($bad) { $problems += "hebergement cree id $($c.Id) different du jeu de donnees : $($bad -join ', ')" }
}
$lines.Add('')
$lines.Add("Ajoutes : $($created.Count) ; doublons refuses par le serveur : $ignoredByServer")
$lines.Add("Hebergements existants avant import : $($before.Count), tous relus : $(if ($problems | Where-Object { $_ -match 'absent|modifie' }) { 'ECART (voir ci-dessous)' } else { 'identiques' })")
$lines.Add("Total apres import : $($after.Accommodations.Count) hebergement(s)")
foreach ($pr in $problems) { $lines.Add("PROBLEME : $pr") }
foreach ($l in $lines[($lines.Count - 3 - $problems.Count)..($lines.Count - 1)]) { Write-Host $l }
Save-Report $lines 'apply'
$script:Token = $null
if ($failure -or $problems) { exit 1 }
exit 0
