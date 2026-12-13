"""Re-encode the shared GLB textures as WebP and point the GLBs at them.

Usage: python scripts/webp-shared-textures.py   (requires Pillow)
Run after scripts/share-glb-textures.mjs. Idempotent.

Normal maps are stored lossless: lossy WebP's chroma subsampling bends
normals by ~7 degrees on average even at quality 100. Every other map is
lossy quality 90 (alpha kept lossless, colour under transparent texels kept
via `exact` so cut-out foliage does not grow dark mip halos). Each file keeps
whichever of lossy/lossless is smaller. GLBs reference the WebP through the
EXT_texture_webp extension, which three's GLTFLoader supports natively.
"""
import io
import json
from pathlib import Path
import re
import struct

from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / "public/assets/3d"
SHARED = ROOT / "shared-textures"
PACKS = ["quaternius-nature", "quaternius-village"]
EXT = "EXT_texture_webp"


def encode(png: Path) -> bytes:
    with Image.open(png) as image:
        image.load()
        candidates = []
        for options in ([dict(lossless=True, quality=100, method=6)] if re.search(r"_Normal", png.stem)
                        else [dict(quality=90, method=6, exact=image.mode == "RGBA"),
                              dict(lossless=True, quality=100, method=6)]):
            out = io.BytesIO()
            image.save(out, format="WEBP", **options)
            candidates.append(out.getvalue())
    return min(candidates, key=len)


def read_glb(data: bytes):
    if struct.unpack_from("<I", data, 0)[0] != 0x46546C67:
        raise ValueError("not a GLB")
    json_length = struct.unpack_from("<I", data, 12)[0]
    return json.loads(data[20:20 + json_length]), data[20 + json_length:]


def write_glb(document, rest: bytes) -> bytes:
    encoded = json.dumps(document, separators=(",", ":")).encode()
    encoded += b" " * (-len(encoded) % 4)
    return (struct.pack("<III", 0x46546C67, 2, 20 + len(encoded) + len(rest))
            + struct.pack("<II", len(encoded), 0x4E4F534A) + encoded + rest)


def main():
    converted = {}
    referenced = set()
    for pack in PACKS:
        for glb in sorted((ROOT / pack).glob("*.glb")):
            data = glb.read_bytes()
            document, rest = read_glb(data)
            changed = False
            for index, image in enumerate(document.get("images", [])):
                uri = image.get("uri", "")
                if not uri.startswith("../shared-textures/"):
                    continue
                if uri.endswith(".png"):
                    png = (glb.parent / uri).resolve()
                    webp = png.with_suffix(".webp")
                    if png not in converted:
                        if not webp.exists():
                            webp.write_bytes(encode(png))
                        converted[png] = (png.stat().st_size, webp.stat().st_size)
                    image["uri"] = uri[:-4] + ".webp"
                    image["mimeType"] = "image/webp"
                    for texture in document.get("textures", []):
                        if texture.get("source") == index:
                            del texture["source"]
                            texture.setdefault("extensions", {})[EXT] = {"source": index}
                    changed = True
                referenced.add((glb.parent / image["uri"]).resolve())
            if changed:
                for key in ("extensionsUsed", "extensionsRequired"):
                    names = document.setdefault(key, [])
                    if EXT not in names:
                        names.append(EXT)
                glb.write_bytes(write_glb(document, rest))
                print(f"{pack}/{glb.name}: now references WebP")
    for png in SHARED.glob("*.png"):
        if png.with_suffix(".webp").resolve() in referenced:
            png.unlink()
    before = sum(b for b, _ in converted.values())
    after = sum(a for _, a in converted.values())
    if converted:
        print(f"\n{len(converted)} textures: {before / 1e6:.2f} MB PNG -> {after / 1e6:.2f} MB WebP")


if __name__ == "__main__":
    main()
