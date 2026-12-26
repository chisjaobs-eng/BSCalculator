# =========================================================
#  BSCalculator · 免 Gradle 构建脚本
#  用法: powershell -ExecutionPolicy Bypass -File .\build.ps1
# =========================================================
$ErrorActionPreference = 'Stop'

$ROOT  = $PSScriptRoot
$BUILD = Join-Path $ROOT '.build'
$DIST  = Join-Path $ROOT 'dist'
$KS    = Join-Path $ROOT 'signing\brightstar.keystore'
$ALIAS = 'bsclock'
$KS_PASS = 'android'

$VERSION_CODE = 1
$VERSION_NAME = '1.0.0'
$MIN_SDK     = 24
$TARGET_SDK  = 35
$APK_NAME    = 'BSCalculator-1.0.0.apk'

Write-Host ''
Write-Host '=== BSCalculator 构建 ===' -ForegroundColor Cyan

function Invoke-Tool {
    param([string]$Exe, [string[]]$Argv, [string]$Label)
    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $out = ''
    try {
        $out = (& $Exe @Argv 2>&1 | Out-String)
    } finally {
        $ErrorActionPreference = $prev
    }
    if ($out -and $out.Trim()) { Write-Host $out.Trim() }
    if ($LASTEXITCODE -ne 0) { throw "$Label 失败 (exit $LASTEXITCODE)" }
}

# ---------- JDK ----------
$JBR = 'C:\Program Files\Android\Android Studio\jbr'
if (-not (Test-Path (Join-Path $JBR 'bin\javac.exe'))) {
    if ($env:JAVA_HOME -and (Test-Path (Join-Path $env:JAVA_HOME 'bin\javac.exe'))) {
        $JBR = $env:JAVA_HOME
    } else {
        throw "未找到 JDK（Android Studio JBR 或 JAVA_HOME）"
    }
}
$env:JAVA_HOME = $JBR
$env:PATH = (Join-Path $JBR 'bin') + ';' + $env:PATH

# ---------- Android SDK ----------
function Resolve-Sdk {
    $cands = @(
        (Join-Path $env:LOCALAPPDATA 'Android\Sdk'),
        'C:\Android\Sdk'
    )
    foreach ($c in $cands) {
        if (-not (Test-Path $c)) { continue }
        $btDir = Join-Path $c 'build-tools'
        $pfDir = Join-Path $c 'platforms'
        if (-not (Test-Path $btDir) -or -not (Test-Path $pfDir)) { continue }
        $bt = Get-ChildItem $btDir -Directory | Sort-Object Name -Descending | Select-Object -First 1
        $pf = Get-ChildItem $pfDir -Directory | Where-Object { $_.Name -like 'android-*' } |
              Sort-Object Name -Descending | Select-Object -First 1
        if ($bt -and $pf -and (Test-Path (Join-Path $pf.FullName 'android.jar'))) {
            return @{ Sdk = $c; Bt = $bt.FullName; Jar = (Join-Path $pf.FullName 'android.jar') }
        }
    }
    throw "未找到可用的 Android SDK（需要 build-tools 与 platforms/android-*）"
}

$res = Resolve-Sdk
$BT   = $res.Bt
$AJAR = $res.Jar
$AAPT2 = Join-Path $BT 'aapt2.exe'
$D8    = Join-Path $BT 'd8.bat'
$ZIPALIGN = Join-Path $BT 'zipalign.exe'
$APKSIGNER = Join-Path $BT 'apksigner.bat'
$JAVAC = Join-Path $JBR 'bin\javac.exe'

Write-Host ("JDK : " + $JBR)
Write-Host ("SDK : " + $res.Sdk)
Write-Host ("BT  : " + (Split-Path $BT -Leaf))

# ---------- 清理 ----------
if (Test-Path $BUILD) { Remove-Item $BUILD -Recurse -Force }
New-Item -ItemType Directory -Force -Path $BUILD | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $BUILD 'gen') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $BUILD 'classes') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $BUILD 'dex') | Out-Null
if (-not (Test-Path $DIST)) { New-Item -ItemType Directory -Force -Path $DIST | Out-Null }
if (-not (Test-Path (Split-Path $KS -Parent))) { New-Item -ItemType Directory -Force -Path (Split-Path $KS -Parent) | Out-Null }

# ---------- 1. 编译资源 ----------
Write-Host '[1/7] aapt2 compile 资源 ...'
Invoke-Tool $AAPT2 @('compile', '--dir', (Join-Path $ROOT 'app\res'), '-o', (Join-Path $BUILD 'res.zip')) 'aapt2 compile'

