"""Browser-facing defences shared by every HTTP and WebSocket handler.

* ``origin_allowed`` refuses cross-site WebSocket handshakes, which would
  otherwise ride the victim's login cookie (cross-site WebSocket hijacking).
* ``ContentSecurityPolicy`` is a Tornado output transform that adds a
  Content-Security-Policy to every HTML response.  Templates mark their inline
  bootstrap scripts with ``nonce="{{ csp_nonce() }}"`` (the ``ui_methods``
  entry below); any other inline script or third-party script is refused.

'unsafe-eval' stays because the WebTiles protocol delivers game code as
strings (``client-transport.js`` evaluates them, and jQuery 1.8 runs scripts
inside game HTML through eval).  Inline style attributes are allowed because
the templates and game HTML use them throughout.
"""
import re
import secrets
from urllib.parse import urlsplit

import tornado.web

_SAFE_HOST = re.compile(r"^[A-Za-z0-9.\-]+(:[0-9]{1,5})?$|^\[[0-9A-Fa-f:.]+\](:[0-9]{1,5})?$")


def origin_allowed(origin, request, allowed_origins=()):
    """True when ``origin`` is the server's own origin or explicitly allowed.

    The browser's Origin is compared with the Host the request was sent to;
    reverse proxies must pass Host through unchanged (Caddy does by default).
    """
    if not origin:
        return False
    if origin.rstrip("/").lower() in {o.rstrip("/").lower() for o in allowed_origins}:
        return True
    host = (request.headers.get("Host") or "").lower()
    return bool(host) and urlsplit(origin).netloc.lower() == host


def csp_nonce(handler):
    """The per-response script nonce, created on first use."""
    request = handler.request
    nonce = getattr(request, "csp_nonce", None)
    if nonce is None:
        nonce = request.csp_nonce = secrets.token_urlsafe(18)
    return nonce


def content_security_policy(nonce=None, host=""):
    scripts = "script-src 'self' 'unsafe-eval'"
    if nonce:
        scripts += " 'nonce-%s'" % nonce
    sockets = "connect-src 'self'"
    if _SAFE_HOST.match(host or ""):
        # Older Safari releases do not let 'self' match ws:/wss: URLs.
        sockets += " ws://%s wss://%s" % (host, host)
    return "; ".join([
        "default-src 'self'",
        scripts,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "font-src 'self' data:",
        "media-src 'self' data: blob:",
        "worker-src 'self' blob:",
        sockets,
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ])


class ContentSecurityPolicy(tornado.web.OutputTransform):
    """Adds the policy to HTML responses that do not already carry one."""

    def __init__(self, request):
        super().__init__(request)
        self.request = request

    def transform_first_chunk(self, status_code, headers, chunk, finishing):
        content_type = headers.get("Content-Type", "")
        if content_type.startswith("text/html") and "Content-Security-Policy" not in headers:
            headers["Content-Security-Policy"] = content_security_policy(
                getattr(self.request, "csp_nonce", None), self.request.headers.get("Host", ""))
        return status_code, headers, chunk


ui_methods = {"csp_nonce": csp_nonce}
