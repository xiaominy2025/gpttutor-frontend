param([Parameter(Mandatory)][string]$Workbook, [Parameter(Mandatory)][string]$Output, [switch]$SecondReference)
$ErrorActionPreference = 'Stop'
$expected = if ($SecondReference) { '227837ebb1140fddb7e7e0d8308d5e249bb7ba53702f407982ff11f59d84ca37' } else { '2998115abd77888ab5fc2d3248d81b60f2ee6c428bfcac29338546ec92f0892b' }
$file = [IO.File]::Open($Workbook, 'Open', 'Read', 'ReadWrite')
try { $hash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($file)).ToLowerInvariant() } finally { $file.Dispose() }
if ($hash -ne $expected) { throw 'Reference workbook hash mismatch.' }
$excel = New-Object -ComObject Excel.Application
try {
    $excel.DisplayAlerts = $false
    $excel.AutomationSecurity = 3
    $book = $excel.Workbooks.Open($Workbook, 0, $true)
    try {
        $sheet = if ($SecondReference) { $book.Worksheets.Item(1) } else { $book.Worksheets.Item('Capital planning economic model') }
        $cells = if ($SecondReference) { @('I9','I10','I11','I12','C43','D43') } else { @('B8','B9','B10','B11','C43','D43') }
        $cases = @(
            @{ name='Likely'; inputs=@(.06,.02,.02,.02,4,0) }
            @{ name='Worst'; inputs=@(.02,.01,.01,.01,4,0) }
            @{ name='Best'; inputs=@(.08,.04,.04,.04,4,0) }
            @{ name='Custom contraction'; inputs=@(-.08,-.02,.07,.09,6,2) }
            @{ name='Custom reversed'; inputs=@(.075,.11,-.03,.035,1,7) }
            @{ name='Equal decisions'; inputs=@(.05,.02,.02,.02,3,3) }
            @{ name='Demand crossover'; inputs=@((0.04),.02,.02,.02,4,0) }
            @{ name='Demand low'; inputs=@(0,.02,.02,.02,4,0) }
            @{ name='Demand high'; inputs=@(.12,.02,.02,.02,4,0) }
            @{ name='Price low'; inputs=@(.06,.01,.02,.02,4,0) }
            @{ name='Price high'; inputs=@(.06,.04,.02,.02,4,0) }
            @{ name='Variable cost low'; inputs=@(.06,.02,.01,.02,4,0) }
            @{ name='Variable cost high'; inputs=@(.06,.02,.04,.02,4,0) }
            @{ name='Fixed cost low'; inputs=@(.06,.02,.02,.01,4,0) }
            @{ name='Fixed cost high'; inputs=@(.06,.02,.02,.04,4,0) }
            @{ name='Repeat likely'; inputs=@(.06,.02,.02,.02,4,0) }
            @{ name='Crossover below'; inputs=@((0.04-.001),.02,.02,.02,4,0) }
            @{ name='Crossover above'; inputs=@((0.04+.001),.02,.02,.02,4,0) }
            @{ name='Edited overhead and price'; inputs=@(.06,.02,.02,.02,4,0); edits=@{C35='=B35*(1+B11)+10000'; B18=260} }
            @{ name='Edited overhead with reversed decisions'; inputs=@(.075,.11,-.03,.035,1,7); edits=@{C35='=B35*(1+B11)+10000'; B18=260} }
        )
        $result = foreach ($case in $cases) {
            for ($i = 0; $i -lt $cells.Count; $i++) {
                $sheet.Range($cells[$i]).Value2 = [double]$case.inputs[$i]
            }
            if ($case.edits) {
                foreach ($key in $case.edits.Keys) {
                    if ($case.edits[$key] -is [string]) { $sheet.Range($key).Formula = $case.edits[$key] }
                    else { $sheet.Range($key).Value2 = [double]$case.edits[$key] }
                }
            }
            $excel.CalculateFullRebuild()
            $values = [ordered]@{}
            foreach ($cell in $sheet.UsedRange.SpecialCells(-4123)) {
                $address = $cell.Address($false,$false)
                $values[$address] = $cell.Value2
            }
            if ($case.name -eq 'Equal decisions') {
                if ($values.C48 -ne -2146826281) { throw 'Expected Excel #DIV/0!' }
                $values.C48 = $null
            }
            [ordered]@{ name=$case.name; inputs=$case.inputs; values=$values; edits=$case.edits }
        }
        $result | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $Output -Encoding utf8
    } finally { $book.Close($false) }
} finally { $excel.Quit() }
