<#
  Tests de non-regression de import-hebergements.ps1, sans reseau ni base de donnees : les fonctions du script sont
  chargees depuis son arbre syntaxique (le corps du script n'est pas execute) et l'API est remplacee par des reponses
  simulees. Aucune ecriture, aucun appel HTTP.

  Usage : powershell -NoProfile -ExecutionPolicy Bypass -File .\import-hebergements.tests.ps1
  Code de sortie : 0 si tous les tests passent, 1 sinon.
  -ScriptPath (facultatif) : autre version du script a tester (par defaut, le script voisin).
#>
param([string]$ScriptPath = (Join-Path $PSScriptRoot 'import-hebergements.ps1'))
Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch {}

$errors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($ScriptPath, [ref]$null, [ref]$errors)
if ($errors.Count -gt 0) { Write-Host "ECHEC : erreurs de syntaxe dans import-hebergements.ps1" -ForegroundColor Red; exit 1 }
foreach ($f in $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $true)) {
    . ([scriptblock]::Create($f.Extent.Text))
}

# Variables globales du script necessaires aux fonctions testees
$Utf8 = New-Object System.Text.UTF8Encoding($false)
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$Sources = Join-Path $ProjectRoot 'src\main\java\ma\moroccotravel\api'
$DuplicateRadiusMeters = 25; $MaxDistanceToDestinationKm = 60
$RepresentativePrefix = "Photo d'illustration : "
$AllowedLicenses = @{
    'CC0' = 'https://creativecommons.org/publicdomain/zero/1.0/'
    'CC BY 2.0' = 'https://creativecommons.org/licenses/by/2.0/'; 'CC BY 3.0' = 'https://creativecommons.org/licenses/by/3.0/'
    'CC BY 4.0' = 'https://creativecommons.org/licenses/by/4.0/'; 'CC BY-SA 2.0' = 'https://creativecommons.org/licenses/by-sa/2.0/'
    'CC BY-SA 3.0' = 'https://creativecommons.org/licenses/by-sa/3.0/'; 'CC BY-SA 4.0' = 'https://creativecommons.org/licenses/by-sa/4.0/'
}
$AccommodationTypes = Get-EnumValues 'entity\AccommodationType.java'
$boundsText = [IO.File]::ReadAllText((Join-Path $Sources 'geo\MoroccoBounds.java'), $Utf8)
$Bounds = @{ MinLat = Get-BoundsConstant $boundsText 'MIN_LATITUDE'; MaxLat = Get-BoundsConstant $boundsText 'MAX_LATITUDE'
             MinLon = Get-BoundsConstant $boundsText 'MIN_LONGITUDE'; MaxLon = Get-BoundsConstant $boundsText 'MAX_LONGITUDE' }

$script:Failures = 0; $script:Count = 0
function Assert-That([bool]$condition, [string]$label) {
    $script:Count++
    if ($condition) { Write-Host "  [OK]    $label" } else { $script:Failures++; Write-Host "  [ECHEC] $label" -ForegroundColor Red }
}
function Invoke-Safely([scriptblock]$block) { try { return @{ Ok = $true; Value = (& $block) } } catch { return @{ Ok = $false; Value = $_.Exception.Message } } }

# ---- API simulee : memes formes que le backend (pages Spring, objets imbriques) ----
$script:FakeDestinations = @'
{"content":[
 {"id":430,"name":"Marrakech","city":"Marrakech","region":"Marrakech-Safi","category":"CITY","latitude":31.6295,"longitude":-7.9811,"imageUrl":"https://a/b.jpg"},
 {"id":434,"name":"F\u00e8s","city":"F\u00e8s","region":"F\u00e8s-Mekn\u00e8s","category":"CITY","latitude":34.043333,"longitude":-5.003333,"imageUrl":null}
],"last":true}
'@
$script:FakeAccommodations = @'
{"content":[
 {"id":1,"destination":{"id":430,"name":"Marrakech","city":"Marrakech","region":"Marrakech-Safi"},"name":"LallaBaya","description":"Riad","address":"M\u00e9dina, Marrakech","latitude":31.6295,"longitude":-7.9811,"imageUrl":"https://www.google.com/imgres?q=x","status":"ACTIVE","accommodationType":"RIAD","starRating":4,"pricePerNight":850,"checkInTime":"14:00:00","checkOutTime":"11:00:00","createdAt":"2026-12-19T20:35:21.422602Z","updatedAt":"2026-12-19T20:35:21.422602Z"}
],"last":true}
'@
function Invoke-Api([string]$method, [string]$path, $body = $null) {
    if ($method -ne 'GET') { throw "test : appel $method interdit ($path)" }
    if ($path -like '/destinations*') { return @{ Status = 200; Data = ($script:FakeDestinations | ConvertFrom-Json); Text = '' } }
    if ($path -like '/accommodations*') { return @{ Status = 200; Data = ($script:FakeAccommodations | ConvertFrom-Json); Text = '' } }
    throw "test : chemin inattendu $path"
}

