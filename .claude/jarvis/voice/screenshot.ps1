# Jarvis: "look at my screen". Takes one picture of the screen the mouse is on (or every screen with -all)
# and saves it as a JPEG for Jarvis to send to Claude with the question. Prints OK when the file is written.
param([string]$out, [switch]$all, [switch]$full)
$ErrorActionPreference = 'Stop'
try {
  Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class JarvisDpi { [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); }'
  [void][JarvisDpi]::SetProcessDPIAware()
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  if ($all) { $b = [System.Windows.Forms.SystemInformation]::VirtualScreen }
  else { $b = [System.Windows.Forms.Screen]::FromPoint([System.Windows.Forms.Cursor]::Position).Bounds }
  $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($b.Left, $b.Top, 0, 0, $bmp.Size)
  $g.Dispose()
  $scale = if ($full) { 1.0 } else { [Math]::Min(1.0, 1920.0 / $b.Width) }   # -full keeps every pixel (saved screenshots)
  $w = [int]($b.Width * $scale); $h = [int]($b.Height * $scale)
  $small = New-Object System.Drawing.Bitmap $w, $h
  $g2 = [System.Drawing.Graphics]::FromImage($small)
  $g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g2.DrawImage($bmp, 0, 0, $w, $h)
  $g2.Dispose(); $bmp.Dispose()
  $jpeg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
  $ep = New-Object System.Drawing.Imaging.EncoderParameters 1
  $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]85)
  $small.Save($out, $jpeg, $ep)
  $small.Dispose()
  Write-Output "OK $w x $h"
} catch {
  Write-Output ("ERR " + $_.Exception.Message)
  exit 1
}
