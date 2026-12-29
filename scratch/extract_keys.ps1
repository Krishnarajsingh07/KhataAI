Get-ChildItem -Path "client/src" -Recurse -Include *.jsx,*.js | ForEach-Object {
    $content = Get-Content $_.FullName -Raw
    $matches = [regex]::Matches($content, "t\(['\"]([^'\"]+)['\"]\)")
    foreach ($m in $matches) {
        $m.Groups[1].Value
    }
} | Sort-Object -Unique
