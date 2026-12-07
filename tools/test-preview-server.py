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
        for path in ('/', '/level.mjs', '/maps/7.json', '/vendor/three/three.module.js',
                     '/tools/level-editor/?map=7', '/tools/level-editor/isometric.mjs'):
            with self.subTest(path=path):
                status, headers, body = self.request(path)
                self.assertEqual(status, 200)
                self.assertEqual(headers.get('Cache-Control'), 'no-store')
                self.assertTrue(body)
        self.assertIn(b'compileDesign', self.request('/level.mjs')[2])

    def test_head_also_returns_current_source_headers(self):
        status, headers, body = self.request('/level.mjs', 'HEAD', etag=True)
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
