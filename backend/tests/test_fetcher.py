import gzip
import http.server
import socket
import threading
import time

import pytest

from core import fetcher
from core.fetcher import FetchError, fetch, is_public


@pytest.mark.parametrize("ip", [
    "127.0.0.1", "10.0.0.5", "172.16.3.4", "192.168.1.1", "169.254.169.254", "0.0.0.0", "100.64.0.1", "224.0.0.1", "255.255.255.255",
    "::1", "::", "fe80::1", "fc00::1", "fd12::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::", "::7f00:1",
    "ff02::1", "198.18.0.1", "192.0.2.4", "240.0.0.1", "nonsense"])
def test_private_addresses_are_not_public(ip):
    assert not is_public(ip)


@pytest.mark.parametrize("ip", ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111", "64:ff9b::808:808"])
def test_public_addresses(ip):
    assert is_public(ip)


@pytest.mark.parametrize("url", [
    "http://127.0.0.1/", "http://localhost/", "http://[::1]/", "http://169.254.169.254/latest/meta-data/", "http://2130706433/",
    "http://0x7f.1/", "http://user:pw@example.com/", "http://example.com:5432/", "http://example.com:99999/", "file:///etc/passwd",
    "gopher://example.com/", "ftp://example.com/", "//example.com"])
def test_blocked_urls(url):
    with pytest.raises(FetchError) as e:
        fetch(url)
    assert e.value.kind in {"blocked", "dns"}


def test_blocked_when_only_one_of_the_addresses_is_private(monkeypatch):
    monkeypatch.setattr(socket, "getaddrinfo", lambda *a, **k: [(2, 1, 6, "", ("8.8.8.8", 80)), (2, 1, 6, "", ("10.0.0.1", 80))])
    with pytest.raises(FetchError, match="public"):
        fetch("http://mixed.example/")


class Site(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        if self.path == "/to-private":
            self.send_response(302)
            self.send_header("Location", "http://10.0.0.1/admin")
            self.end_headers()
        elif self.path == "/to-file":
            self.send_response(302)
            self.send_header("Location", "file:///etc/passwd")
            self.end_headers()
        elif self.path == "/loop":
            self.send_response(302)
            self.send_header("Location", "/loop")
            self.end_headers()
        elif self.path == "/big":
            self.send_response(200)
            self.end_headers()
            try:
                for _ in range(400):
                    self.wfile.write(b"x" * 65536)
            except OSError:
                pass
        elif self.path == "/bomb":
            self.send_response(200)
            self.send_header("Content-Encoding", "gzip")
            self.end_headers()
            self.wfile.write(gzip.compress(b"0" * 20_000_000))
        elif self.path == "/drip":
            self.send_response(200)
            self.end_headers()
            try:
                for _ in range(100):
                    self.wfile.write(b".")
                    self.wfile.flush()
                    time.sleep(0.1)
            except OSError:
                pass
        else:
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(f"নমস্কার {self.headers['Host']}".encode())


@pytest.fixture
def site(monkeypatch):
    """A local server that the fetcher believes is the public site `shop.example`."""
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Site)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    asked = []
    monkeypatch.setattr(socket, "getaddrinfo", lambda host, *a, **k: [
        (2, 1, 6, "", ("93.184.216.34" if host == "shop.example" else host, 80))])

    def connect(address, timeout=None):
        asked.append(address)
        sock = socket.socket()
        sock.settimeout(timeout)
        sock.connect(("127.0.0.1", server.server_port))
        return sock
    monkeypatch.setattr(fetcher.socket, "create_connection", connect)
    yield asked
    server.shutdown()


def test_connects_to_the_address_it_checked(site):
    page = fetch("http://shop.example/")
    assert page.status == 200 and page.text == "নমস্কার shop.example"
    assert site == [("93.184.216.34", 80)]


@pytest.mark.parametrize("path,kind", [("/to-private", "blocked"), ("/to-file", "blocked"), ("/loop", "too_many_redirects")])
def test_redirects_are_checked_again(site, path, kind):
    with pytest.raises(FetchError) as e:
        fetch("http://shop.example" + path)
    assert e.value.kind == kind and ("10.0.0.1", 80) not in site


@pytest.mark.parametrize("path", ["/big", "/bomb"])
def test_size_limit(site, path):
    page = fetch("http://shop.example" + path, max_bytes=100_000)
    assert len(page.body) == 100_000 and page.truncated


def test_total_time_limit(site):
    start = time.monotonic()
    try:
        fetch("http://shop.example/drip", timeout=1)
    except FetchError as e:
        assert e.kind in {"timeout", "connection"}
    assert time.monotonic() - start < 2.5
