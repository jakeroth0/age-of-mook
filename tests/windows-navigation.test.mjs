// Set AOM_WEBVIEW2_SDK to the extracted WebView2 NuGet package on Windows.
// Compile the real shell with a console test entry point. No GUI or server starts.
import { test } from 'node:test'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const sdk = process.env.AOM_WEBVIEW2_SDK
test('Windows internet rooms open only the packaged client with an allowed route', {
  skip: process.platform !== 'win32' || !sdk ? 'Requires Windows and AOM_WEBVIEW2_SDK' : false
}, t => {
  const dir = mkdtempSync(join(tmpdir(),'mook-rooms-'))
  t.after(() => rmSync(dir,{recursive:true,force:true}))
  const refs = ['Core','WinForms'].map(name => {
    const file = 'Microsoft.Web.WebView2.'+name+'.dll'
    copyFileSync(join(sdk,'lib','net462',file),join(dir,file))
    return '/reference:'+file
  })
  writeFileSync(join(dir,'Test.cs'),`
using System;
using AgeOfMook;
class Test {
    const string Online = "https://rooms.mook.invalid";
    const string Page = Online + "/index.html";
    static void Expect(bool allowed, string target, bool menu = true, string current = null) {
        if (GameWindow.CanOpenOnline(target, menu, current) != allowed)
            throw new Exception("Unexpected navigation decision for " + target + " from " + current);
    }
    static void Main() {
        foreach (var suffix in new [] { "?host", "?host#clan=davis&color=a3e635",
            "?room=H33P4Y", "?room=H33P4Y#clan=mooch", "?room=H33P4Y#clan=burd&color=BAD123" }) {
            Expect(true, Page + suffix);
            Expect(true, Page + suffix, false, Online);
            Expect(false, Page + suffix, false, "http://192.168.1.5:8080");
            Expect(false, Page + suffix, false);
        }
        Expect(true, Page, false, Online);
        Expect(false, Page);
        foreach (var target in new [] { "http://rooms.mook.invalid/index.html?host",
            "https://rooms.mook.invalid.evil.invalid/index.html?host",
            "https://rooms.mook.invalid@example.invalid/index.html?host",
            Online + ":8080/index.html?host", Online + "/game/main.js?host",
            Online + "/../server.mjs?host", "file:///index.html?host",
            Page + "?room=abc123", Page + "?room=A1234", Page + "?room=ABC1234",
            Page + "?host&room=ABC123", Page + "?host#clan=davis&color=fff",
            Page + "?room=ABC123#clan=burd&redirect=outside" }) {
            Expect(false, target);
            Expect(false, target, false, Online);
        }
    }
}`)
  const shell = fileURLToPath(new URL('../offline/windows/app/GameWindow.cs',import.meta.url))
  const csc = join(process.env.WINDIR,'Microsoft.NET','Framework64','v4.0.30319','csc.exe')
  const options = {cwd:dir, windowsHide:true}
  execFileSync(csc,['/nologo','/platform:x64','/codepage:65001','/main:Test','/out:Test.exe',
    '/reference:System.Drawing.dll','/reference:System.Windows.Forms.dll',
    '/reference:System.Web.Extensions.dll',...refs,shell,'Test.cs'],options)
  execFileSync(join(dir,'Test.exe'),[],options)
})
