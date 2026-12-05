using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;

internal static class WindowsLauncher
{
    private static string FindGame(string folder)
    {
        using (var payload = Assembly.GetExecutingAssembly().GetManifestResourceStream("Patrol.Game")) {
            if (payload == null) return Path.Combine(folder, "Game", "Patrol.exe");
            var cache = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Patrol", "Game", Assembly.GetExecutingAssembly().ManifestModule.ModuleVersionId.ToString("N"));
            var executable = Path.Combine(cache, "Patrol.exe");
            using (var mutex = new Mutex(false, "Local\\PatrolRelease" + Path.GetFileName(cache))) {
                try { mutex.WaitOne(); }
                catch (AbandonedMutexException) { }
                try {
                    if (!File.Exists(executable)) {
                        Directory.CreateDirectory(Path.GetDirectoryName(cache));
                        var staging = cache + "-" + Guid.NewGuid().ToString("N");
                        try {
                            using (var game = new ZipArchive(payload, ZipArchiveMode.Read))
                                game.ExtractToDirectory(staging);
                            Directory.Move(staging, cache);
                        } finally {
                            if (Directory.Exists(staging)) Directory.Delete(staging, true);
                        }
                    }
                } finally { mutex.ReleaseMutex(); }
            }
            return executable;
        }
    }

    private static string FindRuntime(string folder, string[] args)
    {
        if (args.Length == 2 && args[0] == "--clay-runtime")
            return Path.GetFullPath(args[1]);
        return Path.GetFullPath(Path.Combine(folder, "..", "ClayRuntime", "clay.exe"));
    }

    [STAThread]
    private static int Main(string[] args)
    {
        var root = AppDomain.CurrentDomain.BaseDirectory;
        try {
            var package = Path.Combine(root, "Patrol.claypkg");
            bool split = File.Exists(package);
            var game = split ? FindRuntime(root, args) : FindGame(root);
            if (!File.Exists(game))
                throw new FileNotFoundException(split
                    ? "Place the extracted Clay runtime folder beside the Patrol folder, or launch Patrol with --clay-runtime and the path to clay.exe."
                    : "Extract the entire Patrol ZIP, then open Patrol.exe.");
            using (var lan = new LanBridge()) {
                var info = new ProcessStartInfo {
                    FileName = game,
                    WorkingDirectory = Path.GetDirectoryName(game),
                    Arguments = (split ? "play \"" + package + "\" " : "") + "-- --patrol-lan " + lan.Port + " " + lan.Token,
                    UseShellExecute = false,
                    CreateNoWindow = true
                };
                using (var window = Process.Start(info)) {
                    window.WaitForExit();
                    return window.ExitCode;
                }
            }
        } catch (Exception error) {
            MessageBox.Show(error.Message, "Patrol", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
