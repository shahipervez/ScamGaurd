"""The only door to other people's web servers.

A pasted link could point at our own database, a cloud metadata address or a file that never ends. So:
only http and https on ports 80 and 443, every address the name resolves to must be public, we connect to the
exact address we checked (a second DNS answer cannot swap it), every redirect is checked again, and there is a
hard limit on size and on total time.
"""
import http.client
import ipaddress
import socket
import ssl
import threading
import time
import zlib
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FutureTimeout
from dataclasses import dataclass, field
from urllib.parse import urljoin, urlsplit

import certifi
from django.conf import settings

_tls = ssl.create_default_context(cafile=certifi.where())
_dns = ThreadPoolExecutor(8, thread_name_prefix="dns")
NAT64 = ipaddress.ip_network("64:ff9b::/96")


class FetchError(Exception):
    """The page could not be read. `kind`: blocked, dns, timeout, certificate, too_many_redirects, connection."""

    def __init__(self, kind, message=""):
        super().__init__(message or kind)
        self.kind = kind


@dataclass
class Page:
    url: str
    status: int
    headers: dict
    body: bytes
    truncated: bool = False
    hops: list = field(default_factory=list)

    @property
    def text(self):
        charset = self.headers.get("content-type", "").lower().partition("charset=")[2].split(";")[0].strip(' "') or "utf-8"
        try:
            return self.body.decode(charset, "replace")
        except LookupError:
            return self.body.decode("utf-8", "replace")


def is_public(address: str) -> bool:
    try:
        ip = ipaddress.ip_address(address.split("%")[0])
    except ValueError:
        return False
    if ip.version == 6:
        inner = ip.ipv4_mapped or ip.sixtofour or (ip.teredo[1] if ip.teredo else None)
        if inner is None and ip in NAT64:
            inner = ipaddress.ip_address(int(ip) & 0xFFFFFFFF)
        if inner is not None:
            return is_public(str(inner))
        if int(ip) >> 32 == 0:  # ::a.b.c.d, the old IPv4-compatible form
            return False
    return ip.is_global and not (ip.is_multicast or ip.is_reserved or ip.is_unspecified or ip.is_loopback or ip.is_link_local)


def resolve(host, port, timeout=3.0):
    """Addresses for a host, only if every one of them is public."""
    try:
        infos = _dns.submit(socket.getaddrinfo, host, port, type=socket.SOCK_STREAM).result(timeout)
    except FutureTimeout as e:
        raise FetchError("timeout", "The name lookup took too long.") from e
    except (OSError, UnicodeError) as e:
        raise FetchError("dns", "That address does not exist.") from e
    addresses = list(dict.fromkeys(i[4][0] for i in infos))
    if not addresses or not all(is_public(a) for a in addresses):
        raise FetchError("blocked", "That address is not on the public internet.")
    return sorted(addresses, key=lambda a: ":" in a)  # IPv4 first: many hosts have no IPv6 route


def check_url(url):
    parts = urlsplit(url)
    try:
        port = parts.port
    except ValueError as e:
        raise FetchError("blocked", "Bad port.") from e
    if parts.scheme not in {"http", "https"} or not parts.hostname:
        raise FetchError("blocked", "Only web links can be opened.")
    if parts.username is not None or parts.password is not None:
        raise FetchError("blocked", "Links with a user name are not opened.")
    if port not in {None, 80, 443}:
        raise FetchError("blocked", "Only normal web ports are allowed.")
    return parts, port or (443 if parts.scheme == "https" else 80)


def _one(url, deadline, max_bytes, headers):
    parts, port = check_url(url)
    host = parts.hostname.encode("idna").decode() if not parts.hostname.isascii() else parts.hostname
    left = deadline - time.monotonic()
    if left <= 0:
        raise FetchError("timeout")
    address = resolve(host, port, min(3.0, left))[0]
    conn = http.client.HTTPConnection(host, port, timeout=max(0.1, deadline - time.monotonic()))
    sock = None

    def cut():  # a server that drips one byte at a time never trips a normal socket timeout
        try:
            sock and sock.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass
    timer = threading.Timer(max(0.1, deadline - time.monotonic()), cut)
    timer.daemon = True
    try:
        sock = socket.create_connection((address, port), max(0.1, min(4.0, deadline - time.monotonic())))
        timer.start()
        sock.settimeout(max(0.1, deadline - time.monotonic()))
        if parts.scheme == "https":
            sock = _tls.wrap_socket(sock, server_hostname=host)
        conn.sock = sock
        path = (parts.path or "/") + (f"?{parts.query}" if parts.query else "")
        path = "".join(c if "!" <= c <= "~" else "".join(f"%{b:02X}" for b in c.encode()) for c in path)
        conn.request("GET", path, headers={"User-Agent": settings.CRAWLER_USER_AGENT, "Accept-Encoding": "gzip", "Accept": "*/*",
                                           "Connection": "close", **headers})
        res = conn.getresponse()
        head = {k.lower(): v for k, v in res.getheaders()}
        if res.status in {301, 302, 303, 307, 308} and head.get("location"):
            return Page(url, res.status, head, b"")
        body, cut_short = _read(res, max_bytes, head.get("content-encoding", "").lower())
        return Page(url, res.status, head, body, cut_short)
    except ssl.SSLCertVerificationError as e:
        raise FetchError("certificate", e.verify_message) from e
    except TimeoutError as e:
        raise FetchError("timeout") from e
    except (OSError, http.client.HTTPException, zlib.error) as e:
        kind = "timeout" if time.monotonic() >= deadline else "connection"
        raise FetchError(kind, type(e).__name__) from e
    finally:
        timer.cancel()
        conn.close()
        if sock:
            sock.close()


def _read(res, max_bytes, encoding):
    unzip = zlib.decompressobj(47) if encoding in {"gzip", "deflate"} else None
    out = bytearray()
    raw = 0
    while len(out) < max_bytes:
        chunk = res.read1(16384)
        if not chunk:
            return bytes(out), False
        raw += len(chunk)
        out += unzip.decompress(chunk, max_bytes - len(out)) if unzip else chunk
        if raw > max_bytes:
            break
    return bytes(out[:max_bytes]), True


def fetch(url, *, timeout=6.0, max_bytes=256 * 1024, max_redirects=4, headers=None) -> Page:
    deadline = time.monotonic() + timeout
    hops = []
    for _ in range(max_redirects + 1):
        page = _one(url, deadline, max_bytes, headers or {})
        hops.append(url)
        if not (300 <= page.status < 400 and page.headers.get("location")):
            page.hops = hops
            return page
        url = urljoin(url, page.headers["location"].strip())
        check_url(url)
    raise FetchError("too_many_redirects")
