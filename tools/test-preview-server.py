"""Regression checks for switching checkouts on the same local preview port."""
import http.client
import threading
import unittest
from functools import partial
from serve import PreviewHandler, PreviewServer, ROOT


class QuietHandler(PreviewHandler):
    def log_message(self, *args):
        pass


class PreviewCacheTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = PreviewServer(('127.0.0.1', 0), partial(QuietHandler, directory=ROOT / 'web'))
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def request(self, path, method='GET', etag=False):
        connection = http.client.HTTPConnection(*self.server.server_address)
        headers = {'If-Modified-Since': 'Wed, 31 Dec 2098 23:59:59 GMT'}
        if etag:
            headers['If-None-Match'] = '"old-checkout"'
        connection.request(method, path, headers=headers)
        response = connection.getresponse()
        result = response.status, dict(response.getheaders()), response.read()
        connection.close()
        return result

    def test_source_and_maps_ignore_previous_checkout_cache(self):
        for path in ('/', '/game/', '/game/level.mjs', '/maps/7.json', '/vendor/three/three.module.js',
                     '/tools/level-editor/?map=7', '/tools/level-editor/isometric.mjs'):
            with self.subTest(path=path):
                status, headers, body = self.request(path)
                self.assertEqual(status, 200)
                self.assertEqual(headers.get('Cache-Control'), 'no-store')
                self.assertTrue(body)
        self.assertIn(b'compileDesign', self.request('/game/level.mjs')[2])

    def test_game_launch_uses_its_own_module_namespace(self):
        self.assertIn(b"location.replace('./game/'", self.request('/')[2])
        self.assertIn(b'src="game/preview.mjs"', self.request('/game/')[2])
        self.assertIn(b"href='/game/?map='", self.request('/tools/level-editor/isometric.mjs')[2])
        for path in ('/preview.mjs', '/level.mjs', '/maps/7.map', '/view-palette.bin'):
            with self.subTest(path=path):
                self.assertEqual(self.request(path)[0], 404)

    def test_head_also_returns_current_source_headers(self):
        status, headers, body = self.request('/game/level.mjs', 'HEAD', etag=True)
        self.assertEqual(status, 200)
        self.assertEqual(headers.get('Cache-Control'), 'no-store')
        self.assertFalse(body)

    def test_large_art_assets_can_still_be_revalidated(self):
        status, headers, body = self.request('/isometric-textures/ground112/color.png')
        self.assertEqual(status, 304)
        self.assertNotIn('Cache-Control', headers)
        self.assertFalse(body)


if __name__ == '__main__':
    unittest.main()
