"""Builds the translated copies of the site.

English pages at the repo root are the source. Run `python3 _i18n/build.py`:
1. strips what an earlier run injected, then lists every translatable piece (source.json);
2. writes /<lang>/... for each language from _i18n/<lang>.json (English key -> translation);
3. injects the language button, hreflang links and the runtime strings into every page.
A piece with no translation stays in English and is reported, so nothing breaks.
"""
import json, os, re, sys, html
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import htmlseg

ROOT = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/..')
SITE = 'https://www.uniganko.com'
PAGES = ['index.html', 'about/index.html', 'credits/index.html', 'press-kit/index.html', 'support/index.html', 'privacy-policy/index.html', 'terms-and-conditions/index.html']
LEGAL = {'privacy-policy/index.html', 'terms-and-conditions/index.html'}
# Same order as the language list in Cat Curator.
LANGS = [  # folder, html lang, hreflang, button label, native name
    ('en', 'en', 'en', 'EN', 'English'),
    ('pt', 'pt-BR', 'pt', 'PT', 'Português'),
    ('es', 'es', 'es', 'ES', 'Español'),
    ('ja', 'ja', 'ja', 'JA', '日本語'),
    ('ko', 'ko', 'ko', 'KO', '한국어'),
    ('zh-hans', 'zh-Hans', 'zh-Hans', '简', '简体中文'),
    ('zh-hant', 'zh-Hant', 'zh-Hant', '繁', '繁體中文'),
    ('th', 'th', 'th', 'TH', 'ไทย'),
    ('de', 'de', 'de', 'DE', 'Deutsch'),
    ('fr', 'fr', 'fr', 'FR', 'Français'),
    ('id', 'id', 'id', 'ID', 'Bahasa Indonesia'),
    ('it', 'it', 'it', 'IT', 'Italiano'),
    ('ru', 'ru', 'ru', 'RU', 'Русский'),
    ('pl', 'pl', 'pl', 'PL', 'Polski'),
    ('tr', 'tr', 'tr', 'TR', 'Türkçe'),
]
# Strings used by the page scripts (game_chess.mjs, chess_audio.mjs, section_nav.js, support search).
JS_STRINGS = ['Ivory', 'Obsidian', 'king', 'queen', 'rook', 'bishop', 'unicorn knight', 'pawn', 'piece',
    '{square}, move {piece} here', ', capture', ', empty', ', legal destination', 'Checkmate. {side} wins.', 'Check!',
    'Destinations and pieces outside the visible board', 'Saved on this device.', 'Saving is unavailable. Keep this page open to continue.',
    'Your cosmic position has been restored.', 'Your game has been restored.', 'Saved game could not be restored. A fresh board is ready.',
    'Draw by stalemate.', 'Obsidian will move when you return.', 'Obsidian is thinking…', 'Beyond the visible board · Your move.',
    'Your move · Ivory.', 'Draw by repetition.', 'Draw: insufficient material.', 'Draw.', 'That move is not available. Choose a highlighted square.',
    'Sound on', 'Sound off', 'Sound could not start. Turn sound off and on to retry.',
    'Jump between sections', 'Back to top', 'Previous section', 'Next section',
    '{n} matching article', '{n} matching articles', 'No articles found. Try another search.',
    'Last human to beat Obsidian', 'They left a message:', 'just now', 'No human has beaten Obsidian yet.', 'You beat Obsidian. Leave a message for the next human.',
    'Up to 30 characters', 'Post', 'Posting…', 'Posted. Obsidian is not amused.', 'Could not post. Try again in a moment.',
    'Keep it friendly, and no links or numbers.', 'Someone just posted. Try again in a moment.',
    'Share your victory', 'Winner’s name (optional)', 'Obsidian blinked first.', '{n} move', '{n} moves', 'Your move. Good luck.', 'Victory', 'I beat Obsidian in Cosmic Chess. Your move.', 'Today is {date}.']
# Text the build itself adds.
EXTRA = ['Language', 'Choose a language',
    'This page is a translation for your convenience. If it differs from the <a href="{url}">English version</a>, the English version prevails.']
VERSION = '20261130d'
MARK = re.compile(r'<!--i18n-->[\s\S]*?<!--/i18n-->')

def page_url(folder, page):
    path = '' if page == 'index.html' else page[:-len('index.html')]
    return '/' + ('' if folder == 'en' else folder + '/') + path

