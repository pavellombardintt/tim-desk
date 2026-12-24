# The helper of TIM Desk on the host: started by start-desk.ps1, it ends with it. The Desk in its container cannot touch
# the host, so "Client sull'host" on the page goes through here: it takes one job at a time from the Desk
# (GET /host/work, with the page key), runs desk-clients.ps1 and gives back how it went with the clients' state after
# it (POST /host/work/<id>). The page key stays in this process's memory, read with podman exec as open-desk.ps1 does,
# and read again after Regenerate.
param(
    [string]$Name = 'tim-desk',
    [int]$PagePort = 8479,
    [int]$UserLanePort = 8481,
    [int]$ParentPid = 0,  # the wrapper: the helper ends when it does
    [string]$Podman = 'podman.exe'
)
$ErrorActionPreference = 'Continue'
. (Join-Path $PSScriptRoot 'pino.ps1')
function Say($m, $level = 'info') { Write-Pino -Name host-helper -Msg $m -Level $level }
$base = "http://127.0.0.1:$PagePort"
$deskClients = (Join-Path $PSScriptRoot 'desk-clients.ps1').Replace("'", "''")
$powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'

function PageKey {
    # Only once the Desk answers: while it starts, a podman exec every few seconds would slow podman run down.
    $wc = New-Object Net.WebClient
    $wc.Proxy = $null
    try { $null = $wc.DownloadString("$base/healthz") } catch { return }
    $out = & $Podman exec $Name /opt/desk/bin/python -m tim_desk.page_key 2>$null
    $key = @($out)[0]
    if ($LASTEXITCODE -eq 0 -and $key) { $key.Trim() }
}

function Desk([string]$path, [string]$body) {
    $wc = New-Object Net.WebClient
    $wc.Proxy = $null  # 127.0.0.1, never through the corporate proxy or Zscaler
    $wc.Encoding = [Text.Encoding]::UTF8
    $wc.Headers['Authorization'] = "Bearer $script:key"
    if (-not $body) { return $wc.DownloadString("$base$path") }
    $wc.Headers['Content-Type'] = 'application/json'
    $wc.UploadString("$base$path", 'POST', $body)
}

# desk-clients.ps1 in a console of its own, in UTF-8: its messages come back with their accents.
function DeskClients([string]$arguments) {
    $psi = New-Object Diagnostics.ProcessStartInfo $powershell
    $psi.Arguments = "-NoProfile -NonInteractive -ExecutionPolicy Bypass -Command `"[Console]::OutputEncoding = [Text.Encoding]::UTF8; " +
                     "& '$deskClients' -PagePort $PagePort -UserLanePort $UserLanePort $arguments; exit `$LASTEXITCODE`""
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.StandardOutputEncoding = [Text.Encoding]::UTF8
    $psi.StandardErrorEncoding = [Text.Encoding]::UTF8
    $p = [Diagnostics.Process]::Start($psi)
    $err = $p.StandardError.ReadToEndAsync()
    $out = $p.StandardOutput.ReadToEnd()
    $p.WaitForExit()
    [pscustomobject]@{ Code = $p.ExitCode; Output = ($out + $err.Result).Trim() }
}

# Precompile the native Windows folder (IFileOpenDialog) and executable picker once at startup so clicking Browse
# opens immediately in-process on an STA thread with no child powershell.exe or csc.exe overhead.
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

