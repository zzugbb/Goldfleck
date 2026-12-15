"""Check Markdown and the production multi-page build without network access."""
import re
import sys
from xml.etree import ElementTree
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

root = Path(__file__).resolve().parents[1]
dist = root / 'dist'
prefix = '/' + sys.argv[1].strip('/') + '/' if len(sys.argv) > 1 and sys.argv[1].strip('/') else '/'
base = 'https://local.invalid' + prefix


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.meta = {}
        self.refs = []
        self.downloads = []
        self.ids = set()
        self.feed(path.read_text(encoding='utf-8'))

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == 'meta':
            self.meta[attrs.get('property') or attrs.get('name')] = attrs.get('content')
        if tag == 'link' and attrs.get('rel') == 'canonical':
            self.meta['canonical'] = attrs.get('href')
        if 'id' in attrs:
            self.ids.add(attrs['id'])
        for name in ('href', 'src', 'poster'):
            ref = attrs.get(name)
            if not ref:
                continue
            self.refs.append(ref)
            if tag == 'a' and 'download' in attrs and ref.lower().endswith('.glb'):
                self.downloads.append((ref, attrs['download'], attrs.get('id')))


def check_build():
    sources = [root / 'index.html', *sorted(root.glob('designs/*/index.html'))]
    pages = {dist / src.relative_to(root): Page(dist / src.relative_to(root)) for src in sources}
    refs = models = 0
    public = pages[dist / 'index.html'].meta['canonical']
    assert urlsplit(public).path == prefix and public.startswith('https://'), public
    assert prefix in Page(dist / '404.html').refs, '404 页面缺少返回目录的入口'
    locations = ElementTree.parse(dist / 'sitemap.xml').findall('.//{*}loc')
    assert sorted(loc.text for loc in locations) == sorted(urljoin(public, path.parent.relative_to(dist).as_posix() + '/') for path in pages)
    for path, page in pages.items():
        route = urljoin(base, path.relative_to(dist).as_posix())
        info = page.meta
        assert info['canonical'] == info['og:url'] == urljoin(public, path.parent.relative_to(dist).as_posix() + '/'), path
        assert info['description'] and info['description'] == info['og:description'] and info['og:title'], path
        assert info['og:image'].startswith(public) and (dist / info['og:image'][len(public):]).is_file(), path
        for ref in page.refs:
            uri = urlsplit(urljoin(route, ref))
            if uri.netloc != 'local.invalid':
                continue
            assert uri.path.startswith(prefix), (path, ref, '超出发布路径')
            target = dist / unquote(uri.path[len(prefix):])
            if target.is_dir():
                target /= 'index.html'
            assert target.is_file(), (path, ref, '缺少文件')
            if uri.fragment and target in pages:
                assert unquote(uri.fragment) in pages[target].ids, (path, ref, '缺少锚点')
            refs += 1
        source = root / path.relative_to(dist)
        original = Page(source).downloads
        assert len(original) == len(page.downloads), (source, '下载数量变化')
        for (src, name, original_id), (href, download, anchor) in zip(original, page.downloads):
            assert anchor == (original_id or 'glb-' + unquote(src)[2:-4]), (source, src, anchor)
            asset = dist / unquote(urlsplit(urljoin(route, href)).path[len(prefix):])
            assert name == download, (source, name, download)
            assert asset.read_bytes() == (source.parent / unquote(src)).read_bytes(), (source, href)
            models += 1
    sizes = {asset: asset.stat().st_size for asset in (dist / 'assets').glob('*.glb')}
    total = sum(sizes.values())
    print(f'{len(sizes)} 个 GLB 共 {total / 1e6:.2f} MB，单件最大 {max(sizes.values(), default=0) / 1e6:.2f} MB')
    for asset, size in sizes.items():
        if size > 50_000_000:
            print(f'::warning::{asset.name} 超过 50 MB，请复核预览加载和压缩情况')
    print(f'{len(pages)} 个页面，{refs} 处同站引用，{models} 个 GLB 下载与源文件一致')


def check_docs():
    docs = [*root.glob('*.md'), *root.glob('designs/**/*.md'), *root.glob('docs/**/*.md'), *root.glob('.github/**/*.md')]
    links = 0
    for doc in docs:
        body = re.sub(r'^```.*?^```[^\n]*', '', doc.read_text(encoding='utf-8'), flags=re.M | re.S)
        # Inline HTML examples in code spans aren't links in the rendered document.
        body = re.sub(r'(`+)[^`\n]*?\1', '', body)
        for href in re.findall(r'\]\(<?([^()\s<>]+)>?(?:\s+"[^"]*")?\)|<(?:img|a)\b[^>]*?\b(?:src|href)="([^"]+)"', body):
            uri = urlsplit(href[0] or href[1])
            if uri.netloc or uri.scheme:
                continue
            target = doc.parent / unquote(uri.path) if uri.path else doc
            assert target.exists(), (doc, href)
            if uri.fragment and target.suffix == '.md':
                headings = re.findall(r'^#{1,6}\s+(.+?)\s*#*$', target.read_text(encoding='utf-8'), re.M)
                anchors = {re.sub(r'[^\w\- ]', '', h.lower()).replace(' ', '-') for h in headings}
                assert unquote(uri.fragment).lower() in anchors, (doc, href, '缺少小节')
            links += 1
    print(f'{len(docs)} 份 Markdown，{links} 个仓库内链接和锚点')


if __name__ == '__main__':
    check_build()
    check_docs()
