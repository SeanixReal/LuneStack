# Generate the executable icon from the same three layers as the title bar.
param([string]$Destination)
Add-Type -AssemblyName System.Drawing
$buffer = [System.IO.MemoryStream]::new()
$bitmap = [System.Drawing.Bitmap]::new(256,256)
$canvas = [System.Drawing.Graphics]::FromImage($bitmap)
$shape = [System.Drawing.Drawing2D.GraphicsPath]::new()
$purple = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#7559F3'))
$line = [System.Drawing.Pen]::new([System.Drawing.Color]::White,14)
try {
    $canvas.SmoothingMode = 'AntiAlias'
    $shape.AddArc(4,4,132,132,180,90)
    $shape.AddArc(120,4,132,132,270,90)
    $shape.AddArc(120,120,132,132,0,90)
    $shape.AddArc(4,120,132,132,90,90)
    $shape.CloseFigure()
    $canvas.FillPath($purple,$shape)
    $line.LineJoin='Round'
    $line.StartCap=$line.EndCap='Round'
    $canvas.DrawPolygon($line,[Drawing.Point[]]@('56,96','128,56','200,96','128,136'))
    $canvas.DrawLines($line,[Drawing.Point[]]@('56,128','128,168','200,128'))
    $canvas.DrawLines($line,[Drawing.Point[]]@('56,160','128,200','200,160'))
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
