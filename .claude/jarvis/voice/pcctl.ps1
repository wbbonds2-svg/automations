# Jarvis PC control helper. Started once by the Jarvis app and kept running, so commands answer in milliseconds.
# Reads one command per line on stdin: "<id> <command> [args]" and answers "R:<id>:<json>".
# Commands (nothing else is accepted):
#   vol get | vol set <0-100> | vol up <n> | vol down <n> | mute | unmute
#   media playpause | media next | media prev
#   lock
#   status            CPU, memory, battery, disk C:, uptime
#   clip <base64>     put text on the clipboard
#   desktop           minimize every window (show the desktop)
#   paste <base64>    type text into the app in front (pastes it, then puts the clipboard back)
#   win close|max|min|left|right|screen   act on the window in front (screen = move it to the other monitor)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int f(); int g(); int h(); int i();
  int SetMasterVolumeLevelScalar(float fLevel, Guid pguidEventContext);
  int j();
  int GetMasterVolumeLevelScalar(out float pfLevel);
  int k(); int l(); int m(); int n();
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, Guid pguidEventContext);
  int GetMute([MarshalAs(UnmanagedType.Bool)] out bool pbMute);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { int Activate(ref Guid id, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int f(); int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject { }

public static class JarvisPc {
  static IAudioEndpointVolume Vol() {
    IMMDeviceEnumerator en = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
    IMMDevice dev;
    Marshal.ThrowExceptionForHR(en.GetDefaultAudioEndpoint(0, 1, out dev));
    Guid iid = typeof(IAudioEndpointVolume).GUID;
    object o;
    Marshal.ThrowExceptionForHR(dev.Activate(ref iid, 23, IntPtr.Zero, out o));
    return (IAudioEndpointVolume)o;
  }
  public static int GetVolume() { float v; Marshal.ThrowExceptionForHR(Vol().GetMasterVolumeLevelScalar(out v)); return (int)Math.Round(v * 100); }
  public static void SetVolume(int pct) { Marshal.ThrowExceptionForHR(Vol().SetMasterVolumeLevelScalar(Math.Max(0, Math.Min(100, pct)) / 100f, Guid.Empty)); }
  public static bool GetMute() { bool m; Marshal.ThrowExceptionForHR(Vol().GetMute(out m)); return m; }
  public static void SetMute(bool m) { Marshal.ThrowExceptionForHR(Vol().SetMute(m, Guid.Empty)); }

  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  public static void Key(byte vk) { keybd_event(vk, 0, 1, UIntPtr.Zero); keybd_event(vk, 0, 3, UIntPtr.Zero); }
  // the window in front: close (like clicking X, so apps still ask to save), maximize, minimize, snap, other screen
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, System.Text.StringBuilder s, int n);
  public static string FrontTitle() { var sb = new System.Text.StringBuilder(256); GetWindowText(GetForegroundWindow(), sb, 256); return sb.ToString(); }
  public static void Close() { PostMessage(GetForegroundWindow(), 0x0010, IntPtr.Zero, IntPtr.Zero); }
  public static void Show(int cmd) { ShowWindow(GetForegroundWindow(), cmd); }
  public static void Combo(byte[] keys) { foreach (byte k in keys) keybd_event(k, 0, 0, UIntPtr.Zero); for (int i = keys.Length - 1; i >= 0; i--) keybd_event(keys[i], 0, 2, UIntPtr.Zero); }
  public static void Paste() { keybd_event(0x11, 0, 0, UIntPtr.Zero); keybd_event(0x56, 0, 0, UIntPtr.Zero); keybd_event(0x56, 0, 2, UIntPtr.Zero); keybd_event(0x11, 0, 2, UIntPtr.Zero); }
  [DllImport("user32.dll")] public static extern bool LockWorkStation();
}
'@

function Answer($id, $obj) { [Console]::Out.WriteLine("R:" + $id + ":" + ($obj | ConvertTo-Json -Compress -Depth 4)); [Console]::Out.Flush() }
function Clamp([int]$v) { [Math]::Max(0, [Math]::Min(100, $v)) }

[Console]::Out.WriteLine("READY"); [Console]::Out.Flush()
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $p = $line.Trim() -split '\s+'
  if ($p.Count -lt 2) { continue }
  $id = $p[0]; $cmd = $p[1]; $a = if ($p.Count -gt 2) { $p[2] } else { '' }; $b = if ($p.Count -gt 3) { $p[3] } else { '' }
  try {
    switch ($cmd) {
      'vol' {
        $n = 0; [void][int]::TryParse($b, [ref]$n)
        switch ($a) {
          'set'  { [JarvisPc]::SetVolume((Clamp $n)); [JarvisPc]::SetMute($false) }
          'up'   { [JarvisPc]::SetVolume((Clamp ([JarvisPc]::GetVolume() + [Math]::Max(1, $n)))); [JarvisPc]::SetMute($false) }
          'down' { [JarvisPc]::SetVolume((Clamp ([JarvisPc]::GetVolume() - [Math]::Max(1, $n)))) }
        }
        Answer $id @{ volume = [JarvisPc]::GetVolume(); muted = [JarvisPc]::GetMute() }
      }
      'mute'   { [JarvisPc]::SetMute($true);  Answer $id @{ volume = [JarvisPc]::GetVolume(); muted = $true } }
      'unmute' { [JarvisPc]::SetMute($false); Answer $id @{ volume = [JarvisPc]::GetVolume(); muted = $false } }
      'media' {
        $vk = switch ($a) { 'playpause' { 0xB3 } 'next' { 0xB0 } 'prev' { 0xB1 } default { 0 } }
        if ($vk -eq 0) { Answer $id @{ error = 'unknown media key' } } else { [JarvisPc]::Key([byte]$vk); Answer $id @{ done = $a } }
      }
      'lock' { [void][JarvisPc]::LockWorkStation(); Answer $id @{ done = 'lock' } }
      'clip' { $text = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($a)); Set-Clipboard -Value $text; Answer $id @{ done = 'clip'; chars = $text.Length } }
      'paste' {
        $text = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($a)); $old = $null
        try { $old = Get-Clipboard -Raw -ErrorAction Stop } catch { }
        Set-Clipboard -Value $text; Start-Sleep -Milliseconds 80; [JarvisPc]::Paste(); Start-Sleep -Milliseconds 450
        if ($null -ne $old) { Set-Clipboard -Value $old }
        Answer $id @{ done = 'paste'; chars = $text.Length }
      }
      'win' {
        $t = [JarvisPc]::FrontTitle(); $known = $true
        switch ($a) {
          'close'  { [JarvisPc]::Close() }
          'max'    { [JarvisPc]::Show(3) }
          'min'    { [JarvisPc]::Show(6) }
          'left'   { [JarvisPc]::Combo([byte[]](0x5B, 0x25)) }
          'right'  { [JarvisPc]::Combo([byte[]](0x5B, 0x27)) }
          'screen' { [JarvisPc]::Combo([byte[]](0x5B, 0x10, 0x27)) }
          default  { $known = $false }
        }
        if ($known) { Answer $id @{ done = $a; window = $t } } else { Answer $id @{ error = "unknown window command $a" } }
      }
      'desktop' { (New-Object -ComObject Shell.Application).MinimizeAll(); Answer $id @{ done = 'desktop' } }
      'status' {
        $os = Get-CimInstance Win32_OperatingSystem
        $cpu = (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average
        $bat = Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1
        $disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:'"
        Answer $id @{
          cpu = [int]$cpu
          memUsedGb = [Math]::Round(($os.TotalVisibleMemorySize - $os.FreePhysicalMemory) / 1MB, 1)
          memTotalGb = [Math]::Round($os.TotalVisibleMemorySize / 1MB, 1)
          battery = if ($bat) { [int]$bat.EstimatedChargeRemaining } else { $null }
          charging = if ($bat) { $bat.BatteryStatus -eq 2 } else { $null }
          diskFreeGb = [Math]::Round($disk.FreeSpace / 1GB)
          diskTotalGb = [Math]::Round($disk.Size / 1GB)
          uptimeHours = [Math]::Round(((Get-Date) - $os.LastBootUpTime).TotalHours, 1)
        }
      }
      default { Answer $id @{ error = "unknown command $cmd" } }
    }
  } catch { Answer $id @{ error = $_.Exception.Message } }
}
