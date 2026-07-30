' Business Locator — hidden auto-start launcher.
' Starts the local server on port 3100 with no visible console window.
' Used by the "BusinessLocatorServer" Windows Scheduled Task (runs at logon).
' To stop auto-start: see the removal command in the project README / ask Claude.
Dim shell
Set shell = CreateObject("WScript.Shell")
shell.Run "cmd /c set PORT=3100&& ""C:\Program Files\nodejs\node.exe"" ""C:\Users\Porte\Desktop\Business Locator\serve.mjs""", 0, False
