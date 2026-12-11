#!/usr/bin/env python3
"""يبني ملفات بيانات مختصرة لصفحة AlameeereFullLive (قنوات/أفلام/مسلسلات) لتحميل سريع."""
import json, os, re, sys, urllib.parse, urllib.request, gzip

DNS = os.environ.get('XT_DNS', 'http://foxbleu.org:8789')
USER = os.environ.get('XT_USER', 'ludovic')
PASS = os.environ.get('XT_PASS', '8333')
PROXY = os.environ.get('XT_PROXY', 'https://y.m737217130.workers.dev/?url=')
OUT = os.environ.get('OUT_DIR', os.path.join(os.path.dirname(__file__), '..', 'docs', 'data'))

def get(action):
    u = f"{DNS}/player_api.php?username={USER}&password={PASS}&action={action}"
    req = urllib.request.Request(PROXY + urllib.parse.quote(u, safe=''), headers={'Accept-Encoding': 'gzip', 'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=120) as r:
        b = r.read()
        if r.headers.get('Content-Encoding') == 'gzip': b = gzip.decompress(b)
    return json.loads(b)

FIELDS = {
    'live': ('get_live_streams', ['num', 'name', 'stream_id', 'stream_icon', 'category_id']),
    'movies': ('get_vod_streams', ['name', 'stream_id', 'stream_icon', 'category_id', 'container_extension']),
    'series': ('get_series', ['name', 'series_id', 'cover', 'category_id']),
}
CATS = {'live': 'get_live_categories', 'movies': 'get_vod_categories', 'series': 'get_series_categories'}

def main():
    os.makedirs(OUT, exist_ok=True)
    meta = {}
    for key, (action, fields) in FIELDS.items():
        rows = get(action)
        if not isinstance(rows, list) or not rows:
            print('empty', key); sys.exit(1)
        # صيغة أعمدة مختصرة + اختصار بادئات روابط الصور
        prefixes = []
        def pic(u):
            u = str(u or '')
            if not u: return ''
            u = re.sub(r'^https://image\.tmdb\.org/t/p/[^/]+/', 'https://image.tmdb.org/t/p/w185/', u)
            i = max(u.rfind('/'), 0) + 1
            pre, rest = u[:i], u[i:]
            if pre not in prefixes: prefixes.append(pre)
            return f"{prefixes.index(pre)}|{rest}"
        icon_f = 'cover' if key == 'series' else 'stream_icon'
        rowsc = []
        for r in rows:
            row = []
            for fld in fields:
                v = r.get(fld)
                if fld == icon_f: v = pic(v)
                elif fld == 'category_id': v = str(v or '')
                elif v is None: v = ''
                row.append(v)
            rowsc.append(row)
        slim = rowsc
        cats = [{'category_id': c.get('category_id'), 'category_name': c.get('category_name')} for c in get(CATS[key])]
        with open(os.path.join(OUT, f'{key}.json'), 'w', encoding='utf-8') as f:
            json.dump({'f': fields, 'p': prefixes, 'icon': icon_f, 'r': rowsc, 'cats': cats}, f, ensure_ascii=False, separators=(',', ':'))
        meta[key] = len(slim)
        print(key, len(slim))
    import time
    meta['updated'] = int(time.time())
    with open(os.path.join(OUT, 'meta.json'), 'w') as f: json.dump(meta, f)

if __name__ == '__main__':
    main()
