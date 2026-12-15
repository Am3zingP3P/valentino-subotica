"""Minimal `brotli` shim for fontTools' WOFF2 reader: decompresses with Node's built-in zlib.
Only used by scripts/seo/build_og_fonts.py (Python here has no brotli wheel and we may not pip install)."""
import subprocess

_JS = "const z=require('zlib');const c=[];process.stdin.on('data',d=>c.push(d));process.stdin.on('end',()=>process.stdout.write(z.brotliDecompressSync(Buffer.concat(c))));"


def decompress(data: bytes) -> bytes:
    return subprocess.run(["node", "-e", _JS], input=data, stdout=subprocess.PIPE, check=True).stdout


def compress(*_args, **_kwargs):  # pragma: no cover - not needed for reading
    raise NotImplementedError("compress is not supported by this shim")
