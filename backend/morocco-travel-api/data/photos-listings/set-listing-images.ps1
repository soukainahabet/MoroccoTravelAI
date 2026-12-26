<#
  Renseigne l'image (imageUrl) des activites et restaurants a partir de photos-listings.json, par l'API REST
  d'administration.

  Modes :
    set-listing-images.ps1           apercu (dry-run, mode par defaut) : lectures GET uniquement, aucune connexion,
                                     aucune ecriture ; affiche pour chaque enregistrement l'ancienne et la nouvelle
                                     valeur d'imageUrl
    set-listing-images.ps1 -Apply -BackupFile <sauvegarde.sql>
                                     mise a jour reelle : sauvegarde verifiee, connexion administrateur (mot de passe
                                     saisi masque), nouvel apercu, confirmation tapee "PHOTOS-LIEUX", puis un PUT par
                                     activite ou restaurant dont l'image est vide

  Garanties :
    - seul imageUrl change, et seulement s'il est vide (null ou blanc) : une image deja renseignee est conservee telle
      quelle, quelle qu'elle soit (CONSERVE) ; un enregistrement absent du jeu de donnees n'est pas touche ;
    - PUT /api/activities/{id} et /api/restaurants/{id} exigent tous les champs : ils sont relus juste avant l'envoi
      et renvoyes a l'identique (statut, horaires compris). Refus si l'enregistrement a change depuis l'apercu, ou si
      le serveur modifierait une valeur (espaces en debut ou fin, chaine vide, nombre mal restitue, horaires que le
      serveur refuserait) ; relecture apres chaque PUT : tous les autres champs doivent etre inchanges ;
    - methodes limitees : GET, POST /auth/login, PUT /activities/{id} et PUT /restaurants/{id} ; les medias ne sont
      que lus (compares avant et apres chaque ecriture) ;
    - chaque photo doit avoir son credit identique dans le frontend (listing-photo-credits.ts : description, auteur,
      licence, lien de licence, page source), une licence CC BY, CC BY-SA ou CC0 (CC BY-NC seulement pour une photo
      marquee "nonCommercialOnly": true, le projet etant academique et non commercial), le meme marqueur
      "representative" (photo d'illustration) dans les deux fichiers, et une URL directe qui repond par
      une image : Wikimedia Commons (page source Commons) ou Flickr (live.staticflickr.com, taille _b, page source
      Flickr de la meme photo) ; l'URL d'une photo deja en place n'est pas re-testee (aucune ecriture la concernant) ;
    - une seule photo rejetee bloque toute la mise a jour ; a la premiere erreur, arret immediat sans autre ecriture
      ni tentative de correction.
#>
param(
    [switch]$Apply,
    [string]$ApiBase = 'http://localhost:8088/api',
    [string]$Dataset = (Join-Path $PSScriptRoot 'photos-listings.json'),
    [string]$CreditsFile = '',
    [string]$ReportDir = $env:TEMP,
    [string]$BackupFile = ''        # -Apply : sauvegarde mysqldump de morocco_travel_db faite juste avant (obligatoire)
)

Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch {}

$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
if (-not $CreditsFile) { $CreditsFile = Join-Path $ProjectRoot '..\..\frontend\src\app\features\catalog\shared\listing-photo-credits.ts' }
$Utf8 = New-Object System.Text.UTF8Encoding($false)
$ExpectedApiBase = 'http://localhost:8088/api'
$ExpectedDatabase = 'morocco_travel_db'
$Confirmation = 'PHOTOS-LIEUX'
$Types = @{
    ACTIVITY   = @{ Path = '/activities';  Label = 'ACTIVITE';   Fields = @('activityCategory', 'durationMinutes', 'price') }
    RESTAURANT = @{ Path = '/restaurants'; Label = 'RESTAURANT'; Fields = @('cuisine', 'priceRange', 'averagePrice', 'openingHours') }
}
$CommonFields = 'destinationId', 'name', 'description', 'address', 'latitude', 'longitude', 'status'
$BackupTables = 'listings', 'activities', 'restaurants', 'restaurant_opening_hours', 'media'

function Stop-Here([string]$why) { throw "ARRET : $why" }

# ------------------------------------------------------------------------------------------------------------------
# HTTP
# ------------------------------------------------------------------------------------------------------------------
Add-Type -AssemblyName System.Net.Http
$script:Http = New-Object System.Net.Http.HttpClient
$script:Http.Timeout = [TimeSpan]::FromSeconds(60)
$script:Token = $null

function Invoke-Api([string]$method, [string]$path, $body = $null) {
    $allowed = ($method -eq 'GET') -or ($method -eq 'POST' -and $path -eq '/auth/login') -or ($method -eq 'PUT' -and $path -match '^/(activities|restaurants)/[0-9]+$')
    if (-not $allowed) { Stop-Here "appel interdit par ce script : $method $path" }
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

# Tous les enregistrements visibles, avec leur type (ACTIVITY ou RESTAURANT)
function Get-Existing {
    $all = New-Object System.Collections.Generic.List[object]
    foreach ($type in 'ACTIVITY', 'RESTAURANT') {
        foreach ($x in (Get-AllPages $Types[$type].Path)) { $x | Add-Member -NotePropertyName listingType -NotePropertyValue $type -Force; $all.Add($x) }
    }
    return , $all
}

# Verification de l'URL directe : en-tetes seulement (le corps de l'image n'est pas lu ni enregistre)
$script:ImageHttp = New-Object System.Net.Http.HttpClient
$script:ImageHttp.Timeout = [TimeSpan]::FromSeconds(30)
$script:ImageHttp.DefaultRequestHeaders.UserAgent.ParseAdd('catalog-data-script/1.0')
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
        if ($status -ne 429 -and $status -lt 500) { return "URL directe : statut $status, type '$type'" }
        Start-Sleep -Seconds (5 * $attempt)
    }
    return "URL directe : statut $status apres 3 essais"
}

