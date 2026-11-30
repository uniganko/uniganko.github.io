"""Turns _i18n/src/<lang>.txt (lines "N|translation", N from keys.json) into _i18n/<lang>.json.
Checks that each translation keeps the same tags and {placeholders} as the English text."""
import json, re, sys, os, glob
here = os.path.dirname(os.path.abspath(__file__))
meta = json.load(open(f'{here}/keys.json', encoding='utf-8'))
keys, same = meta['keys'], set(meta['same'])
tags = lambda s: sorted(re.findall(r'<[^>]+>|\{\w+\}', s))
for path in sorted(glob.glob(f'{here}/src/*.txt')):
    lang = os.path.basename(path)[:-4]
    out, problems = {k: k for k in same}, []
    for line in open(path, encoding='utf-8'):
        line = line.rstrip('\n')
        if not line.strip(): continue
        n, _, text = line.partition('|')
        k = keys[int(n)]
        if tags(k) != tags(text): problems.append(f'{n}: tags differ')
        out[k] = text
    missing = [i for i, k in enumerate(keys) if k not in out]
    json.dump(out, open(f'{here}/{lang}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    print(lang, len(out), 'missing', missing[:12], problems[:8])
