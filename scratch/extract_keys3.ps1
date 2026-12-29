$files = Get-ChildItem -Path "client/src" -Recurse -Include *.jsx,*.js
$allKeys = @()
$pattern = "t\(['\"]"
foreach ($f in $files) {
    $content = Get-Content $f.FullName -Raw
    $matches = [regex]::Matches($content, $pattern)
    foreach ($m in $matches) {
        # extract the key between quotes
        $line = $m.Value
        $key = $line -replace "^t\(['\"]", "" -replace "['\"]\)$", ""
        $allKeys += $key
    }
}
$allKeys | Sort-Object -Unique
