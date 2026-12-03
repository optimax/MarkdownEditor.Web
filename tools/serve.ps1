# A static file server for developing MarkdownEditor.Web: ES modules are not loaded from file:// pages, so the demo and the
# test page are served from http://localhost. Needs nothing but Windows PowerShell (5.1 or later).
#
#   powershell -ExecutionPolicy Bypass -File tools\serve.ps1 [-Port 8765]
#
# Serves the folder above this one; only files inside it, and only to this machine.

param([int]$Port = 8765)

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path.TrimEnd('\')
# (a path is served only inside the folder: the folder's name and a separator, so that a sibling whose name begins with
# it -- MarkdownEditor.Web2 -- is not, which "..%5C" in a request could reach)
$inside = $root + [IO.Path]::DirectorySeparatorChar
$types = @{
    '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.mjs' = 'text/javascript; charset=utf-8'
    '.css' = 'text/css; charset=utf-8'; '.json' = 'application/json; charset=utf-8'; '.md' = 'text/markdown; charset=utf-8'
    '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'; '.gif' = 'image/gif'
    '.ico' = 'image/x-icon'; '.txt' = 'text/plain; charset=utf-8'
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
try {
    $listener.Start()
} catch {
    Write-Host "Cannot serve at http://localhost:$Port/: $($_.Exception.GetBaseException().Message)"
    exit 1
}
# (in a console, Ctrl+C is read as a key, not sent as a signal: the server stops at once, and a batch file that ran it
# goes on without asking whether to terminate)
$keys = -not [Console]::IsInputRedirected
$how = 'Ctrl+C to stop'
if ($keys) {
    [Console]::TreatControlCAsInput = $true
    $how = 'Ctrl+C or Esc to stop'
}
Write-Host "Serving $root at http://localhost:$Port/ ($how)"

try {
    :serving while ($listener.IsListening) {
        # (waited for in steps: a call that waits until a request comes holds off Ctrl+C until then)
        $waiting = $listener.GetContextAsync()
        while (-not $waiting.Wait(100)) {
            if ($keys -and [Console]::KeyAvailable) {
                $key = [Console]::ReadKey($true)
                if ($key.KeyChar -eq [char]3 -or $key.Key -eq 'Escape') { break serving }
            }
        }
        $context = $waiting.Result
        $response = $context.Response
        try {
            $asked = $context.Request.Url.AbsolutePath
            $relative = [Uri]::UnescapeDataString($asked.TrimStart('/'))
            $path = [IO.Path]::GetFullPath((Join-Path $root $relative))
            $folder = $relative -ne '' -and $path.StartsWith($inside, [StringComparison]::OrdinalIgnoreCase) -and
                (Test-Path $path -PathType Container)
            if ($folder) { $path = Join-Path $path 'index.html' }
            if ($relative -eq '' -or ($folder -and -not $asked.EndsWith('/'))) {
                # (the root is the demo, and a folder is its index.html: the browser is sent to the page's own address.
                # Served in place, the page looked beside the address asked for what it loads -- the demo for its
                # sample.md at /sample.md, which is not there)
                $to = '/demo/index.html'
                if ($relative -ne '') { $to = $asked + '/' }
                $response.Redirect($to)
                $bytes = New-Object byte[] 0
            } elseif (-not $path.StartsWith($inside, [StringComparison]::OrdinalIgnoreCase) -or
                -not (Test-Path $path -PathType Leaf)) {
                $response.StatusCode = 404
                $bytes = [Text.Encoding]::UTF8.GetBytes("Not found: $relative")
            } else {
                $extension = [IO.Path]::GetExtension($path).ToLowerInvariant()
                $type = 'application/octet-stream'
                if ($types.ContainsKey($extension)) { $type = $types[$extension] }
                $response.ContentType = $type
                $response.Headers.Add('Cache-Control', 'no-store')
                $bytes = [IO.File]::ReadAllBytes($path)
            }
            $response.ContentLength64 = $bytes.Length
            $response.OutputStream.Write($bytes, 0, $bytes.Length)
        } catch {
            $response.StatusCode = 500
        } finally {
            $response.OutputStream.Close()
        }
    }
} finally {
    if ($keys) { [Console]::TreatControlCAsInput = $false }
    $listener.Stop()
    Write-Host 'Stopped.'
}
