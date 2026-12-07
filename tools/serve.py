"""Serve the standalone game."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
import argparse
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
EDITOR = ROOT / 'tools' / 'level-editor'

class PreviewHandler(SimpleHTTPRequestHandler):
    def fresh_source(self):
        route = urlsplit(self.path).path
        return route.endswith('/') or Path(route).suffix.lower() in ('.html', '.js', '.mjs', '.json')

    def send_head(self):
        if self.fresh_source():
            # Different checkouts can reuse a URL with an older file timestamp.
            # A 304 based on the previous checkout would retain incompatible code.
            for header in ('If-Modified-Since', 'If-None-Match'):
                if header in self.headers:
                    del self.headers[header]
        return super().send_head()

    def end_headers(self):
        if self.fresh_source():
            self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def translate_path(self, path):
        route = urlsplit(path).path
        if route.startswith('/tools/level-editor/'):
            # Only the editor's flat, public source directory is exposed.
            name = route.removeprefix('/tools/level-editor/') or 'index.html'
            if '/' not in name and name.endswith(('.mjs', '.html', '.css')) and not name.startswith('.'):
                return str(EDITOR / name)
            return str(ROOT / 'web' / '__not_found__')
        return super().translate_path(path)

    def do_GET(self):
        if urlsplit(self.path).path in ('/isometric.html', '/tools/level-editor'):
            query = urlsplit(self.path).query
            self.send_response(302)
            self.send_header('Location', '/tools/level-editor/' + ('?' + query if query else ''))
            self.end_headers()
            return
        super().do_GET()

class PreviewServer(ThreadingHTTPServer):
    request_queue_size = 128


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--bind", default="0.0.0.0")
    args = parser.parse_args()
    PreviewServer((args.bind, args.port), partial(PreviewHandler, directory=ROOT / 'web')).serve_forever()
