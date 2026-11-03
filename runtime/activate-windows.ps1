# Existing process only. Windows may deny SetForegroundWindow; no input/lock bypass.
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object Text.UTF8Encoding($false, $true)
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
$raw = [Console]::In.ReadToEnd()
if ([Text.Encoding]::UTF8.GetByteCount($raw) -gt 8192) { throw 'Input limit' }
$request = ConvertFrom-Json -InputObject $raw
if (-not [IO.Path]::IsPathRooted($request.executable)) { throw 'Invalid executable' }
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class HerdrForeground {
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
}
'@
$expected = [IO.Path]::GetFullPath($request.executable)
$found = @(Get-Process | Where-Object {
 try { $_.MainWindowHandle -ne [IntPtr]::Zero -and [IO.Path]::GetFullPath($_.MainModule.FileName) -ieq $expected } catch { $false }
})
$result = 'missing'
if ($found.Count -gt 1) { $result = 'ambiguous' }
elseif ($found.Count -eq 1) {
 $candidate=$found[0]; $pidValue=$candidate.Id; $started=$candidate.StartTime.ToUniversalTime().Ticks; $window=$candidate.MainWindowHandle
 function Same-Process {
  try {
   $live=Get-Process -Id $pidValue; [uint32]$windowPid=0
   [void][HerdrForeground]::GetWindowThreadProcessId($window,[ref]$windowPid)
   return ($windowPid -eq $pidValue -and $live.StartTime.ToUniversalTime().Ticks -eq $started -and $live.MainWindowHandle -eq $window -and [IO.Path]::GetFullPath($live.MainModule.FileName) -ieq $expected)
  } catch { return $false }
 }
 $result='not-active'
 if (Same-Process) {
  if ([HerdrForeground]::GetForegroundWindow() -eq $window) { $result='already-active' }
  else {
   [void][HerdrForeground]::SetForegroundWindow($window)
   Start-Sleep -Milliseconds 150
   if ((Same-Process) -and [HerdrForeground]::GetForegroundWindow() -eq $window) { $result='activated' }
  }
 }
}
[Console]::Out.Write((ConvertTo-Json -InputObject @{result=$result} -Compress))
