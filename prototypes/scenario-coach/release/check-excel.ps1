param([Parameter(Mandatory=$true)][string]$Directory, [switch]$Clean)
$ErrorActionPreference = 'Stop'
$files = foreach ($name in 'original-model.xlsx','original-analysis.xlsx','second-model.xlsx','second-analysis.xlsx') {
  $target = if ($Clean) { $name -replace '-(model|analysis)', '-accepted-$1' } else { $name }
  [pscustomobject]@{ name = $name; path = (Resolve-Path -LiteralPath (Join-Path $Directory $target)).Path }
}
$excel = New-Object -ComObject Excel.Application
try {
  $excel.Visible = $false
  $excel.DisplayAlerts = $false
  $excel.AutomationSecurity = 3
  $results = foreach ($file in $files) {
    $book = $excel.Workbooks.Open($file.path, 0, $true)
    try {
      $formulaCount = 0
      foreach ($sheet in $book.Worksheets) {
        try { $formulaCount += $sheet.UsedRange.SpecialCells(-4123).Count }
        catch [System.Runtime.InteropServices.COMException] {
          if ($_.Exception.HResult -ne -2146827284) { throw }
        }
      }
      if (-not $book.ReadOnly -or $formulaCount -lt 1) { throw "Missing expected formula cells in $file" }
      [pscustomobject]@{ file = $file.name; sheets = $book.Worksheets.Count; formulas = $formulaCount }
    } finally {
      $book.Close($false)
      [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($book)
    }
  }
  foreach ($prefix in 'original','second') {
    $model = $results | Where-Object file -eq "$prefix-model.xlsx"
    $analysis = $results | Where-Object file -eq "$prefix-analysis.xlsx"
    if ($analysis.sheets -le $model.sheets) { throw "Missing analysis sheets for $prefix" }
  }
  $results | ConvertTo-Json
} finally {
  $excel.Quit()
  [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($excel)
}
