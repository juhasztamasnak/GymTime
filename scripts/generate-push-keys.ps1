$ErrorActionPreference = 'Stop'
function ConvertTo-Base64Url([byte[]]$bytes) {
    [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
}
$params = New-Object System.Security.Cryptography.CngKeyCreationParameters
$params.ExportPolicy = [System.Security.Cryptography.CngExportPolicies]::AllowPlaintextExport
$key = [System.Security.Cryptography.CngKey]::Create([System.Security.Cryptography.CngAlgorithm]::ECDsaP256, $null, $params)
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try {
    # CNG ECC private blob = 8-byte header, 32-byte X, 32-byte Y, 32-byte D.
    $blob = $key.Export([System.Security.Cryptography.CngKeyBlobFormat]::EccPrivateBlob)
    if ($blob.Length -ne 104 -or [BitConverter]::ToUInt32($blob,4) -ne 32) { throw 'Unexpected P-256 key format.' }
    $public = [byte[]](@(4) + $blob[8..71])
    $private = [byte[]]$blob[72..103]
    $secret = New-Object byte[] 32
    $rng.GetBytes($secret)
    Write-Output "GYM_VAPID_PUBLIC=$(ConvertTo-Base64Url $public)"
    Write-Output "GYM_VAPID_PRIVATE=$(ConvertTo-Base64Url $private)"
    Write-Output "GYM_CRON_SECRET=$(ConvertTo-Base64Url $secret)"
    Write-Output 'Keep the private key and cron secret private. Never commit them.'
} finally {
    $rng.Dispose()
    $key.Dispose()
}
