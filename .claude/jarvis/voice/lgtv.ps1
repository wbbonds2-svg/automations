# Jarvis: LG webOS TV helper. Turns the TV on over the network (Wake-on-LAN), pairs once (the TV shows a prompt),
# then launches apps such as Spotify, turns the TV off or shows a message on it. Everything stays on the home network.
# Usage (one command per run; prints STEP lines while working and one OK/ERR line at the end):
#   discover                          find LG TVs on the network
#   pair <ip>                         pair (accept the prompt on the TV); prints the key and the TV's MAC address
#   up <ip> <key> <mac> [app]         wake the TV if it's off, then open an app by name (e.g. spotify)
#   off <ip> <key>                    turn the TV off
#   toast <ip> <key> <base64 text>    show a message on the TV
# The registration message is the one LG's own remote app uses, as published in aiowebostv (Apache-2.0).
param([string]$cmd, [string]$a1, [string]$a2, [string]$a3, [string]$a4, [string]$a5)
$ErrorActionPreference = 'Stop'
if ($a3 -eq 'none') { $a3 = '' }; if ($a4 -eq 'none') { $a4 = '' }
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Security;
using System.Net.Sockets;
using System.Net.WebSockets;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

public class JarvisTv : IDisposable {
  ClientWebSocket ws;
  public string Url = "";
  static bool Trust(object s, X509Certificate c, X509Chain ch, SslPolicyErrors e) { return true; } // the TV's certificate is self-signed
  public static void Init() {
    ServicePointManager.ServerCertificateValidationCallback = Trust;
    try { ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12; } catch (Exception) { }
  }
  static void PerSocketTrust(ClientWebSocket w) {
    var p = w.Options.GetType().GetProperty("RemoteCertificateValidationCallback");
    if (p != null) p.SetValue(w.Options, new RemoteCertificateValidationCallback(Trust), null);
  }
  public bool Connect(string host, int timeoutMs) {
    foreach (string u in new string[] { "wss://" + host + ":3001", "ws://" + host + ":3000" }) {
      try {
        var w = new ClientWebSocket();
        PerSocketTrust(w);
        using (var cts = new CancellationTokenSource(timeoutMs)) { w.ConnectAsync(new Uri(u), cts.Token).Wait(); }
        if (w.State == WebSocketState.Open) { ws = w; Url = u; return true; }
      } catch (Exception) { }
    }
    return false;
  }
  public void Send(string json) {
    var b = Encoding.UTF8.GetBytes(json);
    ws.SendAsync(new ArraySegment<byte>(b), WebSocketMessageType.Text, true, CancellationToken.None).Wait();
  }
  public string Receive(int timeoutMs) {
    var buf = new byte[65536]; var sb = new StringBuilder();
    using (var cts = new CancellationTokenSource(timeoutMs)) {
      while (true) {
        WebSocketReceiveResult r;
        try { r = ws.ReceiveAsync(new ArraySegment<byte>(buf), cts.Token).Result; } catch (Exception) { return null; }
        if (r.MessageType == WebSocketMessageType.Close) return null;
        sb.Append(Encoding.UTF8.GetString(buf, 0, r.Count));
        if (r.EndOfMessage) return sb.ToString();
      }
    }
  }
  public void Dispose() { try { if (ws != null) ws.Abort(); } catch (Exception) { } }