public static class DeskPathPicker {
    [ComImport, Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7")]
    private class FileOpenDialog {}

    [ComImport, Guid("42f85136-db7e-439c-85f1-e4075d135fc8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IFileOpenDialog {
        [PreserveSig] int Show(IntPtr parent);
        void SetFileTypes(); void SetFileTypeIndex(); void GetFileTypeIndex(); void Advise(); void Unadvise();
        void SetOptions(uint fos);
        void GetOptions(out uint pfos);
        void SetDefaultFolder(); void SetFolder(); void GetFolder(); void GetCurrentSelection();
        void SetFileName(); void GetFileName();
        void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string pszTitle);
        void SetOkButtonLabel(); void SetFileNameLabel();
        void GetResult(out IShellItem ppsi);
    }

    [ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IShellItem {
        void BindToHandler(); void GetParent();
        void GetDisplayName(uint sigdnName, [MarshalAs(UnmanagedType.LPWStr)] out string ppszName);
    }

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr hWnd);

    public static string Pick(bool folder, out string error) {
        string result = null;
        string err = "";
        var thread = new Thread(() => {
            Form owner = null;
            try {
                Application.EnableVisualStyles();
                var area = Screen.FromPoint(Cursor.Position).WorkingArea;
                owner = new Form {
                    ShowInTaskbar = false,
                    FormBorderStyle = FormBorderStyle.None,
                    StartPosition = FormStartPosition.Manual,
                    Location = new Point(area.Left + area.Width / 2, area.Top + area.Height / 2),
                    Size = new Size(1, 1),
                    Opacity = 0,
                    TopMost = true,
                };
                owner.Show();
                owner.Activate();
                SetForegroundWindow(owner.Handle);

                if (folder) {
                    var dlg = (IFileOpenDialog)new FileOpenDialog();
                    uint opts;
                    dlg.GetOptions(out opts);
                    dlg.SetOptions(opts | 0x20u | 0x40u | 0x800u);
                    dlg.SetTitle("TIM Desk");
                    if (dlg.Show(owner.Handle) == 0) {
                        IShellItem item;
                        dlg.GetResult(out item);
                        string path;
                        item.GetDisplayName(0x80058000u, out path);
                        result = path;
                    }
                } else {
                    using (var dlg = new OpenFileDialog()) {
                        dlg.Filter = "Executables (*.exe)|*.exe|All files (*.*)|*.*";
                        dlg.CheckFileExists = true;
                        dlg.Multiselect = false;
                        if (dlg.ShowDialog(owner) == DialogResult.OK) {
                            result = dlg.FileName;
                        }
                    }
                }
            } catch (Exception ex) {
                err = ex.Message;
            } finally {
                if (owner != null) {
                    owner.Close();
                    owner.Dispose();
                }
            }
        });
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        thread.Join();
        error = err;
        return result;
    }
}
'@

function PickPath([string]$kind) {
    $err = ''
    $selected = [DeskPathPicker]::Pick(($kind -eq 'pick-folder'), [ref]$err)
    $path = if ($selected -and $selected.Trim()) { $selected.Trim() } else { $null }
    @{ ok = (-not $err); path = $path; output = $err } | ConvertTo-Json -Depth 2 -Compress
}

function Run($job) {
    if ($job.action -eq 'pick-folder' -or $job.action -eq 'pick-file') {
        return PickPath $job.action
    }
    # The names come from the Desk, which takes only [a-z0-9-]+.
    $names = ($job.clients | ForEach-Object { "'$_'" }) -join ','
    $run = switch ($job.action) {
        'add' { DeskClients "-Clients $names" }
        'remove' { DeskClients "-Remove -Clients $names" }
        default { $null }
    }
    $list = DeskClients '-List'
    $json = @($list.Output -split "`r?`n" | Where-Object { $_.StartsWith('[') })[-1]
    $state = if ($json) { @($json | ConvertFrom-Json) } else { @() }
    $done = if ($run) { $run } else { $list }
    $output = if ($run) { $run.Output } elseif ($list.Code) { $list.Output } else { '' }
    @{ ok = ($done.Code -eq 0); output = $output; clients = [object[]]$state } | ConvertTo-Json -Depth 4 -Compress
}

$key = $null
$lastError = $null
while (-not $ParentPid -or (Get-Process -Id $ParentPid -ErrorAction SilentlyContinue)) {
    if (-not $key) {
        $key = PageKey
        if (-not $key) { Start-Sleep -Seconds 2; continue }
        Say 'ready: the page can set up the clients on the host'
    }
    try { $text = Desk '/host/work'; $lastError = $null }
    catch [Net.WebException] {
        # 401: the page key was regenerated. Anything else: the Desk is not up (yet, or any more).
        if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 401) { $key = $null }
        elseif ($_.Exception.Message -ne $lastError) { $lastError = $_.Exception.Message; Say "the Desk does not answer: $lastError" 'warn' }
        Start-Sleep -Seconds 2
        continue
    }
    if (-not $text) { continue }
    $job = $text | ConvertFrom-Json
    Say "job $($job.id): $($job.action) $($job.clients -join ',')"
    try { $null = Desk "/host/work/$($job.id)" (Run $job) }
    catch { Say "job $($job.id): no answer to the Desk: $($_.Exception.Message)" 'warn' }
}
