
# 定义要包含的文件和文件夹
$includeFiles = @(
    "App.tsx",
    "constants.ts",
    "index.html",
    "index.tsx",
    "package.json",
    "tsconfig.app.json",
    "tsconfig.json",
    "tsconfig.node.json",
    "types.ts",
    "vite.config.ts",
    "pms_data.json",
    "README.md"
)

$includeFolders = @(
    "components",
    "contexts",
    "public",
    "services",
    "views"
)

# 定义输出文件名
$outputFile = "pms_system_source.zip"

# 如果文件已存在，先删除
if (Test-Path $outputFile) {
    Remove-Item $outputFile
}

# 创建临时打包目录
$tempDir = "pms_temp_package"
if (Test-Path $tempDir) {
    Remove-Item -Recurse -Force $tempDir
}
New-Item -ItemType Directory -Path $tempDir

# 复制文件
foreach ($file in $includeFiles) {
    if (Test-Path $file) {
        Copy-Item $file -Destination $tempDir
    }
}

# 复制文件夹
foreach ($folder in $includeFolders) {
    if (Test-Path $folder) {
        Copy-Item -Recurse $folder -Destination (Join-Path $tempDir $folder)
    }
}

# 压缩
Compress-Archive -Path "$tempDir\*" -DestinationPath $outputFile

# 删除临时目录
Remove-Item -Recurse -Force $tempDir

Write-Host "打包完成: $outputFile"
