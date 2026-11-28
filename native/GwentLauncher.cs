using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Text;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("GWENT Official Card Pool Offline")]
[assembly: AssemblyDescription("Offline official card-pool launcher")]
[assembly: AssemblyProduct("GWENT Official Card Pool Offline")]
[assembly: AssemblyVersion("4.0.0.0")]
[assembly: AssemblyFileVersion("4.0.0.0")]

internal static class GwentLauncher
{
    private const string Caption = "巫师之昆特牌 · 官方卡池离线版";

    [STAThread]
    private static int Main(string[] args)
    {
        bool checkOnly = args.Length == 1 && args[0] == "--check";
        string root = AppDomain.CurrentDomain.BaseDirectory;
        string index = Path.Combine(root, "index.html");
        string profile = Path.Combine(root, "userdata", "browser-profile");
        try
        {
            if (!File.Exists(index))
                throw new InvalidOperationException("找不到 index.html。请保留完整游戏文件夹，不要单独移动 Gwent.exe。");

            string browser = FindBrowser();
            if (browser == null)
                throw new InvalidOperationException("需要 Microsoft Edge 或 Google Chrome。安装其中一个浏览器后再运行；不需要安装《巫师3》。");

            Directory.CreateDirectory(profile);
            string localUrl = new Uri(index).AbsoluteUri;
            string arguments = BuildArguments(localUrl, profile);
            if (checkOnly)
            {
                string check = "status=ready\r\n" +
                    "browser=" + browser + "\r\n" +
                    "working_directory=" + root + "\r\n" +
                    "local_url=" + localUrl + "\r\n" +
                    "profile=" + profile + "\r\n" +
                    "arguments=" + arguments + "\r\n" +
                    "requires_witcher3=false\r\n" +
                    "starts_server=false\r\n";
                File.WriteAllText(Path.Combine(root, "userdata", "launcher-check.txt"), check, new UTF8Encoding(false));
                return 0;
            }

            ProcessStartInfo start = new ProcessStartInfo();
            start.FileName = browser;
            start.Arguments = arguments;
            start.WorkingDirectory = root;
            start.UseShellExecute = false;
            Process.Start(start);
            return 0;
        }
        catch (Exception ex)
        {
            if (checkOnly)
            {
                try
                {
                    Directory.CreateDirectory(Path.Combine(root, "userdata"));
                    File.WriteAllText(Path.Combine(root, "userdata", "launcher-check.txt"),
                        "status=error\r\nmessage=" + ex.Message + "\r\n", new UTF8Encoding(false));
                }
                catch { }
            }
            else
            {
                MessageBox.Show(ex.Message, Caption, MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            return 1;
        }
    }

    private static string BuildArguments(string localUrl, string profile)
    {
        string[] values = new string[] {
            "--app=" + localUrl,
            "--user-data-dir=" + profile,
            "--window-size=1440,960",
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-background-networking",
            "--disable-component-update",
            "--disable-sync",
            "--disable-extensions",
            "--disable-default-apps",
            "--no-pings",
            "--metrics-recording-only",
            "--disable-features=MediaRouter,OptimizationHints,msEdgeSidebarV2",
            "--host-resolver-rules=MAP * ~NOTFOUND"
        };
        StringBuilder arguments = new StringBuilder();
        foreach (string value in values)
        {
            if (arguments.Length > 0) arguments.Append(' ');
            arguments.Append(QuoteArgument(value));
        }
        return arguments.ToString();
    }

    // Windows CommandLineToArgvW escaping. All paths come from this process or the OS.
    private static string QuoteArgument(string value)
    {
        StringBuilder result = new StringBuilder("\"");
        int slashes = 0;
        foreach (char c in value)
        {
            if (c == '\\') { slashes++; continue; }
            if (c == '"')
            {
                result.Append('\\', slashes * 2 + 1);
                result.Append(c);
                slashes = 0;
                continue;
            }
            result.Append('\\', slashes);
            slashes = 0;
            result.Append(c);
        }
        result.Append('\\', slashes * 2);
        result.Append('"');
        return result.ToString();
    }

    private static string FindBrowser()
    {
        foreach (string exe in new string[] { "msedge.exe", "chrome.exe" })
        {
            foreach (string candidate in BrowserCandidates(exe))
                if (!String.IsNullOrWhiteSpace(candidate) && File.Exists(candidate))
                    return Path.GetFullPath(candidate);
        }
        return null;
    }

    private static IEnumerable<string> BrowserCandidates(string exe)
    {
        List<string> candidates = new List<string>();
        foreach (RegistryHive hive in new RegistryHive[] { RegistryHive.CurrentUser, RegistryHive.LocalMachine })
            foreach (RegistryView view in new RegistryView[] { RegistryView.Registry64, RegistryView.Registry32 })
            {
                try
                {
                    using (RegistryKey baseKey = RegistryKey.OpenBaseKey(hive, view))
                    using (RegistryKey key = baseKey.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + exe))
                    {
                        if (key != null)
                        {
                            string value = key.GetValue(null) as string;
                            if (value != null) candidates.Add(Environment.ExpandEnvironmentVariables(value).Trim('"'));
                        }
                    }
                }
                catch (System.Security.SecurityException) { }
                catch (UnauthorizedAccessException) { }
            }
        string suffix = exe == "msedge.exe" ? @"Microsoft\Edge\Application\msedge.exe" : @"Google\Chrome\Application\chrome.exe";
        foreach (Environment.SpecialFolder folder in new Environment.SpecialFolder[] {
            Environment.SpecialFolder.ProgramFilesX86, Environment.SpecialFolder.ProgramFiles, Environment.SpecialFolder.LocalApplicationData })
        {
            string basePath = Environment.GetFolderPath(folder);
            if (!String.IsNullOrEmpty(basePath)) candidates.Add(Path.Combine(basePath, suffix));
        }
        return candidates;
    }
}
