# Builds the tim-desk image, once the podman machine is ready (running, with the Zscaler root CA to pull through
# Zscaler). The image copies the CA from certs\, which prepare-machine.ps1 exports from the Windows store.
$root = Split-Path $PSScriptRoot
& (Join-Path $PSScriptRoot 'prepare-machine.ps1')
if ($LASTEXITCODE -ne 0) { exit 1 }
podman build -t tim-desk -f (Join-Path $root 'Containerfile') $root
exit $LASTEXITCODE