def head_block(page, lang, strings):
    links = ''.join(f'<link rel="alternate" hreflang="{h}" href="{SITE}{page_url(f, page)}">' for f, _, h, _, _ in LANGS)
    links += f'<link rel="alternate" hreflang="x-default" href="{SITE}{page_url("en", page)}">'
    data = json.dumps(strings, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    return (f'<!--i18n-->{links}<link rel="stylesheet" href="/assets/lang_switch.css?v={VERSION}">'
            f'<script>window.UNI_STR={data}</script><script src="/assets/i18n.js?v={VERSION}"></script><!--/i18n-->')

def switch_block(page, folder, tr):
    cur = next(l for l in LANGS if l[0] == folder)
    opts = ''.join(f'<a class="lang_option" href="{page_url(f, page)}" hreflang="{h}" lang="{hl}" data-lang="{f}" title="{name}" aria-label="{name}">{label}</a>'
                   for f, hl, h, label, name in LANGS if f != folder)
    lang_word = html.escape(tr('Language'))
    return (f'<!--i18n--><div class="lang_switch" data-lang="{folder}"><div class="lang_options" id="lang_options" role="group" aria-label="{html.escape(tr("Choose a language"))}">{opts}</div>'
            f'<button class="lang_current" type="button" aria-expanded="false" aria-controls="lang_options" aria-label="{lang_word}: {cur[4]}" title="{lang_word}: {cur[4]}">{cur[3]}</button></div><!--/i18n-->')

def inject(src, page, folder, tr):
    strings = {k: tr(k) for k in JS_STRINGS} if folder != 'en' else {}
    src = src.replace('</head>', head_block(page, next(l[1] for l in LANGS if l[0] == folder), strings) + '</head>', 1)
    return re.sub(r'</nav>(\s*)</header>', lambda m: switch_block(page, folder, tr) + '</nav>' + m.group(1) + '</header>', src, count=1)

def localize_links(src, folder):
    pre = '/' + folder
    src = re.sub(r'(href|src)="assets/', r'\1="/assets/', src)
    src = re.sub(r'url\(([\'"]?)assets/', r'url(\1/assets/', src)
    src = re.sub(r'href="/(?!/|assets/)', f'href="{pre}/', src)
    src = re.sub(r'(content|href)="' + re.escape(SITE) + r'/(?!assets/)', rf'\1="{SITE}{pre}/', src)
    return src

def main():
    sources = {p: MARK.sub('', open(f'{ROOT}/{p}', encoding='utf-8').read()) for p in PAGES}
    seen = {}
    for p, s in sources.items():
        for _, _, t in htmlseg.segments(s): seen.setdefault(t, p)
    json.dump(seen, open(f'{ROOT}/_i18n/source.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    for p, s in sources.items():  # English pages get the button and hreflang too.
        open(f'{ROOT}/{p}', 'w', encoding='utf-8').write(inject(s, p, 'en', lambda k: k))
    for folder, hl, _, _, _ in LANGS[1:]:
        path = f'{ROOT}/_i18n/{folder}.json'
        d = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
        missing = []
        def tr(k, d=d, missing=missing):
            v = d.get(k)
            if v is None:
                missing.append(k); return k
            return v
        for p, s in sources.items():
            segs = htmlseg.segments(s)
            out, last = [], 0
            for a, b, t in segs:
                out.append(s[last:a]); out.append(tr(t)); last = b
            out.append(s[last:])
            s2 = ''.join(out)
            s2 = re.sub(r'<html lang="en"', f'<html lang="{hl}"', s2, count=1)
            s2 = localize_links(s2, folder)
            if p in LEGAL:
                note = tr(EXTRA[2]).replace('{url}', page_url('en', p))
                s2 = re.sub(r'(</h1>)', r'\1<p class="legal_note">' + note.replace('\\', r'\\') + '</p>', s2, count=1)
            s2 = inject(s2, p, folder, tr)
            dest = f'{ROOT}/{folder}/{p}'
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            open(dest, 'w', encoding='utf-8').write(s2)
        for k in JS_STRINGS + EXTRA: tr(k)
        miss = sorted(set(missing))
        print(f'{folder}: {len(miss)} missing' + (': ' + ' | '.join(m[:40] for m in miss[:5]) if miss else ''))

if __name__ == '__main__':
    main()
