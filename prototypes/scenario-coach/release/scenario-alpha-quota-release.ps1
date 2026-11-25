param(
  [Parameter(Mandatory)][ValidateSet('Preflight','PublishProbe','RunProbe','PublishRuntime','Promote')] [string]$Action,
  [Parameter(Mandatory)][ValidatePattern('^[1-9][0-9]*$')] [string]$BridgeVersion,
  [Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9+/]{43}=$')] [string]$BridgeCodeHash,
  [Parameter(Mandatory)][ValidatePattern('^[a-f0-9-]{36}$')] [string]$ExpectedAliasRevision,
  [ValidatePattern('^[a-f0-9-]{36}$')] [string]$ExpectedLatestRevision,
  [string]$Artifact,
  [string]$ProbeReceipt,
  [ValidatePattern('^[1-9][0-9]*$')] [string]$Version
)
$ErrorActionPreference = 'Stop'
$env:AWS_MAX_ATTEMPTS = '1'
$region = 'us-east-1'
$fn = 'scenario-alpha-api'
$origin = 'https://d6owpirihdsus.cloudfront.net'
$role = 'arn:aws:iam::771049112957:role/scenario-alpha-runtime'
$probeHex = 'adc47de2a55b5483e87e3a75835caf4fe8508aa8f658b08520515bc574d887b3'
$runtimeHex = '07b2ff3c4b0e240c7167f7aaf8f85a565aaf911c3bd9dd7723b16a1f13521b02'
function Invoke-ScenarioAws {
  $json = aws @args --region $region --no-cli-pager --output json
  if ($LASTEXITCODE) { throw 'Alpha AWS operation failed. Do not repeat ambiguous operations.' }
  if ($json) { $json | ConvertFrom-Json }
}
function Check-Aliases {
  $bridge = Invoke-ScenarioAws lambda get-alias --function-name decisionnavigator-alpha-api --name live
  if ($bridge.FunctionVersion -ne $BridgeVersion) { throw 'Navigator Alpha bridge alias changed.' }
  $bridgeCode = Invoke-ScenarioAws lambda get-function-configuration --function-name decisionnavigator-alpha-api --qualifier $BridgeVersion --query CodeSha256
  if ($bridgeCode -ne $BridgeCodeHash) { throw 'Navigator Alpha bridge code hash differs.' }
  $alias = Invoke-ScenarioAws lambda get-alias --function-name $fn --name live
  if ($alias.FunctionVersion -ne '4' -or $alias.RevisionId -ne $ExpectedAliasRevision -or $alias.RoutingConfig.AdditionalVersionWeights.PSObject.Properties.Name) {
    throw 'Scenario Alpha live alias no longer matches the pinned sole target.'
  }
  $alias
}
function Check-Runtime($configuration) {
  if ($configuration.Role -ne $role -or $configuration.Runtime -ne 'nodejs22.x' -or $configuration.Handler -ne 'index.handler' -or
      $configuration.MemorySize -ne 256 -or $configuration.Timeout -ne 25 -or $configuration.State -ne 'Active' -or
      $configuration.LastUpdateStatus -notin @($null,'Successful')) { throw 'Scenario Alpha runtime configuration differs.' }
}
function Code-Hash([string]$hex) { [Convert]::ToBase64String([Convert]::FromHexString($hex)) }
function Wait-ForUpdate {
  aws lambda wait function-updated-v2 --function-name $fn --region $region
  if ($LASTEXITCODE) { throw 'Await completed Alpha update before proceeding.' }
  $ready = Invoke-ScenarioAws lambda get-function-configuration --function-name $fn
  Check-Runtime $ready
  $ready
}
function Confirm-Probe {
  if (!$ProbeReceipt -or !(Test-Path -LiteralPath $ProbeReceipt)) { throw 'Passing provider-free probe receipt required.' }
  $proof = Get-Content -Raw -LiteralPath $ProbeReceipt | ConvertFrom-Json
  if ($proof.bridgeVersion -ne $BridgeVersion -or $proof.bridgeHash -ne $BridgeCodeHash -or
      $proof.aliasRevision -ne $ExpectedAliasRevision -or $proof.result.ok -ne $true -or
      @($proof.result.checks.PSObject.Properties).Count -ne 12 -or
      @($proof.result.checks.PSObject.Properties | Where-Object Value -ne $true).Count) { throw 'Probe receipt is invalid or stale.' }
  $probe = Invoke-ScenarioAws lambda get-function-configuration --function-name $fn --qualifier $proof.version
  Check-Runtime $probe
  if ($probe.CodeSha256 -ne (Code-Hash $probeHex)) { throw 'Probe receipt version hash differs.' }
}

