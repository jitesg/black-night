#!/usr/bin/env python3
"""AI GD लेखक: the owner's skill reference (docs/gd-ai/entry-types.md, his gd-entry-writer skill) → assets/gd-ai/gd_guide.json.
One text per "## " heading: "common" = Common phrases, "1" … "31" = the numbered entry types, "combos" = Heading combinations.
The app sends only the parts of the chosen GD type to the AI (src/lib/gdAi.ts GD_AI_KINDS). Text kept exactly as written.
Usage: python3 -I scripts/gd_ai/build_guide.py"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'docs/gd-ai/entry-types.md'
OUT = ROOT / 'assets/gd-ai/gd_guide.json'


def main():
    text = SRC.read_text(encoding='utf-8')
    sections = {}
    for part in re.split(r'(?m)^(?=## )', text):
        if not part.startswith('## '):
            continue
        # a "# Added …" line between sections belongs to neither
        body = re.sub(r'(?m)^# .*\n?', '', part).strip()
        head = body.split('\n', 1)[0][3:].strip()
        m = re.match(r'(\d+)\.', head)
        key = m.group(1) if m else ('common' if head.startswith('Common phrases') else 'combos' if head.startswith('Heading combinations') else None)
        if not key:
            sys.exit(f'unknown section: {head}')
        sections[key] = body
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({'version': 1, 'sections': sections}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print('sections', len(sections), 'chars', sum(len(v) for v in sections.values()), '→', OUT.relative_to(ROOT))


if __name__ == '__main__':
    main()
