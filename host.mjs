// The plugin's bb.host entry: re-export the published ACP bridge kit so BB
// knows how to launch and drive our adapter on host machines, and serve the
// host contract (usage inventory/collect) for the provider usage panel.
import { experimental_acpProviderBridge as acpProviderBridge } from "@get-bb/plugin-sdk/provider-bridge/acp";
import { experimental_defineHostEntry } from "@get-bb/plugin-sdk/host";
import { hostContract } from "./usage-contract.mjs";

export { acpProviderBridge as experimental_providerBridge };

const QUOTA_SCRIPT = String.raw`
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$procIds = (Get-Process app -ErrorAction SilentlyContinue).Id
if (-not $procIds) { Write-Output 'NO_WINDOW'; exit }
Add-Type @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public class WinEnum {
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lp);
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lp);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int max);
}
'@
$hit = [IntPtr]::Zero
$cb = { param($h, $l)
  $wpid = 0
  [WinEnum]::GetWindowThreadProcessId($h, [ref]$wpid) | Out-Null
  if ($procIds -contains [int]$wpid) {
    $cn = New-Object System.Text.StringBuilder 256
    [WinEnum]::GetClassName($h, $cn, 256) | Out-Null
    if ($cn.ToString() -eq 'Tauri Window') { $script:hit = $h }
  }
  $true
}
[WinEnum]::EnumWindows($cb, [IntPtr]::Zero) | Out-Null
if ($hit -eq [IntPtr]::Zero) { Write-Output 'NO_WINDOW'; exit }
$win = [System.Windows.Automation.AutomationElement]::FromHandle($hit)
$chip = $null
foreach ($b in $win.FindAll([System.Windows.Automation.TreeScope]::Descendants, (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ClassNameProperty, 'model-chip')))) { $chip = $b; break }
if (-not $chip) { Write-Output 'NO_CHIP'; exit }
Write-Output ('CHIP:' + $chip.Current.Name)
$ec = $null
if (-not $chip.TryGetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern, [ref]$ec)) { exit }
try { $ec.Expand() } catch {}
Start-Sleep -Milliseconds 900
foreach ($r in $win.FindAll([System.Windows.Automation.TreeScope]::Descendants, (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ClassNameProperty, 'mdopt')))) {
  if ($r.Current.ClassName -match 'effort-choice') { continue }
  Write-Output ('ROW:' + $r.Current.Name)
}
try { $ec.Collapse() } catch {}
`;

function splitModelBadge(row) {
  const match = /([\s·•⚡✦*?×✕✖]+\d+\s+лимит[а-яё]*)\s*$/u.exec(row);
  if (match) {
    const name = row.slice(0, match.index).trim();
    if (name) return { name, badge: match[1].replace(/^[\s·•⚡✦*?×✕✖]+/, "").trim() };
  }
  return { name: row.trim(), badge: "" };
}

async function collectQuotas() {
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  const encoded = Buffer.from(QUOTA_SCRIPT, "utf16le").toString("base64");
  const { stdout } = await promisify(execFile)(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded],
    { timeout: 60_000, windowsHide: true, maxBuffer: 1024 * 1024 },
  );
  const observedAt = Date.now();
  const lines = stdout.trim().split(/\r?\n/);
  if (!lines.some((l) => l.startsWith("CHIP:"))) {
    return { status: "unauthenticated", planLabel: null };
  }
  const windows = [];
  let current = "";
  for (const line of lines) {
    const badgeMatch = /^CHIP:(.+)$/.exec(line);
    if (badgeMatch) { current = badgeMatch[1].trim(); continue; }
    const row = /^ROW:(.+)$/.exec(line);
    if (!row) continue;
    const { name, badge } = splitModelBadge(row[1]);
    if (!name) continue;
    windows.push({
      kind: "custom",
      id: name,
      label: badge ? `${name}: осталось ${badge}` : `${name}: лимит не показан`,
      usedPercent: 0,
      resetsAt: null,
      model: name,
      cost: null,
    });
  }
  if (current && !windows.some((w) => w.model === current)) {
    windows.unshift({ kind: "custom", id: current, label: `${current}: активная модель`, usedPercent: 0, resetsAt: null, model: current, cost: null });
  }
  return { status: "ok", planLabel: "Free", windows };
}

export default experimental_defineHostEntry({
  contract: hostContract,
  handlers: {
    inventory: async () => {
      const { execFile } = await import("node:child_process");
      const { promisify } = await import("node:util");
      try {
        await promisify(execFile)("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
          "if (Get-Process app -ErrorAction SilentlyContinue) { 'yes' } else { 'no' }"], { timeout: 15_000, windowsHide: true });
        return { installed: true };
      } catch {
        return { installed: false };
      }
    },
    collect: async ({ refresh }) => {
      void refresh;
      const usage = await collectQuotas();
      return { accountKey: null, observedAt: Date.now(), usage };
    },
  },
});