Write-Host 'ConvertTo-Canonical / ConvertTo-CanonicalList'
$existing = Get-Existing
Assert-That ($existing.Destinations -is [System.Collections.Generic.List[object]]) 'Get-Existing renvoie une List[object] (forme qui faisait echouer la ligne 449)'

# Non-regression : la forme d'appel de l'ancienne ligne 449 echouait sous PowerShell 5.1
$r = Invoke-Safely { ConvertTo-CanonicalList $existing.Destinations }
Assert-That $r.Ok "instantane des destinations (ancienne ligne 449) sans erreur : $(if (-not $r.Ok) { $r.Value })"
$destinationsBefore = $r.Value
Assert-That ($destinationsBefore -match '^\[\{[^\[\]]*\},\{[^\[\]]*\}\]$') 'les 2 destinations sont serialisees element par element (pas Count, Length, SyncRoot...)'
Assert-That ($destinationsBefore -notmatch 'SyncRoot|IsFixedSize|LongLength') 'aucune propriete de collection dans la forme canonique'
Assert-That ($destinationsBefore.Contains('s:F' + [char]0xE8 + 's') -and $destinationsBefore.Contains('imageUrl=null')) 'accents et valeurs nulles conserves'

$r = Invoke-Safely { ConvertTo-Canonical -Value $existing.Accommodations[0] }
Assert-That $r.Ok 'instantane de LallaBaya sans erreur'
$lallaBefore = $r.Value
Assert-That ($lallaBefore.Contains('destination={') -and $lallaBefore.Contains('s:LallaBaya')) 'objet imbrique (destination) et nom inclus'

# Une relecture identique donne la meme forme ; une modification est detectee
$again = Get-Existing
Assert-That ((ConvertTo-CanonicalList $again.Destinations) -ceq $destinationsBefore) 'destinations relues a l''identique : formes egales'
Assert-That ((ConvertTo-Canonical -Value $again.Accommodations[0]) -ceq $lallaBefore) 'LallaBaya relue a l''identique : formes egales'
$script:FakeDestinations = $script:FakeDestinations.Replace('"imageUrl":null', '"imageUrl":"https://x/y.jpg"')
$script:FakeAccommodations = $script:FakeAccommodations.Replace('"pricePerNight":850', '"pricePerNight":851')
$changed = Get-Existing
Assert-That ((ConvertTo-CanonicalList $changed.Destinations) -cne $destinationsBefore) 'une destination modifiee est detectee'
Assert-That ((ConvertTo-Canonical -Value $changed.Accommodations[0]) -cne $lallaBefore) 'une modification de LallaBaya est detectee'

# Cas limites
Assert-That ((ConvertTo-CanonicalList (New-Object System.Collections.Generic.List[object])) -eq '[]') 'liste vide'
Assert-That ((ConvertTo-Canonical -Value $null) -eq 'null') 'valeur nulle'
Assert-That ((ConvertTo-Canonical -Value 1500) -eq (ConvertTo-Canonical -Value ([decimal]1500))) 'nombres egaux quel que soit le type (int, decimal)'
Assert-That ((ConvertTo-Canonical -Value 'a') -cne (ConvertTo-Canonical -Value 'A')) 'chaines comparees en respectant la casse'
Assert-That ((ConvertTo-Canonical -Value @{ b = 1; a = 2 }) -eq '{a=n:2,b=n:1}') 'dictionnaire trie par cle'