  // Wake-on-LAN: the magic packet to every local network's broadcast address and to 255.255.255.255, three rounds
  public static int Wake(string mac) {
    string hex = Regex.Replace(mac ?? "", "[^0-9A-Fa-f]", "");
    if (hex.Length != 12) throw new ArgumentException("not a MAC address: " + mac);
    byte[] m = new byte[6]; for (int i = 0; i < 6; i++) m[i] = Convert.ToByte(hex.Substring(i * 2, 2), 16);
    byte[] p = new byte[102]; for (int i = 0; i < 6; i++) p[i] = 0xFF; for (int k = 0; k < 16; k++) Array.Copy(m, 0, p, 6 + k * 6, 6);
    var targets = new List<KeyValuePair<IPAddress, IPAddress>>();
    targets.Add(new KeyValuePair<IPAddress, IPAddress>(IPAddress.Any, IPAddress.Broadcast));
    foreach (var ni in NetworkInterface.GetAllNetworkInterfaces()) {
      if (ni.OperationalStatus != OperationalStatus.Up || ni.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
      foreach (var ua in ni.GetIPProperties().UnicastAddresses) {
        if (ua.Address.AddressFamily != AddressFamily.InterNetwork || ua.IPv4Mask == null) continue;
        byte[] ip = ua.Address.GetAddressBytes(), mask = ua.IPv4Mask.GetAddressBytes(), bc = new byte[4];
        for (int i = 0; i < 4; i++) bc[i] = (byte)(ip[i] | ~mask[i]);
        targets.Add(new KeyValuePair<IPAddress, IPAddress>(ua.Address, new IPAddress(bc)));
      }
    }
    int sent = 0;
    for (int round = 0; round < 3; round++) {
      foreach (var t in targets) {
        try {
          using (var u = new UdpClient(new IPEndPoint(t.Key, 0))) {
            u.EnableBroadcast = true;
            foreach (int port in new int[] { 9, 7 }) { u.Send(p, p.Length, new IPEndPoint(t.Value, port)); sent++; }
          }
        } catch (Exception) { }
      }
      Thread.Sleep(120);
    }
    return sent;
  }

  // SSDP: ask the network for LG second-screen services; answers come from the TVs
  public static string Discover(int ms) {
    var found = new List<string>();
    string req = "M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\nST: urn:lge-com:service:webos-second-screen:1\r\n\r\n";
    var b = Encoding.ASCII.GetBytes(req);
    using (var u = new UdpClient(0)) {
      u.Client.ReceiveTimeout = 400;
      var to = new IPEndPoint(IPAddress.Parse("239.255.255.250"), 1900);
      u.Send(b, b.Length, to); Thread.Sleep(100); u.Send(b, b.Length, to);
      DateTime until = DateTime.UtcNow.AddMilliseconds(ms);
      while (DateTime.UtcNow < until) {
        try {
          IPEndPoint from = null; byte[] data = u.Receive(ref from); string s = Encoding.ASCII.GetString(data);
          if (s.IndexOf("webos-second-screen", StringComparison.OrdinalIgnoreCase) >= 0) { string ip = from.Address.ToString(); if (!found.Contains(ip)) found.Add(ip); }
        } catch (SocketException) { }
      }
    }
    return string.Join(",", found.ToArray());
  }
}
'@

$REG_SIGNED = @'
{"type":"register","id":"register_0","payload":{"forcePairing":false,"manifest":{"appVersion":"1.1","manifestVersion":1,"permissions":["LAUNCH","LAUNCH_WEBAPP","APP_TO_APP","CLOSE","TEST_OPEN","TEST_PROTECTED","CONTROL_AUDIO","CONTROL_DISPLAY","CONTROL_INPUT_JOYSTICK","CONTROL_INPUT_MEDIA_RECORDING","CONTROL_INPUT_MEDIA_PLAYBACK","CONTROL_INPUT_TV","CONTROL_POWER","CONTROL_TV_SCREEN","READ_APP_STATUS","READ_CURRENT_CHANNEL","READ_INPUT_DEVICE_LIST","READ_NETWORK_STATE","READ_RUNNING_APPS","READ_TV_CHANNEL_LIST","WRITE_NOTIFICATION_TOAST","READ_POWER_STATE","READ_COUNTRY_INFO","CONTROL_INPUT_TEXT","CONTROL_MOUSE_AND_KEYBOARD","READ_INSTALLED_APPS","READ_SETTINGS"],"signatures":[{"signature":"eyJhbGdvcml0aG0iOiJSU0EtU0hBMjU2Iiwia2V5SWQiOiJ0ZXN0LXNpZ25pbmctY2VydCIsInNpZ25hdHVyZVZlcnNpb24iOjF9.hrVRgjCwXVvE2OOSpDZ58hR+59aFNwYDyjQgKk3auukd7pcegmE2CzPCa0bJ0ZsRAcKkCTJrWo5iDzNhMBWRyaMOv5zWSrthlf7G128qvIlpMT0YNY+n/FaOHE73uLrS/g7swl3/qH/BGFG2Hu4RlL48eb3lLKqTt2xKHdCs6Cd4RMfJPYnzgvI4BNrFUKsjkcu+WD4OO2A27Pq1n50cMchmcaXadJhGrOqH5YmHdOCj5NSHzJYrsW0HPlpuAx/ECMeIZYDh6RMqaFM2DXzdKX9NmmyqzJ3o/0lkk/N97gfVRLW5hA29yeAwaCViZNCP8iC9aO0q9fQojoa7NQnAtw==","signatureVersion":1}],"signed":{"appId":"com.lge.test","created":"20140509","localizedAppNames":{"":"LG Remote App","ko-KR":"\ub9ac\ubaa8\ucee8 \uc571","zxx-XX":"\u041b\u0413 R\u044d\u043cot\u044d A\u041f\u041f"},"localizedVendorNames":{"":"LG Electronics"},"permissions":["TEST_SECURE","CONTROL_INPUT_TEXT","CONTROL_MOUSE_AND_KEYBOARD","READ_INSTALLED_APPS","READ_LGE_SDX","READ_NOTIFICATIONS","SEARCH","WRITE_SETTINGS","WRITE_NOTIFICATION_ALERT","CONTROL_POWER","READ_CURRENT_CHANNEL","READ_RUNNING_APPS","READ_UPDATE_INFO","UPDATE_FROM_REMOTE_APP","READ_LGE_TV_INPUT_EVENTS","READ_TV_CURRENT_TIME"],"serial":"2f930e2d2cfe083771f68e4fe7bb07","vendorId":"com.lge"}},"pairingType":"PROMPT","client-key":"CLIENTKEY"}}
'@
$REG_UNSIGNED = @'
{"type":"register","id":"register_0","payload":{"forcePairing":false,"manifest":{"appVersion":"1.1","manifestVersion":1,"permissions":["APP_TO_APP","CLOSE","CONTROL_AUDIO","CONTROL_DISPLAY","CONTROL_INPUT_JOYSTICK","CONTROL_INPUT_MEDIA_PLAYBACK","CONTROL_INPUT_MEDIA_RECORDING","CONTROL_INPUT_TEXT","CONTROL_INPUT_TV","CONTROL_MOUSE_AND_KEYBOARD","CONTROL_POWER","CONTROL_TV_SCREEN","LAUNCH","LAUNCH_WEBAPP","READ_APP_STATUS","READ_COUNTRY_INFO","READ_CURRENT_CHANNEL","READ_INPUT_DEVICE_LIST","READ_INSTALLED_APPS","READ_LGE_SDX","READ_LGE_TV_INPUT_EVENTS","READ_NETWORK_STATE","READ_NOTIFICATIONS","READ_POWER_STATE","READ_RUNNING_APPS","READ_SETTINGS","READ_TV_CHANNEL_LIST","READ_TV_CURRENT_TIME","READ_UPDATE_INFO","SEARCH","TEST_OPEN","TEST_PROTECTED","TEST_SECURE","UPDATE_FROM_REMOTE_APP","WRITE_NOTIFICATION_ALERT","WRITE_NOTIFICATION_TOAST","WRITE_SETTINGS"]},"pairingType":"PROMPT","client-key":"CLIENTKEY"}}
'@

function Out-Line($s) { [Console]::Out.WriteLine($s); [Console]::Out.Flush() }
function Step($s) { Out-Line ("STEP " + $s) }
function Done($obj) { Out-Line ("OK " + ($obj | ConvertTo-Json -Compress -Depth 5)); exit 0 }
function Fail($msg) { Out-Line ("ERR " + $msg); exit 1 }

$script:n = 0
function Next-Msg($tv, $id, $ms) {
  $until = (Get-Date).AddMilliseconds($ms)
  while ((Get-Date) -lt $until) {
    $left = [int][Math]::Max(200, ($until - (Get-Date)).TotalMilliseconds)
    $raw = $tv.Receive($left); if ($null -eq $raw) { return $null }
    $m = $raw | ConvertFrom-Json
    if ("$($m.id)" -eq "$id") { return $m }
  }
  return $null
}
function Request($tv, $uri, $payload) {
  $script:n++; $id = "jarvis_$($script:n)"
  if ($null -eq $payload) { $payload = @{} }
  $tv.Send((@{ id = $id; type = 'request'; uri = "ssap://$uri"; payload = $payload } | ConvertTo-Json -Compress -Depth 6))
  return Next-Msg $tv $id 8000
}
function Register($tv, $key, $promptMs) {
  $k = if ($key) { $key } else { '' }
  $tv.Send($REG_SIGNED.Trim().Replace('CLIENTKEY', $k))
  $r = Next-Msg $tv 'register_0' 10000
  if ($r -and $r.type -eq 'error') { Step 'retrying with the unsigned manifest'; $tv.Send($REG_UNSIGNED.Trim().Replace('CLIENTKEY', $k)); $r = Next-Msg $tv 'register_0' 10000 }
  if ($r -and $r.type -eq 'response' -and $r.payload.pairingType -eq 'PROMPT') { Step 'prompt'; $r = Next-Msg $tv 'register_0' $promptMs }
  if ($null -eq $r) { throw 'the TV did not answer (no reply to the pairing request)' }
  if ($r.type -eq 'registered') { $nk = $r.payload.'client-key'; if ($nk) { return $nk } elseif ($key) { return $key } }
  $why = if ($r.error) { $r.error } else { $r.type }
  throw "the TV refused: $why"
}
function Open-Tv($ip, $timeoutMs) { $tv = New-Object JarvisTv; if ($tv.Connect($ip, $timeoutMs)) { return $tv } $tv.Dispose(); return $null }

[JarvisTv]::Init()
try {
  switch ($cmd) {
    'discover' { $ips = [JarvisTv]::Discover(3000); Done @{ tvs = @(if ($ips) { $ips -split ',' } else { @() }) } }
    'pair' {
      $tv = Open-Tv $a1 5000; if (-not $tv) { Fail "couldn't reach a TV at $a1 (is it on?)" }
      Step 'connected'
      $key = Register $tv '' 60000
      $mac = ''; $ci = Request $tv 'com.webos.service.connectionmanager/getinfo' $null
      if ($ci -and $ci.payload) { foreach ($nic in 'wiredInfo', 'wifiInfo') { $i = $ci.payload.$nic; if ($i -and $i.macAddress -and -not $mac) { $mac = $i.macAddress } } }
      $model = ''; $si = Request $tv 'system/getSystemInfo' $null; if ($si -and $si.payload) { $model = $si.payload.modelName }
      [void](Request $tv 'system.notifications/createToast' @{ message = 'Jarvis is connected to this TV.' })
      $tv.Dispose(); Done @{ ip = $a1; key = $key; mac = $mac; model = $model }
    }
    'up' {
      $woke = $false; $tv = Open-Tv $a1 2500
      if (-not $tv) {
        if (-not $a3) { Fail 'the TV is off and its network address for waking is unknown' }
        Step 'waking'; [void][JarvisTv]::Wake($a3); $woke = $true
        $until = (Get-Date).AddSeconds(40)
        while (-not $tv -and (Get-Date) -lt $until) { Start-Sleep -Milliseconds 1500; $tv = Open-Tv $a1 2500; if (-not $tv -and ((Get-Date).Second % 6 -lt 2)) { [void][JarvisTv]::Wake($a3) } }
        if (-not $tv) { Fail "the TV didn't turn on. Check Settings > General > Devices > TV Management or Mobile TV On > Turn on via Wi-Fi on the TV" }
      }
      Step 'connected'
      $key = $null; $deadline = (Get-Date).AddSeconds(20)
      while (-not $key) {
        try { $key = Register $tv $a2 15000 } catch { if ((Get-Date) -gt $deadline) { throw } Start-Sleep -Milliseconds 1500; $tv.Dispose(); $tv = Open-Tv $a1 3000; if (-not $tv) { Fail 'lost the TV while it was starting' } }
      }
      $launched = $null
      if ($a4) {
        $lp = Request $tv 'com.webos.applicationManager/listLaunchPoints' $null
        $apps = @(); if ($lp -and $lp.payload -and $lp.payload.launchPoints) { $apps = @($lp.payload.launchPoints) }
        $want = $a4.ToLower()
        $app = $apps | Where-Object { "$($_.title)".ToLower() -eq $want } | Select-Object -First 1
        if (-not $app) { $app = $apps | Where-Object { "$($_.title)".ToLower().Contains($want) -or "$($_.id)".ToLower().Contains($want) } | Select-Object -First 1 }
        if (-not $app) { Fail "no app called $a4 on the TV" }
        Step "opening $($app.title)"
        # $a5: a YouTube video id to start (YouTube app only)
        $launch = @{ id = $app.id }
        if ($a5 -and $a5 -match '^[A-Za-z0-9_-]{11}$') { $launch.contentId = $a5; $launch.params = @{ contentTarget = "https://www.youtube.com/tv?v=$a5" } }
        $r = Request $tv 'system.launcher/launch' $launch
        if (-not $r -or $r.type -eq 'error') { Fail "the TV wouldn't open $($app.title)" }
        $launched = $app.title
      }
      $tv.Dispose(); Done @{ woke = $woke; launched = $launched; key = $key }
    }
    'off' { $tv = Open-Tv $a1 3000; if (-not $tv) { Done @{ off = $true; already = $true } } [void](Register $tv $a2 8000); [void](Request $tv 'system/turnOff' $null); $tv.Dispose(); Done @{ off = $true } }
    'toast' { $tv = Open-Tv $a1 3000; if (-not $tv) { Fail 'the TV is off' } [void](Register $tv $a2 8000); $msg = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($a3)); [void](Request $tv 'system.notifications/createToast' @{ message = $msg }); $tv.Dispose(); Done @{ shown = $true } }
    default { Fail "unknown command $cmd" }
  }
} catch { Fail $_.Exception.Message }
