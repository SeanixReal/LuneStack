# Generate the executable icon from the same three layers as the title bar.
param([string]$Destination)
Add-Type -AssemblyName System.Drawing
$buffer = [System.IO.MemoryStream]::new()
$bitmap = [System.Drawing.Bitmap]::new(256,256)
$canvas = [System.Drawing.Graphics]::FromImage($bitmap)
$shape = [System.Drawing.Drawing2D.GraphicsPath]::new()
$purple = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#191626'))
$line = [System.Drawing.Pen]::new([System.Drawing.Color]::White,14)
try {
    $canvas.SmoothingMode = 'AntiAlias'
    $shape.AddArc(4,4,132,132,180,90)
    $shape.AddArc(120,4,132,132,270,90)
    $shape.AddArc(120,120,132,132,0,90)
    $shape.AddArc(4,120,132,132,90,90)
    $shape.CloseFigure()
    $canvas.FillPath($purple,$shape)
    $colors = @(@('#B0FFEC','#319D92'),@('#FFC6AD','#E97878'),@('#D4BEFF','#7440E4'))
    for ($i=0;$i -lt 3;$i++){
        $x=42+$i*35
        $y=37+$i*20
        $points=[Drawing.Point[]]@([Drawing.Point]::new($x,($y+51)),[Drawing.Point]::new(($x+101),$y),[Drawing.Point]::new(($x+101),($y+96)),[Drawing.Point]::new($x,($y+147)))
        $gradient=[Drawing.Drawing2D.LinearGradientBrush]::new([Drawing.Rectangle]::new($x,$y,103,149),[Drawing.ColorTranslator]::FromHtml($colors[$i][0]),[Drawing.ColorTranslator]::FromHtml($colors[$i][1]),55.0)
        $line.Color=[Drawing.Color]::FromArgb(130,240,240,255)
        $line.Width=3
        $line.LineJoin='Round'
        $canvas.FillPolygon($gradient,$points)
        $canvas.DrawPolygon($line,$points)
        $gradient.Dispose()
    }
    $bitmap.Save($buffer,[System.Drawing.Imaging.ImageFormat]::Png)
    $writer=[System.IO.BinaryWriter]::new([System.IO.File]::Create($Destination))
    try {
        $writer.Write([byte[]]@(0,0,1,0,1,0,0,0,0,0,1,0,32,0))
        $writer.Write([int]$buffer.Length)
        $writer.Write([int]22)
        $writer.Write($buffer.ToArray())
    } finally { $writer.Dispose() }
} finally {
    $canvas.Dispose()
    $bitmap.Dispose()
    $shape.Dispose()
    $purple.Dispose()
    $line.Dispose()
    $buffer.Dispose()
}