# ---------- 2. 链接资源 + assets ----------
Write-Host '[2/7] aapt2 link 生成 base.apk ...'
Invoke-Tool $AAPT2 @(
    'link', '-o', (Join-Path $BUILD 'base.apk'),
    '-I', $AJAR,
    '--manifest', (Join-Path $ROOT 'app\src\AndroidManifest.xml'),
    '-A', (Join-Path $ROOT 'web'),
    '--java', (Join-Path $BUILD 'gen'),
    '--min-sdk-version', "$MIN_SDK",
    '--target-sdk-version', "$TARGET_SDK",
    '--version-code', "$VERSION_CODE",
    '--version-name', $VERSION_NAME,
    '--auto-add-overlay',
    (Join-Path $BUILD 'res.zip')
) 'aapt2 link'

# ---------- 3. 编译 Java ----------
Write-Host '[3/7] javac 编译 ...'
$srcs = @()
$srcs += (Get-ChildItem (Join-Path $ROOT 'app\src') -Recurse -Filter *.java | ForEach-Object { $_.FullName })
$srcs += (Get-ChildItem (Join-Path $BUILD 'gen') -Recurse -Filter *.java | ForEach-Object { $_.FullName })
$javacArgs = @('-nowarn', '-encoding', 'UTF-8', '-source', '8', '-target', '8',
    '-bootclasspath', $AJAR, '-classpath', $AJAR, '-d', (Join-Path $BUILD 'classes')) + $srcs
Invoke-Tool $JAVAC $javacArgs 'javac'

# ---------- 4. d8 ----------
Write-Host '[4/7] d8 生成 classes.dex ...'
$classes = @(Get-ChildItem (Join-Path $BUILD 'classes') -Recurse -Filter *.class | ForEach-Object { $_.FullName })
$d8Args = @('--lib', $AJAR, '--min-api', "$MIN_SDK", '--output', (Join-Path $BUILD 'dex')) + $classes
Invoke-Tool $D8 $d8Args 'd8'

# ---------- 5. 注入 classes.dex ----------
Write-Host '[5/7] 注入 classes.dex ...'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$apkPath = Join-Path $BUILD 'base.apk'
$dexPath = Join-Path $BUILD 'dex\classes.dex'
if (-not (Test-Path $dexPath)) { throw '未生成 classes.dex' }
$zip = [System.IO.Compression.ZipFile]::Open($apkPath, 'Update')
try {
    $old = $zip.GetEntry('classes.dex')
    if ($old) { $old.Delete() }
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $dexPath, 'classes.dex') | Out-Null
} finally {
    $zip.Dispose()
}

# ---------- 6. 对齐 ----------
Write-Host '[6/7] zipalign 对齐 ...'
Invoke-Tool $ZIPALIGN @('-f', '-p', '4', $apkPath, (Join-Path $BUILD 'aligned.apk')) 'zipalign'

# ---------- 7. 签名 ----------
Write-Host '[7/7] apksigner 签名 ...'
if (-not (Test-Path $KS)) {
    Write-Host '  未找到 keystore，自动生成 ...'
    Invoke-Tool 'keytool' @('-genkeypair', '-v', '-keystore', $KS,
        '-storepass', $KS_PASS, '-keypass', $KS_PASS,
        '-alias', $ALIAS, '-keyalg', 'RSA', '-keysize', '2048',
        '-validity', '10000',
        '-dname', 'CN=Brightstar, OU=Dev, O=Brightstar, C=CN') 'keytool'
}

$out = Join-Path $DIST $APK_NAME
if (Test-Path $out) { Remove-Item $out -Force }
Invoke-Tool $APKSIGNER @('sign', '--ks', $KS, '--ks-key-alias', $ALIAS,
    '--ks-pass', "pass:$KS_PASS", '--key-pass', "pass:$KS_PASS",
    '--out', $out, (Join-Path $BUILD 'aligned.apk')) 'apksigner'

$sizeKb = [math]::Round((Get-Item $out).Length / 1KB, 1)
Write-Host ''
Write-Host ('构建完成 -> ' + $out) -ForegroundColor Green
Write-Host ('大小: ' + $sizeKb + ' KB') -ForegroundColor Green
Write-Host ('安装: adb install -r "' + $out + '"')
Write-Host ''

Remove-Item $BUILD -Recurse -Force -ErrorAction SilentlyContinue
