#!/usr/bin/env python3
"""AI GD लेखक: the GD samples already in the app (ⓘ notes of the GD formats) + the owner's approved templates
→ assets/gd-ai/gd_samples.json. The app picks the 3 samples closest to the officer's rough text (src/lib/gdAi.ts pickSamples)
and the AI writes the GD in their structure.

Each sample: {id, title, text, kinds, approved}. kinds = the GD tiles it fits (rawangi / wapsi / taskara / majroob), from the title.
Names before / after पुत्र · पुत्री · पत्नी and 10-digit mobile numbers are masked as "………" (the owner masked most names himself;
the AI must never copy a sample's names or numbers anyway).
Usage: python3 -I scripts/gd_ai/build_samples.py"""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NOTES = ['sys-gd-fmt-rawangi-samanya', 'sys-gd-fmt-taskara', 'sys-gd-fmt-abhiyukt-dakhila']
OUT = ROOT / 'assets/gd-ai/gd_samples.json'

# Owner-approved templates (chat, 2026-12-22) — these win over the older register samples.
APPROVED = [
    ('रवानगी उ0नि0 अवकाश पर',
     'इस समय मै उ0नि0 ……… श्रीमान क्षेत्राधिकारी महराजगंज द्वारा स्वीकृत 01 दिवस के आकस्मिक अवकाश दिनांक 07.10.2024 से रवाना हुआ।'),
    ('रवानगी उ0नि0 मय हमराह – क्षेत्र भ्रमण',
     'इस समय मै उ0नि0 ……… मय हमराह कर्मचारीगण का0 ……… व का0 ……… के देखभाल क्षेत्र, शान्ति एवं कानून व्यवस्था बनाए रखने, रोकथाम अपराध, '
     'चेकिंग संदिग्ध व्यक्ति/वाहन, बैंक एवं सार्वजनिक स्थलों की चेकिंग, हिस्ट्रीशीटर एवं संदिग्ध व्यक्तियों की गतिविधियों की जानकारी करने, '
     'वांछित अभियुक्तों एवं वारण्टियों की तलाश, संवेदनशील स्थानों के निरीक्षण तथा क्षेत्र में गश्त करते हुए अपराध एवं अपराधियों के सम्बन्ध में '
     'जानकारी करने हेतु थाना हाजा से क्षेत्र में रवाना हुआ।'),
    ('रवानगी उ0नि0 मय हमराह – क्षेत्र भ्रमण (लम्बित प्रार्थना पत्र / विवेचना)',
     'इस समय मै उ0नि0 ……… मय हमराह का0 ……… के देखभाल क्षेत्र, शान्ति व्यवस्था, चेकिंग संदिग्ध व्यक्ति/वाहन, रोकथाम अपराध तथा लम्बित '
     'प्रार्थना पत्रों व विवेचनाओं के निस्तारण हेतु थाना हाजा से क्षेत्र में रवाना हुआ।'),
]

NAME = r'[^\s,।()]+'


def mask(text: str) -> str:
    # one word before the relation, up to 3 words after it (stops at निवासी / उम्र / punctuation)
    text = re.sub(rf'{NAME}( (?:पुत्र|पुत्री|पत्नी) )(?:(?!निवासी|उम्र|नि0)[^\s,।()]+ ?){{1,3}}',
                  lambda m: '………' + m.group(1) + '……… ', text)
    text = re.sub(r'(?<!\d)[6-9]\d{9}(?!\d)', '………', text)
    return re.sub(r' {2,}', ' ', text).strip()


def kinds_of(title: str) -> list:
    k = []
    if 'मजरूब' in title:
        k.append('majroob')
    if title.startswith('वापसी') or 'वापसी उ0नि0' in title:
        k.append('wapsi')
    if 'तस्करा' in title:
        k.append('taskara')
    if 'रवानगी' in title and 'मजरूब' not in title:
        k.append('rawangi')
    return k or ['other']


def main():
    out = []
    for i, (title, text) in enumerate(APPROVED, 1):
        out.append({'id': f'ok{i}', 'title': title, 'text': text, 'kinds': kinds_of(title), 'approved': True})
    for note in NOTES:
        blocks = json.loads((ROOT / f'assets/format-info/{note}.json').read_text(encoding='utf-8'))['blocks']
        n = 0
        for j, b in enumerate(blocks):
            if b['t'] != 'h2':
                continue
            parts = []
            for x in blocks[j + 1:]:
                if x['t'] in ('h', 'h2', 'head'):
                    break
                if x['t'] == 'p':
                    parts.append(x['x'])
            if not parts:
                continue
            n += 1
            title = re.sub(r'^\(\d+\)\s*', '', b['x']).strip().rstrip(' ।')
            out.append({'id': f'{note.split("-fmt-")[1]}-{n}', 'title': mask(title), 'text': mask('\n'.join(parts)),
                        'kinds': kinds_of(title), 'approved': False})
    OUT.write_text(json.dumps({'version': 1, 'samples': out}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print('samples', len(out), 'chars', sum(len(s['text']) for s in out), '→', OUT.relative_to(ROOT))


if __name__ == '__main__':
    main()
