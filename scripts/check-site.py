"""Check Markdown and the production multi-page build without network access."""
import re
import sys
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
        self.refs = []
        self.downloads = []
        self.ids = set()
        self.feed(path.read_text(encoding='utf-8'))

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if 'id' in attrs:
            self.ids.add(attrs['id'])
        for name in ('href', 'src', 'poster'):
            ref = attrs.get(name)
            if not ref:
                continue
            self.refs.append(ref)
            if tag == 'a' and 'download' in attrs and ref.lower().endswith('.glb'):
                self.downloads.append((ref, attrs['download']))


def check_build():
    sources = [root / 'index.html', *sorted(root.glob('designs/*/index.html'))]
    pages = {dist / src.relative_to(root): Page(dist / src.relative_to(root)) for src in sources}
    refs = models = 0
    for path, page in pages.items():
        route = urljoin(base, path.relative_to(dist).as_posix())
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
        for (src, name), (href, download) in zip(original, page.downloads):
            asset = dist / unquote(urlsplit(urljoin(route, href)).path[len(prefix):])
            assert name == download, (source, name, download)
            assert asset.read_bytes() == (source.parent / unquote(src)).read_bytes(), (source, href)
            models += 1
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
