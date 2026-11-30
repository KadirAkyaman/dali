!macro NSIS_HOOK_POSTINSTALL
  ; Refresh the current user's shell icon cache after upgrading Dali in place.
  ExecWait '"$SYSDIR\ie4uinit.exe" -ClearIconCache'
!macroend
