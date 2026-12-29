$files = Get-ChildItem -Path "client/src" -Recurse -Include *.jsx,*.js
$allKeys = @()
foreach ($f in $files) {
    $content = Get-Content $f.FullName -Raw
    $matches = [regex]::Matches($content, "t\(['\"]([^'\"]+)['\"]\)")
    foreach ($m in $matches) {
        $allKeys += $m.Groups[1].Value
    }
}
$allKeys | Sort-Object -Unique
