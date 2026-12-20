; NSIS 3, with PAYLOAD, OUTPUT, APPICON and REMOVEFILES supplied as absolute paths.
Unicode true
RequestExecutionLevel user
ManifestSupportedOS all
ManifestDPIAware true

!include "LogicLib.nsh"
!include "WinVer.nsh"
!include "x64.nsh"

!if ! /FileExists "${PAYLOAD}\Age of Mook.exe"
  !error "PAYLOAD must contain Age of Mook.exe"
!endif

!define DEST "$LOCALAPPDATA\Programs\Age of Mook"
!define ARP "Software\Microsoft\Windows\CurrentVersion\Uninstall\AgeOfMook"

Name "Age of Mook"
OutFile "${OUTPUT}"
InstallDir "${DEST}"
Icon "${APPICON}"
UninstallIcon "${APPICON}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=1033 "ProductName" "Age of Mook"
VIAddVersionKey /LANG=1033 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1033 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1033 "FileDescription" "Age of Mook Setup"
VIAddVersionKey /LANG=1033 "LegalCopyright" "Copyright Age of Mook"
SetCompressor /SOLID lzma
AllowSkipFiles off
AutoCloseWindow true
ShowInstDetails nevershow
ShowUninstDetails nevershow
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

Var GameLock

!macro Fail reason
  MessageBox MB_ICONSTOP|MB_OK "${reason}" /SD IDOK
  SetErrorLevel 2
  Abort
!macroend

!macro Prepare
  SetShellVarContext current
  SetRegView 64
  ${IfNot} ${AtLeastWin10}
  ${OrIfNot} ${IsNativeAMD64}
  ${OrIf} ${IsServerOS}
    !insertmacro Fail "Age of Mook requires Windows 10 or 11 on an x64 PC."
  ${EndIf}
  System::Call 'shell32::IsUserAnAdmin() i .r0'
  ${If} $0 != 0
    !insertmacro Fail "Run setup from your Windows account without choosing Run as administrator."
  ${EndIf}

  ; The desktop app also checks this mutex at startup. Keep it until launch or exit.
  System::Call 'kernel32::CreateMutexW(p 0, i 0, w "Local\AgeOfMook.Desktop") p .r0 ?e'
  Pop $1
  ${If} $0 = 0
  ${OrIf} $1 = 183
    !insertmacro Fail "Close Age of Mook and any other copy of setup, then try again."
  ${EndIf}
  StrCpy $GameLock $0
  ReadRegStr $0 HKCU "${ARP}" "InstallLocation"
!macroend

Function .onInit
  !insertmacro Prepare
  ; Never use an arbitrary /D target, or take over an unrelated folder or shortcut.
  StrCpy $INSTDIR "${DEST}"
  ${If} $0 != $INSTDIR
    ${If} ${FileExists} "$INSTDIR\*.*"
      System::Call 'shlwapi::PathIsDirectoryEmptyW(w "$INSTDIR") i .r1'
      ${If} $1 = 0
        !insertmacro Fail "Move the existing files out of $INSTDIR before installing Age of Mook."
      ${EndIf}
    ${EndIf}
    ${If} ${FileExists} "$DESKTOP\Age of Mook.lnk"
    ${OrIf} ${FileExists} "$SMPROGRAMS\Age of Mook.lnk"
      !insertmacro Fail "Rename the existing Age of Mook shortcut on your desktop or Start menu, then try again."
    ${EndIf}
  ${EndIf}
FunctionEnd

Section "Age of Mook"
  ClearErrors
  SetOutPath "$INSTDIR"
  File /r "${PAYLOAD}\*"
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  ${If} ${Errors}
    !insertmacro Fail "Setup could not write all game files. Check free space and access to $INSTDIR."
  ${EndIf}

  ClearErrors
  WriteRegStr HKCU "${ARP}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${ARP}" "DisplayName" "Age of Mook"
  WriteRegStr HKCU "${ARP}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${ARP}" "Publisher" "Age of Mook"
  WriteRegStr HKCU "${ARP}" "DisplayIcon" '"$INSTDIR\Age of Mook.exe",0'
  WriteRegStr HKCU "${ARP}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${ARP}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${ARP}" "NoModify" 1
  WriteRegDWORD HKCU "${ARP}" "NoRepair" 1
  CreateShortcut "$DESKTOP\Age of Mook.lnk" "$INSTDIR\Age of Mook.exe"
  CreateShortcut "$SMPROGRAMS\Age of Mook.lnk" "$INSTDIR\Age of Mook.exe"
  ${If} ${Errors}
    !insertmacro Fail "Setup could not register Age of Mook or create the shortcuts. Run setup again to repair it."
  ${EndIf}

  ${IfNot} ${Silent}
    StrCpy $0 $GameLock
    System::Call 'kernel32::CloseHandle(p r0)'
    Exec '"$INSTDIR\Age of Mook.exe"'
    ${If} ${Errors}
      MessageBox MB_ICONEXCLAMATION|MB_OK "Age of Mook was installed. Use the desktop shortcut to start it."
    ${EndIf}
  ${EndIf}
SectionEnd

Function un.onInit
  !insertmacro Prepare
  ${If} $INSTDIR != "${DEST}"
  ${OrIf} $0 != $INSTDIR
    !insertmacro Fail "This copy of the uninstaller does not match the installed game. Use Windows Settings to uninstall Age of Mook."
  ${EndIf}
FunctionEnd

Section "Uninstall"
  ; The build lists only shipped files and nonrecursive directory removals.
  ; The WebView profile, including saves, lives outside the program directory.
  SetOutPath "$TEMP"
  !include "${REMOVEFILES}"
  ${If} ${FileExists} "$INSTDIR\Age of Mook.exe"
    !insertmacro Fail "Windows could not remove Age of Mook. Close the game and try again."
  ${EndIf}
  Delete "$DESKTOP\Age of Mook.lnk"
  Delete "$SMPROGRAMS\Age of Mook.lnk"
  DeleteRegKey HKCU "${ARP}"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
