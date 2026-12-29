using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.WebSockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

// Sayfayı görünmez bir Edge'de açar, sahne.js'i ekler ve kareleri çeker.
//   Cekim bilgi  html sahne satirlar.json calisma port                  -> zaman.json, A.pcm, B.pcm
//   Cekim kare   html sahne satirlar.json calisma port 1.5,4,...        -> kare-<saniye>.jpg
//   Cekim video  html sahne satirlar.json calisma port ilk son cikti    -> [ilk, son) kareleri, mp4
static class Cekim
{
    static ClientWebSocket ws;
    static int id;
    static readonly byte[] buf = new byte[1 << 20];
    static readonly CancellationToken no = CancellationToken.None;

    static int Main(string[] a)
    {
        string mode = a[0], work = a[4]; int port = int.Parse(a[5]);
        string profile = Path.Combine(work, "edge-" + port);
        Process edge = Process.Start(new ProcessStartInfo(@"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
            "--headless=new --mute-audio --hide-scrollbars --no-first-run --disable-sync --disable-features=msImplicitSignin --allow-file-access-from-files" +
            " --force-device-scale-factor=1 --window-size=1920,1080 --remote-debugging-port=" + port + " --user-data-dir=\"" + profile + "\" \"" + new Uri(a[1]).AbsoluteUri + "\"") { UseShellExecute = false });
        try
        {
            Connect(port);
            Send("Emulation.setDeviceMetricsOverride", "{\"width\":1920,\"height\":1080,\"deviceScaleFactor\":1,\"mobile\":false}");
            for (int i = 0; i < 40 && Js("typeof kTune") != "object"; i++) Thread.Sleep(150);
            Js(File.ReadAllText(a[2], Encoding.UTF8) + ";1");
            string info = Js("DIR.init(" + File.ReadAllText(a[3], Encoding.UTF8) + ")");
            if (mode == "bilgi")
            {
                File.WriteAllText(Path.Combine(work, "zaman.json"), info);
                foreach (string n in new[] { "A", "B" }) File.WriteAllBytes(Path.Combine(work, n + ".pcm"), Convert.FromBase64String(Js("DIR.wav('" + n + "')")));
            }
            else if (mode == "kare")
            {
                foreach (string s in a[6].Split(','))
                {
                    Js("DIR.step(" + (int)Math.Round(double.Parse(s, System.Globalization.CultureInfo.InvariantCulture) * 30) + ")");
                    File.WriteAllBytes(Path.Combine(work, "kare-" + s + ".jpg"), Shot(85));
                }
            }
            else
            {
                int from = int.Parse(a[6]), to = int.Parse(a[7]);
                Process ff = Process.Start(new ProcessStartInfo("ffmpeg", "-y -loglevel error -f image2pipe -framerate 30 -c:v mjpeg -i - -an" +
                    " -vf scale=out_color_matrix=bt709:out_range=tv,format=yuv420p -c:v libx264 -preset medium -crf 18 -g 60 -threads 4" +
                    " -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \"" + a[8] + "\"")
                    { UseShellExecute = false, RedirectStandardInput = true });
                if (from > 0) Js("DIR.step(" + (from - 1) + ")");
                for (int i = from; i < to; i++)
                {
                    Js("DIR.step(" + i + ")");
                    byte[] j = Shot(94);
                    ff.StandardInput.BaseStream.Write(j, 0, j.Length);
                }
                ff.StandardInput.BaseStream.Close();
                ff.WaitForExit();
                if (ff.ExitCode != 0) throw new Exception("ffmpeg " + ff.ExitCode);
            }
            return 0;
        }
        catch (Exception e) { Console.WriteLine("HATA: " + e.GetBaseException().Message); return 1; }
        finally
        {
            try { Send("Browser.close", "{}"); } catch (Exception) { }
            if (!edge.WaitForExit(5000)) try { edge.Kill(); } catch (Exception) { }
            for (int i = 0; i < 10; i++) try { Directory.Delete(profile, true); break; } catch (Exception) { Thread.Sleep(300); }
        }
    }

    static void Connect(int port)
    {
        for (int i = 0; ; i++)
        {
            try
            {
                string j; using (var w = new WebClient()) j = w.DownloadString("http://127.0.0.1:" + port + "/json");
                Match m = Regex.Match(j, "\"type\": \"page\",\\s*\"url\": \"file:[^\"]*\",\\s*\"webSocketDebuggerUrl\": \"([^\"]+)\"");
                if (m.Success) { ws = new ClientWebSocket(); ws.ConnectAsync(new Uri(m.Groups[1].Value), no).Wait(); return; }
            }
            catch (WebException) { }
            if (i > 60) throw new Exception("Edge'e bağlanılamadı");
            Thread.Sleep(250);
        }
    }

    static string Send(string method, string args)
    {
        int n = ++id;
        ws.SendAsync(new ArraySegment<byte>(Encoding.UTF8.GetBytes("{\"id\":" + n + ",\"method\":\"" + method + "\",\"params\":" + args + "}")), WebSocketMessageType.Text, true, no).Wait();
        while (true)
        {
            var ms = new MemoryStream(); WebSocketReceiveResult r;
            do { r = ws.ReceiveAsync(new ArraySegment<byte>(buf), no).Result; ms.Write(buf, 0, r.Count); } while (!r.EndOfMessage);
            string s = Encoding.UTF8.GetString(ms.GetBuffer(), 0, (int)ms.Length);
            if (!s.StartsWith("{\"id\":" + n + ",")) continue;
            if (s.StartsWith("{\"id\":" + n + ",\"error\"")) throw new Exception(s);
            return s;
        }
    }

    static byte[] Shot(int quality)
    {
        string s = Send("Page.captureScreenshot", "{\"format\":\"jpeg\",\"quality\":" + quality + ",\"optimizeForSpeed\":true}");
        int i = s.IndexOf("\"data\":\"") + 8;
        return Convert.FromBase64String(s.Substring(i, s.IndexOf('"', i) - i));
    }

    static string Js(string code)
    {
        var q = new StringBuilder("\"");
        foreach (char c in code)
            if (c == '"' || c == '\\') q.Append('\\').Append(c);
            else if (c < 32 || c > 126) q.Append("\\u").Append(((int)c).ToString("x4"));
            else q.Append(c);
        string s = Send("Runtime.evaluate", "{\"awaitPromise\":true,\"returnByValue\":true,\"expression\":" + q.Append('"') + "}");
        if (s.Contains("\"exceptionDetails\"")) throw new Exception(s.Length > 900 ? s.Substring(0, 900) : s);
        Match m = Regex.Match(s, "\"value\":(\"((?:[^\"\\\\]|\\\\.)*)\"|[^}\"]+)", RegexOptions.Singleline);
        return m.Groups[2].Success ? Regex.Unescape(m.Groups[2].Value) : m.Groups[1].Value;
    }
}
