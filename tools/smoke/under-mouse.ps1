# Prints where the mouse is, and which process owns the window that would get a click there.
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class Under {
  [StructLayout(LayoutKind.Sequential)] public struct P { public int x, y; }
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out P p);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(P p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint flags);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
}
"@
[void][Under]::SetProcessDpiAwarenessContext([IntPtr](-4))
$p = New-Object Under+P
if (-not [Under]::GetCursorPos([ref]$p)) { throw "no mouse position" }
$owner = [uint32]0
[void][Under]::GetWindowThreadProcessId([Under]::GetAncestor([Under]::WindowFromPoint($p), 2), [ref]$owner)
@{ mouse = @{ x = $p.x; y = $p.y }; pid = $owner } | ConvertTo-Json -Compress
