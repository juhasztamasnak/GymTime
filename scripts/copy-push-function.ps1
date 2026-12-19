$ErrorActionPreference = 'Stop'
$functionPath = Join-Path (Split-Path -Parent $PSScriptRoot) 'supabase\functions\gym-push'
$entry = [IO.File]::ReadAllText((Join-Path $functionPath 'index.ts'))
$delivery = [IO.File]::ReadAllText((Join-Path $functionPath 'delivery.mjs'))
$import = 'import { notificationPayload, allowedEndpoint, classifyPushError } from "./delivery.mjs";'
if (!$entry.Contains($import)) { throw 'The dashboard bundle could not be generated.' }
$bundle = $entry.Replace($import, $delivery.Trim())
Set-Clipboard -Value $bundle
Write-Output 'GymTime Edge Function code copied to the clipboard. Paste it into the Supabase editor.'
