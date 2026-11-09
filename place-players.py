#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Place players/ at the root of korova-publisher. Does not touch app/, social/, reels, or the site."""
from __future__ import annotations

import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
FORBIDDEN_TOP = {
    "app", "social", "public", "lib", "scripts", "worker",
    ".github", "github", "node_modules",
}


def is_publisher(path: Path) -> bool:
    if not path.is_dir():
        return False
    if (path / "app").is_dir() and (path / "social").is_dir():
        return True
    if (path / "pipeline.mjs").exists() or (path / "publishing.mjs").exists():
        return True
    if (path / "worker" / "index.mjs").exists():
        return True
    return path.name in {"korova-publisher", "Korova Publisher", "korova-reels-studio"}


def find_repo() -> Path:
    cwd = Path.cwd()
    candidates = [
        HERE,
        HERE.parent,
        HERE.parent.parent,
        cwd,
        cwd.parent,
        HERE / "korova-publisher",
        HERE.parent / "korova-publisher",
        cwd / "korova-publisher",
    ]
    for candidate in candidates:
        if is_publisher(candidate):
            return candidate
    print("حط هذا المجلد داخل korova-publisher (جنب app و social) ثم:")
    print("  python3 place-players.py")
    print("أو دبل-كليك place-players.command")
    sys.exit(1)


def source_players() -> Path:
    if (HERE / "players" / "INSTRUCTIONS.md").exists():
        return HERE / "players"
    if (HERE / "INSTRUCTIONS.md").exists():
        return HERE
    print("ERROR: players/INSTRUCTIONS.md introuvable a cote du script")
    sys.exit(1)


def main() -> None:
    repo = find_repo()
    src = source_players()
    dest = repo / "players"
    if dest.resolve() == (repo / "app" / "players").resolve() or dest.resolve() == (repo / "social" / "players").resolve():
        print("ERROR: refus — players ne va pas dans app/ ni social/")
        sys.exit(1)
    dest.mkdir(parents=True, exist_ok=True)
    written = 0
    for item in sorted(src.iterdir()):
        if not item.is_file():
            continue
        if item.name in {"place-players.py", "place-players.command", "place-players.bat"}:
            continue
        if item.suffix == ".command":
            continue
        target = dest / item.name
        # never escape players/
        if dest not in target.resolve().parents and target.resolve() != dest.resolve():
            if target.parent.resolve() != dest.resolve():
                print("SKIP", item.name)
                continue
        shutil.copy2(item, target)
        print("OK  players/" + item.name)
        written += 1
    print()
    print("Repo:", repo)
    print("Done.", written, "files ->", dest)
    print("app/ social/ public/ workflows NOT changed.")
    print("publish: false")


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception as exc:
        print("ERROR:", exc)
        sys.exit(1)
