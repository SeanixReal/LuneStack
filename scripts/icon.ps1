# Render the LuneStack crescent and layers from src/lunestack.svg.
param([string]$Destination)
Add-Type -AssemblyName System.Drawing
$buffer = [System.IO.MemoryStream]::new()
$bitmap = [System.Drawing.Bitmap]::new(256,256)
$canvas = [System.Drawing.Graphics]::FromImage($bitmap)
$shape = [System.Drawing.Drawing2D.GraphicsPath]::new()
$purple = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#10162B'))
$line = [System.Drawing.Pen]::new([System.Drawing.Color]::White,14)
try {
    $canvas.SmoothingMode = 'AntiAlias'
    $shape.AddArc(4,4,132,132,180,90)
    $shape.AddArc(120,4,132,132,270,90)
    $shape.AddArc(120,120,132,132,0,90)
    $shape.AddArc(4,120,132,132,90,90)
    $shape.CloseFigure()
    $canvas.FillPath($purple,$shape)
    $shape.Reset()
    $shape.AddBezier(149,22,-15,10,-17,245,141,235)
    $shape.AddBezier(141,235,188,232,221,205,235,169)
    $shape.AddBezier(235,169,137,249,24,98,149,22)
    $shape.CloseFigure()
    $gradient=[Drawing.Drawing2D.LinearGradientBrush]::new([Drawing.Rectangle]::new(0,0,256,256),[Drawing.ColorTranslator]::FromHtml("#F4F6FF"),[Drawing.ColorTranslator]::FromHtml("#898EFF"),60.0)
    $canvas.FillPath($gradient,$shape)
    $gradient.Dispose()
    $purple.Color=[Drawing.ColorTranslator]::FromHtml("#888AFD")
    $canvas.FillPolygon($purple,[Drawing.Point[]]@("95,135","121,122","164,141","207,122","233,135","164,168"))
    $purple.Color=[Drawing.ColorTranslator]::FromHtml("#C4CAFF")
    $canvas.FillPolygon($purple,[Drawing.Point[]]@("95,102","164,69","233,102","164,134"))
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

    $buffer.Dispose()
}
