; Codle uninstall cleanup. The one-click installer removes the app files and
; the per-user data folder. The Windows startup entry is not owned by the
; installer, so remove it here.
!macro customUnInstall
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Codle"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.codle.desktop"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.Codle"
!macroend
