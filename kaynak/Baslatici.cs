using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Threading;
using System.Text;
using System.Windows.Forms;
using Microsoft.Win32;
using Windows.Foundation;
using Windows.Globalization;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;
using Windows.Storage.Streams;

[assembly: AssemblyTitle("TATEKS")]
[assembly: AssemblyProduct("TATEKS")]
[assembly: AssemblyDescription("QO-100 dar bant için şelale ressamı")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

// Gömülü sayfayı yalnızca bu bilgisayara açık bir adresten sunar ve
// Edge'i (yoksa Chrome'u) adres çubuğu olmayan ayrı bir pencerede açar.
static class Baslatici
{
    const int FirstPort = 47113, PortCount = 10;

    [STAThread]
    static void Main()
    {
        try { Run(); }
        catch (Exception e) { Fail("Program açılamadı.\n\n" + e.Message); }
    }

    static void Run()
    {
        string browser = Find("msedge.exe", @"Microsoft\Edge\Application\msedge.exe")
                      ?? Find("chrome.exe", @"Google\Chrome\Application\chrome.exe");
        if (browser == null)
        {
            Fail("Microsoft Edge veya Google Chrome bulunamadı. İkisinden birini kurup yeniden deneyin.");
            return;
        }

        string home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "TATEKS");
        string profile = Path.Combine(home, "profil"), portFile = Path.Combine(home, "port.txt");
        Directory.CreateDirectory(profile);

        bool first;
        using (var one = new Mutex(true, @"Local\TATEKS", out first))
        {
            if (!first)                       // zaten açık: aynı adrese ikinci pencere
            {
                int p;
                if (File.Exists(portFile) && int.TryParse(File.ReadAllText(portFile), out p)) Open(browser, profile, p);
                return;
            }

            int port;
            HttpListener server = Listen(out port);
            File.WriteAllText(portFile, port.ToString());
            byte[] page = Page();
            var t = new Thread(() => Serve(server, page));
            t.IsBackground = true;
            t.Start();

            using (Process w = Open(browser, profile, port))
                if (w != null) w.WaitForExit();
            while (InUse(Path.Combine(profile, "lockfile"))) Thread.Sleep(700);

            server.Close();
            GC.KeepAlive(one);
        }
    }

    static HttpListener Listen(out int port)
    {
        for (port = FirstPort; ; port++)
        {
            var s = new HttpListener();
            s.Prefixes.Add("http://localhost:" + port + "/");
            try { s.Start(); return s; }
            catch (HttpListenerException) { s.Close(); if (port >= FirstPort + PortCount - 1) throw; }
        }
    }

    static void Serve(HttpListener server, byte[] page)
    {
        while (true)
        {
            HttpListenerContext c;
            try { c = server.GetContext(); }
            catch (Exception) { return; }     // sunucu kapandı
            try
            {
                HttpListenerResponse r = c.Response;
                if (c.Request.HttpMethod == "GET" && c.Request.Url.AbsolutePath == "/")
                {
                    r.ContentType = "text/html; charset=utf-8";
                    r.Headers["Cache-Control"] = "no-store";
                    r.ContentLength64 = page.Length;
                    r.OutputStream.Write(page, 0, page.Length);
                }
                else if (c.Request.HttpMethod == "POST" && c.Request.Url.AbsolutePath == "/oku")
                {
                    // yalnızca programın kendi sayfası sorabilir
                    if (c.Request.Headers["Origin"] != "http://localhost:" + c.Request.Url.Port) r.StatusCode = 403;
                    else if (c.Request.ContentLength64 < 1 || c.Request.ContentLength64 > 8000000) r.StatusCode = 413;
                    else
                    {
                        byte[] text = null;
                        try { using (var m = new MemoryStream()) { c.Request.InputStream.CopyTo(m); text = Encoding.UTF8.GetBytes(Read(m.ToArray())); } }
                        catch (Exception) { r.StatusCode = 501; }
                        if (text != null)
                        {
                            r.ContentType = "text/plain; charset=utf-8";
                            r.ContentLength64 = text.Length;
                            r.OutputStream.Write(text, 0, text.Length);
                        }
                    }
                }
                else r.StatusCode = 404;
                r.Close();
            }
            catch (Exception) { }             // pencere yanıt bitmeden kapandı
        }
    }

    // Resimdeki yazıyı Windows'un kendi tanıma motoruyla okur; internete bir şey gitmez.
    [MethodImpl(MethodImplOptions.NoInlining)]
    static string Read(byte[] png)
    {
        var tr = new Language("tr");
        OcrEngine engine = OcrEngine.IsLanguageSupported(tr) ? OcrEngine.TryCreateFromLanguage(tr) : OcrEngine.TryCreateFromUserProfileLanguages();
        if (engine == null) throw new NotSupportedException();
        using (var s = new InMemoryRandomAccessStream())
        {
            var w = new DataWriter(s);
            w.WriteBytes(png);
            Done(w.StoreAsync());
            w.DetachStream();
            s.Seek(0);
            BitmapDecoder d = Done(BitmapDecoder.CreateAsync(s));
            using (SoftwareBitmap b = Done(d.GetSoftwareBitmapAsync()))
                return string.Join(" ", Done(engine.RecognizeAsync(b)).Lines.Select(l => l.Text));
        }
    }

    static T Done<T>(IAsyncOperation<T> o)
    {
        while (o.Status == AsyncStatus.Started) Thread.Sleep(4);
        return o.GetResults();
    }

    static Process Open(string browser, string profile, int port)
    {
        return Process.Start(new ProcessStartInfo(browser,
            "--app=http://localhost:" + port + "/ --user-data-dir=\"" + profile + "\"" +
            " --window-size=1380,1000 --no-first-run --no-default-browser-check --disable-background-mode" +
            // Edge, Windows'taki Microsoft hesabını bu profile kendiliğinden bağlamasın.
            " --disable-sync --disable-features=msImplicitSignin")
            { UseShellExecute = false });
    }

    static bool InUse(string file)
    {
        if (!File.Exists(file)) return false;
        try { using (File.Open(file, FileMode.Open, FileAccess.ReadWrite, FileShare.None)) return false; }
        catch (FileNotFoundException) { return false; }
        catch (IOException) { return true; }
        catch (UnauthorizedAccessException) { return true; }
    }

    static byte[] Page()
    {
        using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("sayfa.html"))
        using (var m = new MemoryStream()) { s.CopyTo(m); return m.ToArray(); }
    }

    static string Find(string exe, string tail)
    {
        foreach (RegistryKey root in new[] { Registry.CurrentUser, Registry.LocalMachine })
            using (RegistryKey k = root.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + exe))
            {
                string p = k == null ? null : k.GetValue("") as string;
                if (p != null && File.Exists(p = p.Trim('"'))) return p;
            }
        foreach (string v in new[] { "ProgramFiles(x86)", "ProgramFiles", "LocalAppData" })
        {
            string d = Environment.GetEnvironmentVariable(v);
            if (d != null && File.Exists(Path.Combine(d, tail))) return Path.Combine(d, tail);
        }
        return null;
    }

    static void Fail(string text)
    {
        MessageBox.Show(text, "TATEKS", MessageBoxButtons.OK, MessageBoxIcon.Error);
    }
}
