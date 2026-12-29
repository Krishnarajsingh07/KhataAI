$files = Get-ChildItem -Path "client/src" -Recurse -Include *.jsx,*.js
$allKeys = @()
foreach ($f in $files) {
    $content = Get-Content $f.FullName -Raw
    $lines = $content -split "`n"
    foreach ($line in $lines) {
        if ($line -match "t\\(['\"]") {
            # Find the key between quotes after t(
            $idx = $line.IndexOf("t(")
            if ($idx -ge 0) {
                $rest = $line.Substring($idx + 2)
                if ($rest.StartsWith("'") -or $rest.StartsWith('"')) {
                    $quote = $rest[0]
                    $endIdx = $rest.IndexOf($quote, 1)
                    if ($endIdx -gt 0) {
                        $key = $rest.Substring(1, $endIdx - 1)
                        $allKeys += $key
                    }
                }
            }
        }
    }
}
$allKeys | Sort-Object -Unique
