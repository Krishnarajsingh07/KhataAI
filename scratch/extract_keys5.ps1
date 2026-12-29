$files = Get-ChildItem -Path "client/src" -Recurse -Include *.jsx,*.js
$allKeys = @()
$pattern = "t\([\"']([^\"']+)[\"']\)"
foreach ($f in $files) {
    $content = Get-Content $f.FullName -Raw
    $matches = [regex]::Matches($content, $pattern)
    foreach ($m in $matches) {
        $allKeys += $m.Groups[1].Value
    }
}
$allKeys | Sort-Object -Unique
