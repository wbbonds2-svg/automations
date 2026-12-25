# Jarvis mic helper (Windows). The Claude app won't give its installed apps the microphone, so the
# Jarvis app runs this to record the default mic itself: 16 kHz, mono, 16-bit, written to stdout as
# one base64 line every 100 ms ("A:<base64>"). Jarvis's on-device speech engine does the listening.
$src = @"
using System;
using System.Runtime.InteropServices;
using System.Threading;
public static class JarvisMic {
  [StructLayout(LayoutKind.Sequential)] public struct WAVEFORMATEX { public ushort wFormatTag; public ushort nChannels; public uint nSamplesPerSec; public uint nAvgBytesPerSec; public ushort nBlockAlign; public ushort wBitsPerSample; public ushort cbSize; }
  [StructLayout(LayoutKind.Sequential)] public struct WAVEHDR { public IntPtr lpData; public uint dwBufferLength; public uint dwBytesRecorded; public IntPtr dwUser; public uint dwFlags; public uint dwLoops; public IntPtr lpNext; public IntPtr reserved; }
  [DllImport("winmm.dll")] static extern int waveInOpen(out IntPtr h, int dev, ref WAVEFORMATEX f, IntPtr cb, IntPtr inst, int flags);
  [DllImport("winmm.dll")] static extern int waveInPrepareHeader(IntPtr h, IntPtr hdr, int size);
  [DllImport("winmm.dll")] static extern int waveInUnprepareHeader(IntPtr h, IntPtr hdr, int size);
  [DllImport("winmm.dll")] static extern int waveInAddBuffer(IntPtr h, IntPtr hdr, int size);
  [DllImport("winmm.dll")] static extern int waveInStart(IntPtr h);
  public static void Run() {
    WAVEFORMATEX f = new WAVEFORMATEX();
    f.wFormatTag = 1; f.nChannels = 1; f.nSamplesPerSec = 16000; f.wBitsPerSample = 16; f.nBlockAlign = 2; f.nAvgBytesPerSec = 32000; f.cbSize = 0;
    IntPtr h;
    int r = waveInOpen(out h, -1, ref f, IntPtr.Zero, IntPtr.Zero, 0);
    if (r != 0) { Console.Error.WriteLine("waveInOpen failed: " + r); return; }
    const int N = 6, BYTES = 3200;
    int hs = Marshal.SizeOf(typeof(WAVEHDR));
    IntPtr[] hdrs = new IntPtr[N];
    for (int i = 0; i < N; i++) {
      WAVEHDR w = new WAVEHDR();
      w.lpData = Marshal.AllocHGlobal(BYTES); w.dwBufferLength = BYTES;
      hdrs[i] = Marshal.AllocHGlobal(hs); Marshal.StructureToPtr(w, hdrs[i], false);
      waveInPrepareHeader(h, hdrs[i], hs); waveInAddBuffer(h, hdrs[i], hs);
    }
    r = waveInStart(h);
    if (r != 0) { Console.Error.WriteLine("waveInStart failed: " + r); return; }
    Console.Out.WriteLine("READY"); Console.Out.Flush();
    byte[] tmp = new byte[BYTES];
    int k = 0;
    while (true) {
      WAVEHDR w = (WAVEHDR)Marshal.PtrToStructure(hdrs[k], typeof(WAVEHDR));
      if ((w.dwFlags & 1) != 0) {
        int n = (int)w.dwBytesRecorded;
        if (n > 0) { Marshal.Copy(w.lpData, tmp, 0, n); Console.Out.WriteLine("A:" + Convert.ToBase64String(tmp, 0, n)); Console.Out.Flush(); }
        waveInUnprepareHeader(h, hdrs[k], hs);
        w.dwFlags = 0; w.dwBytesRecorded = 0; Marshal.StructureToPtr(w, hdrs[k], false);
        waveInPrepareHeader(h, hdrs[k], hs); waveInAddBuffer(h, hdrs[k], hs);
        k = (k + 1) % N;
      } else Thread.Sleep(5);
    }
  }
}
"@
Add-Type -TypeDefinition $src -Language CSharp
[JarvisMic]::Run()
