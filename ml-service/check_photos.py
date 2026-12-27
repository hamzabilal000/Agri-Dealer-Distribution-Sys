"""Measures AI Help on your own photos, exactly as the app would answer.

    python check_photos.py my_photos

Put photos in folders named  Crop - Problem , for example:
    my_photos/Cotton - Whitefly/1.jpg
    my_photos/Wheat - Yellow Rust/1.jpg
    my_photos/Cotton - Healthy/1.jpg
    my_photos/Not crop/tree.jpg          (trees, people, walls, motorcycles, screenshots ...)

Uses GEMINI_API_KEY from .env. Use phone photos from real fields, not photos from the training data.
"""
from __future__ import annotations

import collections
import sys
import time
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

import agent  # noqa: E402
import photo  # noqa: E402
from agronomy_kb import problem_group  # noqa: E402
from PIL import Image, ImageOps  # noqa: E402
from vision import vision_classifier  # noqa: E402

REFUSED = ("not_plant", "other_plant", "bad_photo")


def judge(folder: str, r: dict) -> str:
    if folder.lower().startswith("not crop"):
        return "right" if r["result"] in REFUSED else "asked" if r["result"].startswith("ask") else "WRONG"
    crop, _, problem = (p.strip() for p in folder.partition("-"))
    if r["result"].startswith("ask") or r["result"] == "bad_photo":
        return "asked"
    if r["result"] == "healthy":
        return "right" if problem.lower() == "healthy" else "WRONG"
    same_crop = r.get("crop", "").lower() == crop.lower()
    return "right" if same_crop and problem_group(r.get("problem", "")) == problem_group(problem) else "WRONG"


def main(root: Path) -> None:
    if not agent.api_key():
        sys.exit("Set GEMINI_API_KEY in .env first.")
    vision_classifier.load()
    total: collections.Counter[str] = collections.Counter()
    for file in sorted(p for p in root.glob("*/*") if p.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp")):
        image = ImageOps.exif_transpose(Image.open(file)).convert("RGB")
        try:
            answer = photo.combine(photo.ask_gemini(image, agent.make_llm(agent.model_names()[0], 30), None, ""), image, None)
        except Exception as exc:
            print(f"error  {file}: {str(exc)[:120]}")
            total["error"] += 1
            time.sleep(10)
            continue
        verdict = judge(file.parent.name, answer)
        total[verdict] += 1
        print(f"{verdict:6} {file.parent.name}/{file.name} -> {answer.get('crop', '')} {answer.get('problem', '')} [{answer['result']}]")
        time.sleep(4)  # stays inside the free limit
    print("\n" + ", ".join(f"{k}: {v}" for k, v in total.items()))
    print("'asked' is safe: the app asks the user instead of guessing. 'WRONG' is what must go down.")


if __name__ == "__main__":
    main(Path(sys.argv[1] if len(sys.argv) > 1 else "my_photos"))
