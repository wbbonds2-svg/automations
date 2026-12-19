# Jarvis Spotify sign-in helper (Windows). Waits on http://127.0.0.1:8888 for Spotify to send the browser
# back after Lucas approves Jarvis, shows a "connected" page, and prints the request line for the Jarvis app.
# A plain TCP listener is used because it needs no admin rights. Gives up after 5 minutes.
$l = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Parse('127.0.0.1'), 8888)
$l.Start()
$task = $l.AcceptTcpClientAsync()
if (-not $task.Wait(300000)) { $l.Stop(); [Console]::Out.WriteLine('TIMEOUT'); exit }
$c = $task.Result
$s = $c.GetStream()
$r = New-Object System.IO.StreamReader($s)
$line = $r.ReadLine()
$html = '<html><body style="font-family:sans-serif;background:#0b080e;color:#eee;padding:40px"><h2>Jarvis is connected to Spotify.</h2><p>You can close this tab and go back to Jarvis.</p></body></html>'
$n = [System.Text.Encoding]::UTF8.GetByteCount($html)
$resp = "HTTP/1.1 200 OK`r`nContent-Type: text/html; charset=utf-8`r`nContent-Length: $n`r`nConnection: close`r`n`r`n$html"
$b = [System.Text.Encoding]::UTF8.GetBytes($resp)
$s.Write($b, 0, $b.Length); $s.Flush(); $c.Close(); $l.Stop()
[Console]::Out.WriteLine('LINE:' + $line)