$alias = Check-Aliases
$latest = Invoke-ScenarioAws lambda get-function-configuration --function-name $fn
Check-Runtime $latest
if ($Action -eq 'Preflight') {
  [pscustomobject]@{ alias = $alias.FunctionVersion; aliasRevision = $alias.RevisionId;
    latestRevision = $latest.RevisionId; latestCodeHash = $latest.CodeSha256; bridgeVersion = $BridgeVersion }
  return
}
if ($Action -eq 'RunProbe') {
  if (!$Version -or !$ProbeReceipt -or (Test-Path -LiteralPath $ProbeReceipt)) { throw 'A qualified probe version and a new receipt path are required.' }
  $probe = Invoke-ScenarioAws lambda get-function-configuration --function-name $fn --qualifier $Version
  Check-Runtime $probe
  if ($probe.CodeSha256 -ne (Code-Hash $probeHex)) { throw 'Qualified probe code hash differs.' }
  # Create the attempt marker before invocation. Never repeat an attempted probe after an ambiguous result.
  New-Item -ItemType File -Path "$ProbeReceipt.attempted" -ErrorAction Stop | Out-Null
  $payload = New-TemporaryFile
  $reply = New-TemporaryFile
  try {
    try { $boot = Invoke-WebRequest -Method Post -Uri "$origin/api/platform/navigator/session" -Headers @{ Origin = $origin } -ContentType 'application/json' -Body '{}' -MaximumRedirection 0 }
    catch { throw 'Alpha Guest bootstrap failed before invoking the probe.' }
    $proof = [regex]::Match(($boot.Headers['Set-Cookie'] -join ','),'__Host-engent-navigator=[^;,\s]+').Value
    if ($boot.StatusCode -ne 200 -or !$proof) { throw 'Fresh Alpha Guest cookie missing.' }
    @{ headers = @{ origin = $origin }; cookies = @($proof); requestContext = @{ http = @{ sourceIp = '192.0.2.5' } } } |
      ConvertTo-Json -Depth 5 -Compress | Set-Content -Encoding utf8NoBOM -LiteralPath $payload.FullName
    $invoked = Invoke-ScenarioAws lambda invoke --function-name $fn --qualifier $Version --payload "fileb://$($payload.FullName)" $reply.FullName
    if ($invoked.ExecutedVersion -ne $Version -or $invoked.FunctionError) { throw 'Unexpected probe invocation result.' }
    $result = Get-Content -Raw -LiteralPath $reply.FullName | ConvertFrom-Json
    [pscustomobject]@{ version = $Version; bridgeVersion = $BridgeVersion; bridgeHash = $BridgeCodeHash;
      aliasRevision = $alias.RevisionId; syntheticIngress = $true; result = $result } |
      ConvertTo-Json -Depth 6 | Set-Content -Encoding utf8NoBOM -LiteralPath $ProbeReceipt
    $result
  } finally {
    Remove-Item -LiteralPath $payload.FullName,$reply.FullName
  }
  return
}
if ($Action -in @('PublishRuntime','Promote')) { Confirm-Probe }
if ($Action -eq 'Promote') {
  if (!$Version) { throw 'Qualified runtime version required.' }
  $candidate = Invoke-ScenarioAws lambda get-function-configuration --function-name $fn --qualifier $Version
  Check-Runtime $candidate
  if ($candidate.CodeSha256 -ne (Code-Hash $runtimeHex) -or $candidate.Environment.Variables.SCENARIO_QUOTA_MODE -ne 'live') {
    throw 'Candidate is not the pinned quota runtime.'
  }
  $alias = Check-Aliases
  Invoke-ScenarioAws lambda update-alias --function-name $fn --name live --function-version $Version --revision-id $alias.RevisionId --query '[FunctionVersion,RevisionId]'
  return
}
if (!$ExpectedLatestRevision -or $latest.RevisionId -ne $ExpectedLatestRevision -or !$Artifact) { throw 'Current latest revision and pinned artifact required.' }
$path = (Resolve-Path -LiteralPath $Artifact).Path
$hex = if ($Action -eq 'PublishProbe') { $probeHex } else { $runtimeHex }
$hash = Code-Hash $hex
if ((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $hex) { throw 'Artifact SHA-256 differs from the pin.' }
if ($Action -eq 'PublishRuntime') {
  if ($latest.CodeSha256 -ne (Code-Hash $probeHex) -or $latest.Environment.Variables.PSObject.Properties.Name) {
    throw 'Expected the provider-free probe and empty environment on latest.'
  }
} elseif ($latest.CodeSha256 -ne 'dAWnV1J6lt56u64uAsX8bzmJQLq1kGlBe573W5/HtHA=' -or
    $latest.Environment.Variables.PSObject.Properties.Name) {
  throw 'Expected the accepted version-4 code and empty environment on latest.'
}
$update = Invoke-ScenarioAws lambda update-function-code --function-name $fn --revision-id $latest.RevisionId --zip-file "fileb://$path"
if ($update.CodeSha256 -ne $hash) { throw 'Lambda acknowledged the wrong code hash.' }
$ready = Wait-ForUpdate
if ($ready.CodeSha256 -ne $hash) { throw 'Completed code hash differs.' }
if ($Action -eq 'PublishRuntime') {
  $null = Invoke-ScenarioAws lambda update-function-configuration --function-name $fn --revision-id $ready.RevisionId --environment 'Variables={SCENARIO_QUOTA_MODE=live}'
  $ready = Wait-ForUpdate
  if ($ready.CodeSha256 -ne $hash -or $ready.Environment.Variables.SCENARIO_QUOTA_MODE -ne 'live') {
    throw 'Completed runtime code or mode differs.'
  }
}
$null = Check-Aliases
Invoke-ScenarioAws lambda publish-version --function-name $fn --code-sha256 $hash --revision-id $ready.RevisionId --description "Scenario Alpha quota v2 $Action" --query '[Version,CodeSha256]'
