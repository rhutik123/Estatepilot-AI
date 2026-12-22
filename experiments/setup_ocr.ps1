# Install offline OCR language data for the optional indic-ocr extra.
$ErrorActionPreference = 'Stop'
$hashes = @{
    mar = '0BA3F2D116972E72FE9E176BC84C38E81DFB6670F4ED1F7F6C8E16A27DA7CB61'
    hin = '4C73FFC59D497C186B19D1E90F5D721D678EA6B2E277B719BEE4E2AF12271825'
    eng = '7D4322BD2A7749724879683FC3912CB542F19906C83BCC1A52132556427170B2'
}
$folder = Join-Path $PSScriptRoot '../.venv/tessdata'
New-Item -ItemType Directory -Force $folder | Out-Null
foreach ($lang in $hashes.Keys) {
    $file = Join-Path $folder "$lang.traineddata"
    if (!(Test-Path -LiteralPath $file)) {
        Invoke-WebRequest "https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0/$lang.traineddata" -OutFile "$file.part"
        if ((Get-FileHash "$file.part").Hash -ne $hashes[$lang]) { throw "Bad download for $lang" }
        Move-Item -LiteralPath "$file.part" -Destination $file
    }
    if ((Get-FileHash $file).Hash -ne $hashes[$lang]) { throw "Unexpected existing data for $lang" }
}
$env:ESTATEPILOT_TESSDATA = (Resolve-Path $folder).Path