# ------------------------------------------------------------------------------------------------------------------
# Credits du frontend (listing-photo-credits.ts) : chaque photo doit y figurer a l'identique
# ------------------------------------------------------------------------------------------------------------------
function Read-FrontendCredits([string]$path) {
    if (-not (Test-Path -LiteralPath $path)) { Stop-Here "fichier de credits du frontend introuvable : $path" }
    $text = [IO.File]::ReadAllText((Resolve-Path -LiteralPath $path).Path, $Utf8)
    $credits = @{}
    foreach ($block in [regex]::Matches($text, '\{([^{}]*?imageUrl:[^{}]*?)\}', 'Singleline')) {
        $entry = @{}
        # Chaines entre apostrophes ou entre guillemets (Prettier choisit), eventuellement sur la ligne suivante
        foreach ($m in [regex]::Matches($block.Groups[1].Value, "(\w+):\s*(?:'((?:[^'\\]|\\.)*)'|""((?:[^""\\]|\\.)*)"")")) {
            $raw = if ($m.Groups[2].Success) { $m.Groups[2].Value } else { $m.Groups[3].Value }
            $entry[$m.Groups[1].Value] = [regex]::Replace($raw, '\\(.)', '$1')
        }
        # Marqueur booleen : photo d'illustration (pas le lieu lui-meme)
        $entry['representative'] = [regex]::IsMatch($block.Groups[1].Value, '\brepresentative:\s*true\b')
        if ($entry.ContainsKey('imageUrl')) {
            if ($credits.ContainsKey($entry['imageUrl'])) { Stop-Here "credit en double dans le frontend : $($entry['imageUrl'])" }
            $credits[$entry['imageUrl']] = $entry
        }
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
function ConvertTo-Canonical($value) {
    if ($null -eq $value) { return 'null' }
    if ($value -is [string]) { return 's:' + $value }
    if ($value -is [bool]) { return 'b:' + $value }
    if ($value -is [ValueType]) { return 'n:' + ([double]$value).ToString('R', [Globalization.CultureInfo]::InvariantCulture) }
    if ($value -is [System.Collections.IDictionary]) { return '{' + ((@($value.Keys | Sort-Object | ForEach-Object { [string]$_ + '=' + (ConvertTo-Canonical $value[$_]) })) -join ',') + '}' }
    if ($value -is [System.Collections.IEnumerable]) { return '[' + ((@($value) | ForEach-Object { ConvertTo-Canonical $_ }) -join ',') + ']' }
    return '{' + ((@($value.PSObject.Properties | Sort-Object Name | ForEach-Object { $_.Name + '=' + (ConvertTo-Canonical $_.Value) })) -join ',') + '}'
}
function Test-SameValue($a, $b) { return ((ConvertTo-Canonical $a) -ceq (ConvertTo-Canonical $b)) }

function Get-FieldsOf([string]$type) { return @($CommonFields + $Types[$type].Fields) }
function Get-FieldValue($listing, [string]$field) {
    if ($field -eq 'destinationId') { return $listing.destination.id }
    if ($field -eq 'openingHours') { return , @($listing.openingHours | Where-Object { $null -ne $_ } | ForEach-Object { [ordered]@{ dayOfWeek = $_.dayOfWeek; opensAt = $_.opensAt; closesAt = $_.closesAt } }) }
    return $listing.$field
}

# Corps du PUT : tous les champs actuels, seule l'image change
function New-UpdateBody($listing, [string]$imageUrl) {
    $body = [ordered]@{}
    foreach ($f in (Get-FieldsOf $listing.listingType)) { $body[$f] = Get-FieldValue $listing $f }
    $body['imageUrl'] = $imageUrl
    return $body
}

# Raisons pour lesquelles un PUT a l'identique modifierait ou serait refuse (le serveur applique trim(), trimToNull)
function Get-PreservationProblems($listing, [string]$imageUrl) {
    $problems = @()
    foreach ($f in 'name', 'description') {
        $v = [string]$listing.$f
        if (Test-Blank $v) { $problems += "$f vide (le PUT serait refuse)" }
        elseif ($v -cne $v.Trim()) { $problems += "$f commence ou finit par un espace (le serveur le modifierait)" }
    }
    $optional = @('address'); if ($listing.listingType -eq 'RESTAURANT') { $optional += 'cuisine' }
    foreach ($f in $optional) {
        $v = $listing.$f
        if ($null -ne $v -and ([string]$v -cne ([string]$v).Trim() -or ([string]$v).Trim() -eq '')) { $problems += "$f vide ou avec espaces en debut ou fin (le serveur le modifierait)" }
    }
    if ($null -eq $listing.destination -or $null -eq $listing.destination.id) { $problems += 'destination absente' }
    if (Test-Blank $listing.status) { $problems += 'statut absent' }
    if ($listing.listingType -eq 'ACTIVITY' -and (Test-Blank $listing.activityCategory)) { $problems += 'categorie absente (le PUT serait refuse)' }
    if ($listing.listingType -eq 'RESTAURANT') {
        $starts = @{}
        foreach ($h in @($listing.openingHours | Where-Object { $null -ne $_ })) {
            if ($h.opensAt -eq $h.closesAt) { $problems += "plage horaire $($h.dayOfWeek) ouverte et fermee a la meme heure (le PUT serait refuse)" }
            $k = "$($h.dayOfWeek)@$($h.opensAt)"
            if ($starts.ContainsKey($k)) { $problems += "deux plages commencent a $($h.opensAt) le $($h.dayOfWeek) (le PUT serait refuse)" } else { $starts[$k] = $true }
        }
    }
    $echo = (New-UpdateBody $listing $imageUrl) | ConvertTo-Json -Depth 6 -Compress | ConvertFrom-Json
    foreach ($f in (Get-FieldsOf $listing.listingType)) {
        $orig = Get-FieldValue $listing $f
        $back = if ($f -eq 'openingHours') { , @($echo.openingHours | Where-Object { $null -ne $_ } | ForEach-Object { [ordered]@{ dayOfWeek = $_.dayOfWeek; opensAt = $_.opensAt; closesAt = $_.closesAt } }) } else { $echo.$f }
        if (-not (Test-SameValue $back $orig)) { $problems += "$f mal restitue en JSON" }
    }
    if ($echo.imageUrl -cne $imageUrl) { $problems += 'imageUrl mal restituee en JSON' }
    return $problems
}

function Test-Photo($p, $credits) {
    $errors = @()
    foreach ($k in 'type', 'name', 'imageUrl', 'description', 'author', 'license', 'licenseUrl', 'sourceUrl') {
        if (-not $p.PSObject.Properties[$k] -or (Test-Blank $p.$k)) { $errors += "$k absent" }
    }
    if (-not $p.PSObject.Properties['destination'] -or $null -eq $p.destination -or (Test-Blank $p.destination.name) -or (Test-Blank $p.destination.city)) { $errors += 'destination absente' }
    if ($errors) { return $errors }
    if (-not $Types.ContainsKey([string]$p.type)) { $errors += "type inconnu : $($p.type)" }
    $isCommons = $p.imageUrl -match '^https://(thumb|upload)\.wikimedia\.org/wikipedia/commons/'
    $flickr = [regex]::Match([string]$p.imageUrl, '^https://live\.staticflickr\.com/[0-9]+/([0-9]+)_[0-9a-f]+_b\.jpg$')
    if (-not $isCommons -and -not $flickr.Success) { $errors += 'imageUrl hors de Wikimedia Commons et de Flickr (live.staticflickr.com, taille _b)' }
    if ($p.imageUrl.Length -gt 500) { $errors += 'imageUrl depasse 500 caracteres' }
    if ($p.imageUrl -cne $p.imageUrl.Trim() -or $p.imageUrl -match '\s') { $errors += 'imageUrl avec espaces' }
    if ($p.imageUrl -match '[?&]utm_') { $errors += 'imageUrl avec parametres de suivi' }
    $lic = [regex]::Match([string]$p.license, '^(CC0|CC BY(-SA|-NC)?)(?: ([0-9]\.[0-9]))?$')
    # CC BY-NC : seulement pour une photo marquee "nonCommercialOnly": true (projet academique non commercial), et inversement
    $isNc = $lic.Success -and $lic.Groups[1].Value -eq 'CC BY-NC'
    if ($isNc -ne ($null -ne $p.PSObject.Properties['nonCommercialOnly'] -and $p.nonCommercialOnly -eq $true)) { $errors += "licence non commerciale sans marque nonCommercialOnly, ou marque sans licence NC ($($p.license))" }
    if (-not $lic.Success -or ($lic.Groups[1].Value -eq 'CC0') -eq $lic.Groups[3].Success) { $errors += "licence non retenue : $($p.license)" }
    elseif ($lic.Groups[1].Value -eq 'CC0') { if ($p.licenseUrl -cne 'https://creativecommons.org/publicdomain/zero/1.0/') { $errors += 'lien de licence CC0 invalide' } }
    else {
        $expected = 'https://creativecommons.org/licenses/' + $lic.Groups[1].Value.Substring(3).ToLowerInvariant() + '/' + $lic.Groups[3].Value + '/'
        if ($p.licenseUrl -cne $expected) { $errors += "lien de licence different de la licence ($($p.licenseUrl))" }
    }
    if ($isCommons -and $p.sourceUrl -notmatch '^https://commons\.wikimedia\.org/wiki/File:') { $errors += 'page source hors de Commons' }
    if ($flickr.Success -and $p.sourceUrl -notmatch ('^https://www\.flickr\.com/photos/[^/]+/' + $flickr.Groups[1].Value + '$')) { $errors += 'page source Flickr absente ou d''une autre photo' }
    $c = $credits[$p.imageUrl]
    if (-not $c) { $errors += 'credit absent du frontend (listing-photo-credits.ts)' }
    else {
        foreach ($k in 'description', 'author', 'license', 'licenseUrl', 'sourceUrl') { if ($c[$k] -cne $p.$k) { $errors += "credit du frontend different : $k" } }
        $rep = $null -ne $p.PSObject.Properties['representative'] -and $p.representative -eq $true
        if ($rep -ne $c['representative']) { $errors += 'marqueur representative different entre le jeu de donnees et le frontend' }
    }
    return $errors
}

function New-Plan($photos, $existing, $credits, [bool]$checkUrls) {
    $plan = New-Object System.Collections.Generic.List[object]
    $seenUrls = @{}; $seenTargets = @{}
    foreach ($p in $photos) {
        $type = [string]$p.type
        $entry = [ordered]@{ Type = $type; Label = $(if ($Types.ContainsKey($type)) { $Types[$type].Label } else { $type }); Name = [string]$p.name
                             City = [string]$p.destination.city; Id = $null; Action = ''; Reason = ''; ImageUrl = $p.imageUrl
                             License = $p.license; Author = $p.author; NonCommercial = ($null -ne $p.PSObject.Properties['nonCommercialOnly'] -and $p.nonCommercialOnly -eq $true)
                             Representative = ($null -ne $p.PSObject.Properties['representative'] -and $p.representative -eq $true); Before = $null }
        $errors = @(Test-Photo $p $credits)
        if ($seenUrls.ContainsKey([string]$p.imageUrl)) { $errors += 'photo deja attribuee a un autre lieu' } else { $seenUrls[[string]$p.imageUrl] = $true }
        $key = $type + '|' + (Get-NormalizedName $p.name) + '|' + (Get-NormalizedName $p.destination.name)
        if ($seenTargets.ContainsKey($key)) { $errors += 'lieu en double dans le jeu de donnees' } else { $seenTargets[$key] = $true }
        $found = @($existing | Where-Object { $_.listingType -eq $type -and (Get-NormalizedName $_.name) -eq (Get-NormalizedName $p.name) -and
                                              (Get-NormalizedName $_.destination.name) -eq (Get-NormalizedName $p.destination.name) -and
                                              (Get-NormalizedName $_.destination.city) -eq (Get-NormalizedName $p.destination.city) })
        if ($found.Count -eq 0) { $errors += 'introuvable dans la base (ou inactif : seul un administrateur le voit)' }
        elseif ($found.Count -gt 1) { $errors += "plusieurs enregistrements correspondent (ids $(@($found | ForEach-Object { $_.id }) -join ', '))" }
        else { $entry.Id = $found[0].id; $entry.Before = $found[0] }
        $inPlace = $null -ne $entry.Before -and [string]$entry.Before.imageUrl -ceq [string]$p.imageUrl
        if (-not $errors -and $checkUrls -and -not $inPlace) { Start-Sleep -Milliseconds 300; $e = Test-ImageUrl $p.imageUrl; if ($e) { $errors += $e } }

        if ($errors) { $entry.Action = 'REJETE'; $entry.Reason = ($errors -join ' ; ') }
        elseif ([string]$entry.Before.imageUrl -ceq [string]$p.imageUrl) { $entry.Action = 'DEJA'; $entry.Reason = 'cette photo est deja en place' }
        elseif (-not (Test-Blank $entry.Before.imageUrl)) { $entry.Action = 'CONSERVE'; $entry.Reason = 'image existante conservee, non remplacee' }
        else {
            $problems = @(Get-PreservationProblems $entry.Before $p.imageUrl)
            if ($problems) { $entry.Action = 'REJETE'; $entry.Reason = ($problems -join ' ; ') } else { $entry.Action = 'MAJ' }
        }
        $plan.Add([pscustomobject]$entry)
    }
    return , $plan
}

function Format-Image($value) { if ($null -eq $value) { return '(vide : null)' } if (Test-Blank $value) { return "(vide : '$value')" } return [string]$value }

function Write-Plan($plan, $existing, [string]$title) {
    $lines = New-Object System.Collections.Generic.List[string]
    $lines.Add("=== $title ===")
    $n = 0
    foreach ($p in $plan) {
        $n++
        $lines.Add(("{0,2}. [{1,-8}] {2,-10} id {3,-4} | {4} | {5}" -f $n, $p.Action, $p.Label, $p.Id, $p.City, $p.Name))
        if ($p.Before) { $lines.Add("      imageUrl actuelle : $(Format-Image $p.Before.imageUrl)") }
        switch ($p.Action) {
            'MAJ'      { $lines.Add("      imageUrl nouvelle : $($p.ImageUrl)"); $lines.Add("      credit            : $($p.Author) - $($p.License)"); if ($p.NonCommercial) { $lines.Add('      ATTENTION         : licence NON COMMERCIALE, usage academique uniquement') }; if ($p.Representative) { $lines.Add('      type              : photo d''illustration (pas le lieu lui-meme)') };$lines.Add('      autres champs     : renvoyes a l''identique (inchanges)') }
            'CONSERVE' { $lines.Add("      -> $($p.Reason) ; photo proposee non utilisee : $($p.ImageUrl)") }
            'DEJA'     { $lines.Add("      -> $($p.Reason)") }
            'REJETE'   { $lines.Add("      -> REJET : $($p.Reason)") }
        }
    }
    $planned = @($plan | Where-Object { $_.Id } | ForEach-Object { "$($_.Type)|$($_.Id)" })
    $others = @($existing | Where-Object { $planned -notcontains "$($_.listingType)|$($_.id)" })
    $toUpdate = @($plan | Where-Object Action -eq 'MAJ')
    $lines.Add('')
    $lines.Add(("A mettre a jour (imageUrl vide) : {0} (activites : {1} ; restaurants : {2})" -f $toUpdate.Count,
        @($toUpdate | Where-Object Type -eq 'ACTIVITY').Count, @($toUpdate | Where-Object Type -eq 'RESTAURANT').Count))
    $lines.Add(("Deja a jour : {0} ; images existantes conservees : {1} ; rejetees : {2}" -f
        @($plan | Where-Object Action -eq 'DEJA').Count, @($plan | Where-Object Action -eq 'CONSERVE').Count, @($plan | Where-Object Action -eq 'REJETE').Count))
    $lines.Add("Enregistrements de la base hors jeu de donnees (non touches) : $($others.Count)")
    foreach ($o in $others) { $lines.Add("      - $($Types[$o.listingType].Label) id $($o.id) | $($o.destination.city) | $($o.name) | imageUrl : $(Format-Image $o.imageUrl)") }
    foreach ($l in $lines) { Write-Host $l }
    return , $lines
}

function Save-Report($lines, [string]$mode) {
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $path = Join-Path $ReportDir "photos-listings-$mode-$stamp.txt"
    [IO.File]::WriteAllLines($path, [string[]]$lines, $Utf8)
    Write-Host "`nRapport : $path" -ForegroundColor Cyan
}

function Get-MediaIds($id) {
    $r = Invoke-Api 'GET' "/listings/$id/media"
    if ($r.Status -ne 200) { Stop-Here "GET /listings/$id/media : statut $($r.Status)" }
    return ((@($r.Data) | Where-Object { $null -ne $_ } | ForEach-Object { "$($_.id):$($_.url)" }) -join '|')
}

# ------------------------------------------------------------------------------------------------------------------
# Execution
# ------------------------------------------------------------------------------------------------------------------
if (-not (Test-Path -LiteralPath $Dataset)) { Stop-Here "jeu de donnees introuvable : $Dataset" }
$data = [IO.File]::ReadAllText($Dataset, $Utf8) | ConvertFrom-Json
if ($data.format -ne 'moroccotravel-listing-photos/1') { Stop-Here "format de jeu de donnees inattendu : $($data.format)" }
$photos = @($data.photos)
$credits = Read-FrontendCredits $CreditsFile
Write-Host "Jeu de donnees : $Dataset ($($photos.Count) photos)"
Write-Host "Credits du frontend : $CreditsFile ($($credits.Count) credits)"
Write-Host "API : $ApiBase"
$unused = @($credits.Keys | Where-Object { $k = $_; -not ($photos | Where-Object { $_.imageUrl -ceq $k }) })
if ($unused) { Stop-Here "credits du frontend absents du jeu de donnees : $($unused -join ' ; ')" }

if (-not $Apply) {
    $existing = Get-Existing
    Write-Host "Existant (vue publique : enregistrements actifs) : $(@($existing | Where-Object listingType -eq 'ACTIVITY').Count) activites, $(@($existing | Where-Object listingType -eq 'RESTAURANT').Count) restaurants"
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
$missing = @($BackupTables | Where-Object { -not $found.ContainsKey($_) })
if ($missing) { Stop-Here "la sauvegarde ne contient pas les tables : $($missing -join ', ')" }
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

$existing = Get-Existing
$beforeAll = @{}; foreach ($x in $existing) { $beforeAll["$($x.listingType)|$($x.id)"] = $x }
$plan = New-Plan $photos $existing $credits $true
$lines = Write-Plan $plan $existing 'PLAN DE MISE A JOUR (vue administrateur)'
$toUpdate = @($plan | Where-Object Action -eq 'MAJ')
$rejected = @($plan | Where-Object Action -eq 'REJETE')
if ($rejected.Count -gt 0) { $lines.Add("Arret sans ecriture : $($rejected.Count) photo(s) rejetee(s), a corriger d'abord."); Write-Host $lines[$lines.Count - 1] -ForegroundColor Red; Save-Report $lines 'apply'; exit 1 }
if ($toUpdate.Count -eq 0) { $lines.Add('Rien a mettre a jour.'); Save-Report $lines 'apply'; exit 0 }
$mediaBefore = @{}; foreach ($p in $toUpdate) { $mediaBefore[[string]$p.Id] = Get-MediaIds $p.Id }
$summary = @(
    '', '=== AVANT CONFIRMATION ===',
    "URL du backend               : $ApiBase",
    "Base ciblee                  : $ExpectedDatabase (profil dev : application-dev.properties, aucune surcharge par variable d'environnement)",
    "A mettre a jour              : $($toUpdate.Count) (activites : $(@($toUpdate | Where-Object Type -eq 'ACTIVITY').Count) ; restaurants : $(@($toUpdate | Where-Object Type -eq 'RESTAURANT').Count)) - seul imageUrl, actuellement vide",
    "Images existantes conservees : $(@($plan | Where-Object Action -eq 'CONSERVE').Count) ; deja a jour : $(@($plan | Where-Object Action -eq 'DEJA').Count) ; rejetees : 0",
    "Sauvegarde                   : $BackupSummary")
foreach ($l in $summary) { $lines.Add($l); Write-Host $l -ForegroundColor Cyan }
$answer = Read-Host "`nTapez exactement $Confirmation pour renseigner l'image de $($toUpdate.Count) enregistrement(s) (toute autre reponse arrete sans ecriture)"
if ($answer -cne $Confirmation) { Write-Host 'Arret sans ecriture.'; $lines.Add('Arret sans ecriture (confirmation absente).'); Save-Report $lines 'apply'; exit 1 }

$lines.Add(''); $lines.Add('=== EXECUTION ===')
$updated = 0
$updatedKeys = @()
$failure = $null
foreach ($p in $toUpdate) {
    $path = "$($Types[$p.Type].Path)/$($p.Id)"
    $fields = Get-FieldsOf $p.Type
    # Relecture juste avant l'ecriture : rien ne doit avoir change depuis l'apercu
    $r = Invoke-Api 'GET' $path
    if ($r.Status -ne 200) { $failure = "$($p.Name) : relecture impossible (statut $($r.Status))"; break }
    $current = $r.Data; $current | Add-Member -NotePropertyName listingType -NotePropertyValue $p.Type -Force
    $changed = @($fields | Where-Object { -not (Test-SameValue (Get-FieldValue $current $_) (Get-FieldValue $p.Before $_)) })
    foreach ($f in 'imageUrl', 'updatedAt') { if (-not (Test-SameValue $current.$f $p.Before.$f)) { $changed += $f } }
    if ($changed) { $failure = "$($p.Name) : l'enregistrement a change depuis l'apercu ($($changed -join ', '))"; break }
    if (-not (Test-Blank $current.imageUrl)) { $failure = "$($p.Name) : imageUrl n'est plus vide"; break }

    $r = Invoke-Api 'PUT' $path (New-UpdateBody $current $p.ImageUrl)
    if ($r.Status -ne 200) { $failure = "$($p.Name) : PUT statut $($r.Status) $($r.Text)"; break }

    $r = Invoke-Api 'GET' $path
    if ($r.Status -ne 200) { $failure = "$($p.Name) : relecture apres ecriture impossible (statut $($r.Status))"; break }
    $after = $r.Data; $after | Add-Member -NotePropertyName listingType -NotePropertyValue $p.Type -Force
    $diff = @($fields | Where-Object { -not (Test-SameValue (Get-FieldValue $after $_) (Get-FieldValue $current $_)) })
    if ($diff) { $failure = "$($p.Name) : champs modifies par erreur ($($diff -join ', '))"; break }
    if ($after.imageUrl -cne $p.ImageUrl) { $failure = "$($p.Name) : imageUrl relue differente"; break }
    if ((Get-MediaIds $p.Id) -ne $mediaBefore[[string]$p.Id]) { $failure = "$($p.Name) : medias modifies"; break }
    $updated++
    $updatedKeys += "$($p.Type)|$($p.Id)"
    $lines.Add("[MIS A JOUR] $($Types[$p.Type].Label) $($p.Name) (id $($p.Id)) : imageUrl (vide) -> $($p.ImageUrl) ; autres champs et medias inchanges")
}
if ($failure) { $lines.Add("ARRET : $failure"); Write-Host "ARRET : $failure" -ForegroundColor Red }

# ---- Verifications apres mise a jour : tous les enregistrements ----
$afterAll = @{}; foreach ($x in (Get-Existing)) { $afterAll["$($x.listingType)|$($x.id)"] = $x }
$problems = @()
foreach ($key in $beforeAll.Keys) {
    $b = $beforeAll[$key]; $a = $afterAll[$key]
    if (-not $a) { $problems += "$key absent"; continue }
    $check = @(Get-FieldsOf $b.listingType)
    $diff = @($check | Where-Object { -not (Test-SameValue (Get-FieldValue $a $_) (Get-FieldValue $b $_)) })
    if ($updatedKeys -notcontains $key) { foreach ($f in 'imageUrl', 'updatedAt') { if (-not (Test-SameValue $a.$f $b.$f)) { $diff += $f } } }
    if ($diff) { $problems += "$key ($($b.name)) : $($diff -join ', ') modifie(s)" }
}
$lines.Add('')
$lines.Add("Mises a jour : $updated / $($toUpdate.Count)")
$lines.Add("Controle de tous les enregistrements : $(if ($problems) { $problems -join ' ; ' } else { "aucune autre modification ($($afterAll.Count) activites et restaurants, autres champs et autres enregistrements inchanges)" })")
foreach ($l in $lines[($lines.Count - 2)..($lines.Count - 1)]) { Write-Host $l }
Save-Report $lines 'apply'
$script:Token = $null
if ($failure -or $problems) { exit 1 }
exit 0
