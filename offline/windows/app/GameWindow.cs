using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace AgeOfMook {
    sealed class GameWindow : Form {
        const string Product = "Age of Mook";
        const string OnlineHost = "rooms.mook.invalid";
        const string OnlineOrigin = "https://" + OnlineHost;
        const string OnlinePage = OnlineOrigin + "/index.html";
        static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
        static readonly string Home = new Uri(Path.Combine(Root, "Age-of-Mook.html")).AbsoluteUri;
        static readonly string Profile = Path.Combine(Environment.GetFolderPath(
            Environment.SpecialFolder.LocalApplicationData), "Age of Mook", "Profile");
        readonly JavaScriptSerializer json = new JavaScriptSerializer();
        readonly WebView2 view = new WebView2();
        CoreWebView2 web;
        Rectangle windowBounds;
        bool fullscreen, hosting, closing, navigatingHome;
        Process server;
        string roomOrigin, pendingHost;
        readonly Label loading = new Label {
            Text = "AGE OF MOOK\r\n\r\nPreparing the battlefield…",
            TextAlign = ContentAlignment.MiddleCenter, Dock = DockStyle.Fill,
            Font = new Font("Georgia", 20), ForeColor = Color.FromArgb(239,211,146)
        };

        [STAThread]
        static void Main() {
            bool first;
            using (var guard = new Mutex(true, @"Local\AgeOfMook.Desktop", out first)) {
                if (!first) {
                    MessageBox.Show("Age of Mook is already open. Use Alt+Tab to return to the game.", Product);
                    return;
                }
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                using (var game = new GameWindow()) Application.Run(game);
            }
        }

        GameWindow() {
            Text = Product;
            BackColor = Color.FromArgb(9,19,30);
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            StartPosition = FormStartPosition.CenterScreen;
            var screen = Screen.PrimaryScreen.WorkingArea;
            Size = new Size(Math.Min(1440,screen.Width*9/10),Math.Min(900,screen.Height*9/10));
            MinimumSize = new Size(Math.Min(screen.Width,860),Math.Min(screen.Height,540));
            view.DefaultBackgroundColor = BackColor;
            view.Dock = DockStyle.Fill;
            // WebView2 can deliver accelerator keys to the Windows control
            // before the page receives a DOM keyboard event.
            view.KeyDown += (sender, key) => {
                if (Shortcut(key.KeyData)) key.Handled = key.SuppressKeyPress = true;
            };
            Controls.Add(view);
            Controls.Add(loading);
            loading.BringToFront();
            Shown += Start;
            FormClosing += OnClosingGame;
            FormClosed += delegate { StopHost(); };
        }

        async void Start(object sender, EventArgs e) {
            SetFullscreen(true);
            try {
                var env = await CoreWebView2Environment.CreateAsync(null, Profile);
                if (closing) return;
                await view.EnsureCoreWebView2Async(env);
                if (closing) return;
                web = view.CoreWebView2;
                web.Settings.AreDevToolsEnabled = false;
                web.Settings.AreDefaultContextMenusEnabled = false;
                web.Settings.AreBrowserAcceleratorKeysEnabled = false;
                web.Settings.AreHostObjectsAllowed = false;
                web.Settings.IsStatusBarEnabled = false;
                web.Settings.IsZoomControlEnabled = false;
                web.Settings.IsWebMessageEnabled = true;
                web.Settings.IsPasswordAutosaveEnabled = false;
                web.Settings.IsGeneralAutofillEnabled = false;
                web.Settings.IsBuiltInErrorPageEnabled = false;
                // Online games use the installed client. Only room data goes
                // to the internet relay. Never map the host runtime or profile.
                web.SetVirtualHostNameToFolderMapping(OnlineHost, Path.Combine(Root, "Game", "public"),
                    CoreWebView2HostResourceAccessKind.Deny);
                web.NewWindowRequested += (s,a) => a.Handled = true;
                web.FrameNavigationStarting += (s,a) => a.Cancel = true;
                web.DownloadStarting += (s,a) => a.Cancel = true;
                web.PermissionRequested += (s,a) => a.State = CoreWebView2PermissionState.Deny;
                web.NavigationStarting += Navigation;
                web.NavigationCompleted += Loaded;
                web.WebMessageReceived += Message;
                web.ProcessFailed += (s,a) => {
                    if (a.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited ||
                        a.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited)
                        Later(() => Failure("The game window stopped responding. Reopen Age of Mook to play again."));
                };
                await web.AddScriptToExecuteOnDocumentCreatedAsync(
                    @"if (window === top) {
                        window.mookDesktop = true;
                        window.mookFullscreen = true;
                        window.addEventListener('keydown', e => {
                            const key = e.code && e.code !== 'Unidentified' ? e.code : e.key;
                            const toggle = key === 'F11' || (e.altKey && e.key === 'Enter');
                            const home = key === 'F8' && (location.protocol === 'http:' || location.protocol === 'https:');
                            if (!toggle && !home) return;
                            e.preventDefault();
                            e.stopImmediatePropagation();
                            if (!e.repeat) chrome.webview.postMessage(toggle ? 'fullscreen' : 'home');
                        }, true);
                    }");
                if (!closing) web.Navigate(Home);
            } catch (WebView2RuntimeNotFoundException) {
                if (!closing && MessageBox.Show(this,
                    "Microsoft Edge WebView2 Runtime is missing. Open Microsoft’s download page for the Evergreen Runtime?",
                    Product, MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes)
                    Browse("https://developer.microsoft.com/microsoft-edge/webview2/#download-section");
                Close();
            } catch (Exception ex) {
                Failure("Could not open the game. Check the Microsoft Edge WebView2 Runtime and reinstall the game if needed.\r\n\r\n"+ex.Message);
            }
        }

        void Later(Action callback) {
            if (!closing && IsHandleCreated) {
                try { BeginInvoke(new Action(() => { if (!closing) callback(); })); }
                catch (InvalidOperationException) { /* Window closed before the callback. */ }
            }
        }

        void Failure(string message) {
            if (closing) return;
            MessageBox.Show(this,message,Product,MessageBoxButtons.OK,MessageBoxIcon.Error);
            StopHost();
            Close();
        }

        void Browse(string address) {
            try { Process.Start(new ProcessStartInfo(address) { UseShellExecute = true }); }
            catch { MessageBox.Show(this, "Could not open your browser. Visit " + address, Product); }
        }

        protected override bool ProcessCmdKey(ref System.Windows.Forms.Message msg, Keys keyData) {
            return Shortcut(keyData) || base.ProcessCmdKey(ref msg,keyData);
        }

        bool Shortcut(Keys keyData) {
            if (web == null || closing) return false;
            if (keyData == Keys.F11 || keyData == (Keys.Alt | Keys.Enter)) {
                Later(ToggleFullscreen);
                return true;
            }
            if (keyData != Keys.F8 || roomOrigin == null) return false;
            Later(() => GoHome(true));
            return true;
        }

        long lastToggle;
        void ToggleFullscreen() {
            long now = Stopwatch.GetTimestamp();
            if (now - lastToggle < Stopwatch.Frequency / 4) return;
            lastToggle = now;
            SetFullscreen(!fullscreen);
            view.Focus();
        }

        void SetFullscreen(bool enabled) {
            if (enabled == fullscreen) return;
            var screen = Screen.FromControl(this);
            if (enabled) {
                windowBounds = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
                WindowState = FormWindowState.Normal;
                FormBorderStyle = FormBorderStyle.None;
                Bounds = screen.Bounds;
            } else {
                FormBorderStyle = FormBorderStyle.Sizable;
                Bounds = windowBounds;
            }
            fullscreen = enabled;
            SyncFullscreen();
        }

        async void SyncFullscreen() {
            if (web == null || closing) return;
            try {
                await web.ExecuteScriptAsync("window.mookFullscreen=" + (fullscreen ? "true" : "false") +
                    ";window.dispatchEvent(new Event('mookfullscreenchange'))");
            } catch (Exception) { /* A navigation can replace the document mid-toggle. */ }
        }

        static bool IsPrivateRoom(Uri uri) {
            if (uri.Scheme != "http" || uri.Port != 8080 || uri.UserInfo != "" || uri.AbsolutePath != "/" ||
                uri.HostNameType != UriHostNameType.IPv4) return false;
            var a = System.Net.IPAddress.Parse(uri.Host).GetAddressBytes();
            return a[0] == 10 || (a[0] == 192 && a[1] == 168) ||
                (a[0] == 172 && a[1] >= 16 && a[1] <= 31) ||
                (a[0] == 100 && a[1] >= 64 && a[1] <= 127);
        }

        internal static bool CanOpenOnline(string address, bool fromMenu, string currentRoom) {
            // A room drops its query and hash after joining. A refresh there
            // is valid, but starting online from a LAN page is never valid.
            if (currentRoom == OnlineOrigin) {
                if (address == OnlinePage) return true;
            } else if (!fromMenu || currentRoom != null) return false;
            return address.StartsWith(OnlinePage + "?", StringComparison.Ordinal) &&
                Regex.IsMatch(address.Substring(OnlinePage.Length),
                    @"^\?(?:host|room=[A-Z0-9]{6})(?:#clan=[a-z]{1,32}(?:&color=[0-9a-fA-F]{6})?)?\z");
        }

        // Only the embedded menu may start a LAN process. Neither kind of
        // room may forward players to an arbitrary site or open local files.
        void Navigation(object sender, CoreWebView2NavigationStartingEventArgs e) {
            Uri uri;
            if (e.IsRedirected) { e.Cancel = true; return; }
            if (e.Uri == Home && (roomOrigin == null || navigatingHome)) {
                navigatingHome = false;
                roomOrigin = null;
                return;
            }
            e.Cancel = true;
            if (!Uri.TryCreate(e.Uri,UriKind.Absolute,out uri)) return;
            bool menu = web.Source == Home && roomOrigin == null;
            if (CanOpenOnline(e.Uri,menu,roomOrigin)) {
                if (menu) StopHost();
                roomOrigin = OnlineOrigin;
                e.Cancel = false;
                return;
            }
            if (!IsPrivateRoom(uri)) return;
            string origin = uri.GetLeftPart(UriPartial.Authority);
            if (roomOrigin != null && origin == roomOrigin) { e.Cancel=false; return; }
            if (!menu || (!Regex.IsMatch(uri.Query,@"^\?room=[A-Z0-9]{6}$") &&
                !(uri.Query == "?host" && origin == pendingHost && hosting))) return;
            if (!hosting) StopHost();
            pendingHost = null;
            roomOrigin = origin;
            e.Cancel=false;
        }

        void Loaded(object sender, CoreWebView2NavigationCompletedEventArgs e) {
            if (closing || e.WebErrorStatus == CoreWebView2WebErrorStatus.OperationCanceled) return;
            if (!e.IsSuccess || e.HttpStatusCode >= 400) {
                Later(() => {
                    if (roomOrigin == null) Failure("Could not load Age-of-Mook.html. Please reinstall the game.");
                    else {
                        MessageBox.Show(this,roomOrigin == OnlineOrigin
                            ? "Could not load the installed multiplayer files. Please reinstall Age of Mook."
                            : "Could not reach the room. Check the invite, shared network and host.",Product);
                        GoHome(false);
                    }
                });
                return;
            }
            loading.Visible = false;
            view.Focus();
            SyncFullscreen();
        }

        void Message(object sender, CoreWebView2WebMessageReceivedEventArgs e) {
            string action;
            try { action=e.TryGetWebMessageAsString(); } catch (Exception) { return; }
            if (action == null || action.Length > 32 || e.Source != web.Source) return;
            if (action == "fullscreen") { Later(ToggleFullscreen); return; }
            if (roomOrigin != null) {
                if (action == "home") Later(() => GoHome(true));
                return;
            }
            if (e.Source != Home) return;
            if (action == "quit") Later(Close);
            if (action == "networks" && !hosting) StartHost();
            if (Regex.IsMatch(action,@"^host:[0-9]{1,4}$") && server != null && !hosting) {
                try { server.StandardInput.WriteLine(action.Substring(5)); }
                catch (Exception ex) { HostError(ex.Message); }
            }
        }

        void StartHost() {
            StopHost();
            var p = new Process();
            string dir = Path.Combine(Root,"Game");
            p.StartInfo = new ProcessStartInfo(Path.Combine(dir,"node.exe"),
                "--disable-warning=ExperimentalWarning server.mjs --app") {
                WorkingDirectory = dir, UseShellExecute = false, CreateNoWindow = true,
                RedirectStandardInput = true, RedirectStandardOutput = true,
                StandardOutputEncoding = Encoding.UTF8
            };
            p.StartInfo.EnvironmentVariables.Remove("NODE_OPTIONS");
            p.StartInfo.EnvironmentVariables.Remove("NODE_PATH");
            p.OutputDataReceived += (s,a) => Later(() => { if (server == p) HostOutput(a.Data); });
            try {
                p.Start();
                server = p;
                p.BeginOutputReadLine();
            } catch (Exception ex) {
                if (server != p) p.Dispose();
                HostError(ex.Message);
            }
        }

        async void HostOutput(string line) {
            if (closing) return;
            var owner = server;
            if (line == null) { HostError("The LAN host closed. Try starting it again."); return; }
            try {
                var response = json.Deserialize<HostResponse>(line);
                if (response.type == "networks" && web.Source == Home) {
                    web.PostWebMessageAsJson(line);
                } else if (response.type == "error") {
                    HostError(response.message);
                } else if (response.type == "ready" && web.Source == Home) {
                    var url = new Uri(response.url);
                    if (!IsPrivateRoom(url) || url.Query != "?host")
                        throw new InvalidDataException("Unexpected host address.");
                    string selection = json.Deserialize<string>(await web.ExecuteScriptAsync(
                        "typeof window.mookHostSelection === 'function' ? window.mookHostSelection() : ''"));
                    if (closing || owner != server || web.Source != Home) return;
                    if (!Regex.IsMatch(selection ?? "",@"^#clan=[a-z]+(&color=[0-9a-fA-F]{6})?$")) selection = "";
                    pendingHost = url.GetLeftPart(UriPartial.Authority);
                    hosting = true;
                    web.Navigate(url.AbsoluteUri + selection);
                }
            } catch (Exception ex) {
                if (!closing && owner == server) HostError("Could not start hosting. " + ex.Message);
            }
        }

        sealed class HostResponse {
            public string type { get; set; }
            public string url { get; set; }
            public string message { get; set; }
        }

        void HostError(string message) {
            StopHost();
            if (closing) return;
            if (roomOrigin != null) {
                MessageBox.Show(this, message, Product);
                GoHome(false);
            } else {
                web.PostWebMessageAsJson(json.Serialize(new { type="error", message=message }));
            }
        }

        void StopHost() {
            var p = server;
            server = null;
            pendingHost = null;
            hosting = false;
            if (p == null) return;
            try { p.StandardInput.Close(); } catch (IOException) { }
            // Closing the pipe also stops the host after an unexpected app exit.
            if (p.WaitForExit(1500)) p.Dispose();
            else Task.Run(() => { p.WaitForExit(); p.Dispose(); });
        }

        bool ConfirmLeave() {
            return MessageBox.Show(this, hosting
                ? "Stop hosting? Everyone in this room will be disconnected."
                : "Leave this network game and return to the main menu?",
                Product,MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)
                == DialogResult.Yes;
        }

        void GoHome(bool confirm) {
            if (closing || navigatingHome || roomOrigin == null || (confirm && !ConfirmLeave())) return;
            StopHost();
            navigatingHome = true;
            web.Navigate(Home);
        }

        void OnClosingGame(object sender, FormClosingEventArgs e) {
            if (hosting && e.CloseReason == CloseReason.UserClosing && !ConfirmLeave()) {
                e.Cancel = true;
                return;
            }
            closing = true;
        }
    }
}
