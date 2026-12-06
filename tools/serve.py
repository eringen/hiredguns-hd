"""Serve the standalone game."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
import argparse
from pathlib import Path

class PreviewServer(ThreadingHTTPServer):
    request_queue_size = 128


parser = argparse.ArgumentParser()
parser.add_argument("--port", type=int, default=8000)
parser.add_argument("--bind", default="0.0.0.0")
args = parser.parse_args()
PreviewServer((args.bind, args.port), partial(SimpleHTTPRequestHandler, directory=Path(__file__).resolve().parents[1] / "web")).serve_forever()