Write-Host 'Appels dans le script'
$text = [IO.File]::ReadAllText($ScriptPath, $Utf8)
$unsafe = @([regex]::Matches($text, '(?m)^(?!\s*#).*ConvertTo-Canonical\s+(?!-Value\b)[^\s{]') | ForEach-Object { $_.Value.Trim() })
Assert-That ($unsafe.Count -eq 0) "tous les appels de ConvertTo-Canonical passent par -Value $(if ($unsafe) { '(a corriger : ' + ($unsafe -join ' | ') + ')' })"
Assert-That (-not [regex]::IsMatch($text, '(?m)^(?!\s*#).*ConvertTo-Canonical(List)?\s+@\(')) 'aucun appel de la forme ConvertTo-Canonical @(...)'

Write-Host 'Plan d''import sur le jeu de donnees reel (API simulee, sans verification des URL)'
$script:FakeDestinations = @'
{"content":[
 {"id":430,"name":"Marrakech","city":"Marrakech","latitude":31.6295,"longitude":-7.9811},{"id":434,"name":"F\u00e8s","city":"F\u00e8s","latitude":34.043333,"longitude":-5.003333},
 {"id":431,"name":"Rabat","city":"Rabat","latitude":34.021111,"longitude":-6.841389},{"id":432,"name":"Sal\u00e9","city":"Sal\u00e9","latitude":34.045556,"longitude":-6.817778},
 {"id":433,"name":"Casablanca","city":"Casablanca","latitude":33.599167,"longitude":-7.62},{"id":436,"name":"Tanger","city":"Tanger","latitude":35.769491,"longitude":-5.804468},
 {"id":442,"name":"T\u00e9touan","city":"T\u00e9touan","latitude":35.569656,"longitude":-5.375807},{"id":437,"name":"Chefchaouen","city":"Chefchaouen","latitude":35.168775,"longitude":-5.268345},
 {"id":438,"name":"Essaouira","city":"Essaouira","latitude":31.513023,"longitude":-9.768696},{"id":439,"name":"Agadir","city":"Agadir","latitude":30.421389,"longitude":-9.583056},
 {"id":443,"name":"El Jadida","city":"El Jadida","latitude":33.2342,"longitude":-8.5228},{"id":441,"name":"Ifrane","city":"Ifrane","latitude":33.533333,"longitude":-5.116667},
 {"id":435,"name":"Mekn\u00e8s","city":"Mekn\u00e8s","latitude":33.883333,"longitude":-5.55},{"id":440,"name":"Ouarzazate","city":"Ouarzazate","latitude":30.916667,"longitude":-6.916667},
 {"id":444,"name":"Oujda","city":"Oujda","latitude":34.686667,"longitude":-1.911389}
],"last":true}
'@
$script:FakeAccommodations = $script:FakeAccommodations.Replace('"pricePerNight":851', '"pricePerNight":850')
$data = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'hebergements.json'), $Utf8) | ConvertFrom-Json
$credits = Read-FrontendCredits (Join-Path $PSScriptRoot '..\..\..\..\frontend\src\app\features\catalog\accommodations\accommodation-photo-credits.ts')
$existing = Get-Existing
$plan = New-Plan $data $existing.Destinations $existing.Accommodations $credits $false
Assert-That (@($plan | Where-Object Action -eq 'AJOUT').Count -eq 20) '20 ajouts prevus'
Assert-That (@($plan | Where-Object { $_.Action -eq 'IGNORE' -or $_.Action -eq 'REJETE' }).Count -eq 0) '0 doublon, 0 rejet'
$body = New-Body (@($plan | Where-Object { $_.Name -eq "L'Iglesia" })[0])
Assert-That ($body.status -eq 'ACTIVE' -and $body.destinationId -eq 443 -and $body.pricePerNight -eq 1500 -and $null -eq $body.starRating) 'corps du POST conforme (L''Iglesia : El Jadida, 1500 MAD, etoiles nulles)'

Write-Host ''
if ($script:Failures -gt 0) { Write-Host "$($script:Failures) test(s) en echec sur $($script:Count)" -ForegroundColor Red; exit 1 }
Write-Host "Tous les tests passent ($($script:Count))." -ForegroundColor Green
exit 0
