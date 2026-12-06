param([Parameter(Mandatory=$true)][string]$SigningConfig, [Parameter(Mandatory=$true)][string]$JavaDirectory, [Parameter(Mandatory=$true)][string]$SdkDirectory)
$ErrorActionPreference = 'Stop'
$signing = Get-Content -LiteralPath $SigningConfig -Raw | ConvertFrom-Json
$env:JAVA_HOME = (Resolve-Path -LiteralPath $JavaDirectory).Path
$env:ANDROID_HOME = (Resolve-Path -LiteralPath $SdkDirectory).Path
$env:GRADLE_USER_HOME = Join-Path $PSScriptRoot '../.tools/gradle-cache'
$env:SOWWAN_RELEASE_STORE_FILE = $signing.keyStore
$env:SOWWAN_RELEASE_STORE_PASSWORD = $signing.storePassword
$env:SOWWAN_RELEASE_KEY_ALIAS = $signing.keyAlias
$env:SOWWAN_RELEASE_KEY_PASSWORD = $signing.keyPassword
try {
    Push-Location (Join-Path $PSScriptRoot '../android')
    & ./gradlew.bat --no-daemon assembleRelease
    if ($LASTEXITCODE -ne 0) { throw 'Android release build failed' }
    Pop-Location
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot '../android/app/build/outputs/apk/release/app-release.apk') -Destination (Join-Path $PSScriptRoot '../release/Sowwan-POS.apk')
    & (Join-Path $env:ANDROID_HOME 'build-tools/35.0.0/apksigner.bat') verify --verbose (Join-Path $PSScriptRoot '../release/Sowwan-POS.apk')
    if ($LASTEXITCODE -ne 0) { throw 'APK signature validation failed' }
} finally {
    Remove-Item Env:SOWWAN_RELEASE_STORE_PASSWORD -ErrorAction SilentlyContinue
    Remove-Item Env:SOWWAN_RELEASE_KEY_PASSWORD -ErrorAction SilentlyContinue
}
