"""Finds the translatable pieces of an HTML page without re-serializing it.

A segment is either the inner HTML of an element that holds only text and inline
markup (kept with its tags), a bare text run inside a mixed element, or a
translatable attribute value. Each segment remembers its exact span in the source,
so a page can be rebuilt by swapping spans and nothing else changes.
"""
import re

VOID = {'br','img','input','meta','link','hr','source','wbr','area','col','embed','param','track'}
RAW = {'script','style','svg','textarea','code','pre'}
INLINE = {'a','strong','b','em','i','span','br','small','abbr','sup','sub','kbd','mark','time','u','s','wbr','q','cite'}
TEXT_BLOCKS = {'p','h1','h2','h3','h4','h5','h6','li','dt','dd','td','th','label','figcaption','summary','button','a','span','title','small','strong','b','em','option','caption','blockquote','legend','i'}
ATTRS = {'alt','aria-label','title','placeholder'}
META_KEYS = {'description','og:title','og:description','twitter:title','twitter:description','og:image:alt'}
TOKEN = re.compile(r'<!--[\s\S]*?-->|<!DOCTYPE[^>]*>|</?([a-zA-Z][\w:-]*)((?:[^>"\']|"[^"]*"|\'[^\']*\')*)>|[^<]+|<', re.I)
ATTR = re.compile(r'([\w:-]+)\s*=\s*("([^"]*)"|\'([^\']*)\')')
LETTER = re.compile(r'[^\W\d_]', re.U)

class Node:
    def __init__(s, tag, start, inner_start, parent):
        s.tag, s.start, s.inner_start, s.parent = tag, start, inner_start, parent
        s.children, s.inner_end = [], None

def parse(src):
    root = Node('#root', 0, 0, None); root.inner_end = len(src)
    cur, attrs, i = root, [], 0
    while i < len(src):
        m = TOKEN.match(src, i)
        tok = m.group(0)
        tag = (m.group(1) or '').lower()
        if tok.startswith('</') and tag:
            n = cur
            while n is not root and n.tag != tag: n = n.parent
            if n is not root:
                n.inner_end = m.start(); cur = n.parent
        elif tag and not tok.startswith('<!'):
            for a in ATTR.finditer(m.group(2) or ''):
                val = a.group(3) if a.group(3) is not None else a.group(4)
                vstart = m.start(2) + a.start(2) + 1
                attrs.append((tag, a.group(1).lower(), val, vstart, vstart + len(val), m.group(2)))
            if tag in RAW and not tok.endswith('/>'):
                end = re.compile(r'</' + tag + r'\s*>', re.I).search(src, m.end())
                i = end.end() if end else len(src)
                if tag == 'svg':
                    n = Node(tag, m.start(), m.end(), cur); n.inner_end = end.start(); cur.children.append(n)
                continue
            n = Node(tag, m.start(), m.end(), cur); cur.children.append(n)
            if tag in VOID or tok.endswith('/>'):
                n.inner_end = m.end()
            else:
                cur = n
        elif not tag and not tok.startswith('<'):
            cur.children.append(('text', m.start(), m.end()))
        i = m.end()
    return root, attrs

def pure(n):
    for c in n.children:
        if isinstance(c, tuple): continue
        if c.tag not in INLINE or not pure(c): return False
    return True

def segments(src):
    """Returns [(start, end, text)] for every translatable span, in document order."""
    root, attrs = parse(src)
    out = []
    def walk(n, in_head):
        for c in n.children:
            if isinstance(c, tuple):
                t = src[c[1]:c[2]]
                if LETTER.search(t) and n.tag not in ('#root','html','head'):
                    lead = len(t) - len(t.lstrip()); trail = len(t.rstrip())
                    out.append((c[1] + lead, c[1] + trail, t.strip()))
                continue
            if c.tag in ('svg',) or c.inner_end is None: continue
            inner = src[c.inner_start:c.inner_end]
            outside = re.sub(r'<a\b[\s\S]*?</a>', '', inner) if '<a' in inner else inner
            if c.tag in TEXT_BLOCKS and pure(c) and LETTER.search(re.sub(r'<[^>]*>', '', outside)):
                lead = len(inner) - len(inner.lstrip()); trail = len(inner.rstrip())
                out.append((c.inner_start + lead, c.inner_start + trail, inner.strip()))
            else:
                walk(c, in_head or c.tag == 'head')
    walk(root, False)
    for tag, name, val, s, e, raw in attrs:
        if not LETTER.search(val): continue
        if name in ATTRS or (tag == 'meta' and name == 'content' and re.search(r'(name|property)\s*=\s*"(' + '|'.join(META_KEYS) + ')"', raw)):
            out.append((s, e, val))
    out.sort()
    return out
