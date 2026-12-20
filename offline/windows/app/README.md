# Building the Windows desktop edition

The JavaScript simulation and artwork come from the same Windows package used for LAN play. The C# executable hosts Microsoft Edge WebView2 inside a native Windows Forms window. Only **Start hosting** starts the bundled Node server. The optional browser ZIP and the separate Rust skirmish remain playable independently.

## Requirements

Use a Windows 10 or 11 x64 build machine with .NET Framework 4.8, Node.js 24, the project dependencies and an extracted official Node.js v24.24.0 Windows x64 distribution. Download and unpack the [Microsoft.Web.WebView2 1.0.4402.50 SDK](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4402.50) and [NSIS 3.13](https://nsis.sourceforge.io/Download). The app uses the [Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/#download-section).

Run the following from the repository root with the paths adjusted for your build machine.

~~~powershell
npm ci
npm test
node scripts/bundle-lan.mjs outputs/Windows.zip --windows-runtime C:\tools\node-v24.24.0-win-x64
Expand-Archive -LiteralPath outputs/Windows.zip -DestinationPath outputs/Windows
.\offline\windows\app\build.ps1 -GameFolder outputs\Windows\Age-of-Mook -WebViewSdk C:\tools\wv2sdk -MakeNSIS C:\tools\nsis-3.13\makensis.exe -OutputFolder outputs\installer
~~~

The ZIP supplies the game and the host. A normal source build uses fallback audio. The published noncommercial build also contains credited recordings and original music. A release with recordings must keep the elevenlabs.io credit in the game title and release title. No API key is required.

The installer runs without elevation in the current account. It adds desktop and Start menu shortcuts, launches the game and registers an uninstall entry under **Settings → Apps**. Use the installer’s `/S` switch for an unattended install without automatic launch. Uninstall leaves the local player profile and room database intact.

## Check a release

1. Run setup as a standard user. Check the shortcuts, title and fullscreen launch. Test F11 and the on-screen button.
2. Start an offline battle, check F10, return to the menu and quit. Relaunch with the desktop shortcut.
3. Choose **Multiplayer → Host LAN → Start hosting**. Choose a private adapter if prompted. Create a room and join it from another device on that network. F8 returns to the local menu. Verify the listener closes when hosting stops.
4. Verify the uploaded installer and ZIP match the expected SHA-256 digests.
