# Generate synthetic scanned pages on Windows with native Indic shaping.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$pages = @{
  mr = @('नमुना प्रकल्प', 'वाचनालय मुख्य प्रवेशद्वाराजवळ आहे', 'बाग इमारतीच्या मागे आहे')
  hi = @('नमूना परियोजना', 'पुस्तकालय मुख्य प्रवेश द्वार के पास है', 'बगीचा इमारत के पीछे है')
}
$font = [Drawing.Font]::new('Nirmala UI', 44, [Drawing.GraphicsUnit]::Pixel)
foreach ($language in $pages.Keys) {
  $image = [Drawing.Bitmap]::new(1200, 600)
  $canvas = [Drawing.Graphics]::FromImage($image)
  $canvas.Clear([Drawing.Color]::White)
  $y = 70
  foreach ($line in $pages[$language]) {
    $canvas.DrawString($line, $font, [Drawing.Brushes]::Black, 50, $y)
    $y += 120
  }
  $image.Save("$PSScriptRoot/../apps/api/tests/$language.png", [Drawing.Imaging.ImageFormat]::Png)
  $canvas.Dispose()
  $image.Dispose()
}
$font.Dispose()
