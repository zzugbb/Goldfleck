"""Verify the local build and docs, or compare a live Pages release with the build."""
import hashlib
import json
import os
import re
import subprocess
import sys
import time
from html.parser import HTMLParser
from http.client import HTTPException
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
from urllib.request import urlopen
from xml.etree import ElementTree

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


def check_build(changes):
    # Match Pages paths exactly even on a case-insensitive macOS volume.
    files = {path for path in dist.rglob('*') if path.is_file()}
    sources = [root / 'index.html', *sorted(root.glob('designs/*/index.html'))]
    pages = {dist / src.relative_to(root): Page(dist / src.relative_to(root)) for src in sources}
    refs = 0
    downloads = []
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
        assert info['og:image'].startswith(public) and (dist / info['og:image'][len(public):]) in files, path
        for ref in page.refs:
            uri = urlsplit(urljoin(route, ref))
            if uri.netloc != 'local.invalid':
                continue
            assert uri.path.startswith(prefix), (path, ref, '超出发布路径')
            target = dist / unquote(uri.path[len(prefix):])
            if target.is_dir():
                target /= 'index.html'
            assert target in files, (path, ref, '缺少文件或路径大小写不符')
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
            downloads.append((asset, path, (source.parent / unquote(src)).relative_to(root)))
    sizes = {asset: asset.stat().st_size for asset in (dist / 'assets').glob('*.glb')}
    total = sum(sizes.values())
    print(f'{len(sizes)} 个 GLB 共 {total / 1e6:.2f} MB，单件最大 {max(sizes.values(), default=0) / 1e6:.2f} MB')
    for asset, size in sizes.items():
        if size > 50_000_000:
            print(f'::warning::{asset.name} 超过 50 MB，请复核预览加载和压缩情况')
    print(f'{len(pages)} 个页面，{refs} 处同站引用，{len(downloads)} 个 GLB 下载与源文件一致')

    if os.environ.get('GITHUB_OUTPUT'):
        select_samples(pages, downloads, changes)


def select_samples(pages, downloads, changes):
    # Prefer changed models and new works. Ignore deleted pages, docs and tests.
    def priority(path):
        return path.suffix != '.glb', changes[path] != 'A', path.name == 'design.ts', path

    changed = []
    for path in sorted(changes, key=priority):
        if len(path.parts) < 3 or path.suffix == '.md' or '.test.' in path.name:
            continue
        work = dist / path.parts[0] / path.parts[1] / 'index.html'
        if work in pages and work not in changed:
            changed.append(work)

    # Download one small file, even when the changed work only ships a large model.
    small = [item for item in downloads if item[0].stat().st_size <= 8_000_000]
    model, owner, _ = min(small or downloads, key=lambda item: (
        item[2] not in changes, item[1] not in changed[:2], item[1] not in changed, item[0].stat().st_size))
    render = [p.parent.name for p in changed if any((root / p.parent.relative_to(dist)).glob('*.glb'))][:3]
    if not render:
        render = [owner.parent.name]

    works = list(dict.fromkeys([*changed[:2], owner]))
    sample = [dist / 'index.html', dist / 'sitemap.xml', dist / '404.html', *works, model]
    for path in [dist / 'index.html', *works]:
        route = urljoin(base, path.relative_to(dist).as_posix())
        assets = {}
        for ref in pages[path].refs:
            uri = urlsplit(urljoin(route, ref))
            if uri.netloc == 'local.invalid' and uri.path.endswith(('.js', '.css')):
                asset = dist / unquote(uri.path[len(prefix):])
                assets.setdefault(asset.suffix, asset)
        assert '.js' in assets and '.css' in assets, (path, '缺少发布抽查所需的脚本或样式')
        sample.extend(assets.values())
    manifest = {}
    for path in sample:
        route = path.relative_to(dist).as_posix().removesuffix('index.html')
        manifest[route] = hashlib.sha256(path.read_bytes()).hexdigest()
    print('发布抽查作品 ' + '、'.join(p.parent.name for p in works) + '，下载 ' + model.name)
    with open(os.environ['GITHUB_OUTPUT'], 'a') as output:
        print('sample=' + json.dumps(manifest), file=output)
        print('render=' + ','.join(render), file=output)


def check_live(url):
    sample = json.loads(os.environ['PAGES_SAMPLE'])
    assert '' in sample and 'sitemap.xml' in sample
    url = url.rstrip('/') + '/'
    for path, digest in sample.items():
        target = urljoin(url, path)
        assert target.startswith(url), target
        for attempt in range(6):
            try:
                with urlopen(target + '?check=' + digest[:12] + '-' + str(attempt), timeout=12) as response:
                    if hashlib.sha256(response.read()).hexdigest() != digest:
                        raise ValueError('内容与本次构建不一致')
                break
            except (OSError, ValueError, HTTPException) as error:
                print(f'{target} 第 {attempt + 1} 次检查失败，{error}', flush=True)
                if attempt == 5:
                    raise
                time.sleep(10)
    print(f'线上 {len(sample)} 项与本次构建逐字节一致，覆盖首页、作品页、站点地图、404、脚本、样式及 GLB 下载')


def check_changes(revision):
    changes = {}
    if not revision or not revision.strip('0'):
        return changes

    def git(*args):
        return subprocess.check_output(['git', *args], cwd=root, text=True).strip()

    try:
        diff = git('diff', '--no-renames', '--name-status', '-z', revision, 'HEAD', '--', 'designs/')
        fields = diff.split('\0')
        changes = {Path(name): status for status, name in zip(fields[::2], fields[1::2])}
        affected = set()
        delta = 0
        for path, status in changes.items():
            folder = Path(*path.parts[:2])
            if len(path.parts) >= 3 and path.name != 'design.ts' and path.suffix in {'.html', '.ts', '.css', '.glb'}:
                if (root / folder / 'index.html').exists() and folder / 'cover.jpg' not in changes:
                    affected.add(folder.name)
            if path.suffix == '.glb':
                old = 0 if status == 'A' else int(git('cat-file', '-s', f'{revision}:{path}'))
                new = 0 if status == 'D' else (root / path).stat().st_size
                delta += new - old
                if old and new - old >= max(1_000_000, old * 0.2):
                    print(f'::warning::{path} 从 {old / 1e6:.2f} MB 增至 {new / 1e6:.2f} MB')
        print(f'相对 {revision[:7]}，GLB 源文件合计变化 {delta / 1e6:+.2f} MB')
        if affected:
            print('::notice::作品有改动但封面未更新，请按需复核 ' + '、'.join(sorted(affected)))
    except subprocess.CalledProcessError:
        print('::warning::无法读取比较基线，跳过体积变化与封面更新提醒')
    return changes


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
    if sys.argv[1:2] == ['--live']:
        check_live(sys.argv[2])
    else:
        check_build(check_changes(os.environ.get('BASE_SHA')))
        check_docs()
