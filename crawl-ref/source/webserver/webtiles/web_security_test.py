"""The login cookie stays out of page script, and HTML carries a CSP."""
import time
from unittest.mock import Mock, patch
from urllib.parse import quote

import tornado.web
from tornado.template import DictLoader
from tornado.testing import AsyncHTTPTestCase

from webtiles import auth, web_security
from webtiles.auth_http import SessionHandler

XSRF = "2|00000000|00000000000000000000000000000000|0"
# The same nonce expression the shipped templates use.
PAGE = """<script nonce="{{ globals().get('csp_nonce', lambda: '')() }}">boot()</script>"""


class Page(tornado.web.RequestHandler):
    def get(self):
        self.render("page.html")


class Data(tornado.web.RequestHandler):
    def get(self):
        self.write({"ok": True})


class SessionCookieTests(AsyncHTTPTestCase):
    def setUp(self):
        for name in ("login_tokens", "session_tickets"):
            patcher = patch.object(auth, name, {})
            patcher.start()
            self.addCleanup(patcher.stop)
        super().setUp()

    def get_app(self):
        return tornado.web.Application([(r"/api/session", SessionHandler)])

    def redeem(self, ticket, xsrf=True, **headers):
        headers["Cookie"] = "_xsrf=" + XSRF if xsrf else ""
        body = "ticket=" + quote(ticket or "") + ("&_xsrf=" + quote(XSRF, safe="") if xsrf else "")
        return self.fetch("/api/session", method="POST", body=body, headers=headers)

    def test_ticket_sets_an_httponly_lax_cookie_once(self):
        cookie = auth.log_in_as_user(Mock(), "Adventurer")
        ticket = auth.issue_session_ticket(cookie)
        response = self.redeem(ticket)
        self.assertEqual(response.code, 204)
        self.assertEqual(response.headers["Cache-Control"], "no-store")
        issued = response.headers["Set-Cookie"]
        self.assertTrue(issued.startswith("login=" + cookie + ";"))
        for attribute in ("HttpOnly", "SameSite=Lax", "Path=/", "expires="):
            self.assertIn(attribute, issued)
        self.assertNotIn("Secure", issued, "Plain-HTTP development keeps working")
        self.assertEqual(self.redeem(ticket).code, 403, "A ticket cannot be replayed")

    def test_cookie_is_secure_behind_a_tls_proxy(self):
        ticket = auth.issue_session_ticket(auth.log_in_as_user(Mock(), "Adventurer"))
        response = self.redeem(ticket, **{"X-Forwarded-Proto": "https"})
        self.assertIn("Secure", response.headers["Set-Cookie"])

    def test_cross_site_post_cannot_plant_a_session(self):
        ticket = auth.issue_session_ticket(auth.log_in_as_user(Mock(), "Attacker"))
        response = self.redeem(ticket, xsrf=False)
        self.assertEqual(response.code, 403)
        self.assertNotIn("Set-Cookie", response.headers)

    def test_unknown_expired_and_revoked_tickets_are_refused(self):
        cookie = auth.log_in_as_user(Mock(), "Adventurer")
        expired = auth.issue_session_ticket(cookie)
        auth.session_tickets[expired] = (cookie, time.monotonic() - 1)
        revoked = auth.issue_session_ticket(auth.log_in_as_user(Mock(), "Player2"))
        auth.forget_login_cookie(auth.session_tickets[revoked][0])
        for ticket in ("", "0" * 32, expired, revoked):
            with self.subTest(ticket=ticket):
                response = self.redeem(ticket)
                self.assertEqual(response.code, 403)
                self.assertNotIn("Set-Cookie", response.headers)
        self.assertEqual(auth.session_tickets, {})


class ContentSecurityPolicyTests(AsyncHTTPTestCase):
    def get_app(self):
        return tornado.web.Application([(r"/", Page), (r"/data", Data)],
                                       template_loader=DictLoader({"page.html": PAGE}),
                                       ui_methods=web_security.ui_methods,
                                       transforms=[web_security.ContentSecurityPolicy])

    def test_html_policy_allows_only_its_own_inline_script(self):
        response = self.fetch("/")
        self.assertEqual(response.code, 200)
        policy = response.headers["Content-Security-Policy"]
        nonce = policy.split("'nonce-", 1)[1].split("'", 1)[0]
        self.assertIn(('nonce="%s"' % nonce).encode(), response.body)
        for directive in ("default-src 'self'", "object-src 'none'", "base-uri 'self'",
                          "frame-ancestors 'none'", "form-action 'self'"):
            self.assertIn(directive, policy)
        self.assertNotIn("script-src 'self' 'unsafe-inline'", policy)
        self.assertIn("ws://127.0.0.1", policy)
        self.assertNotEqual(nonce, self.fetch("/").headers["Content-Security-Policy"]
                            .split("'nonce-", 1)[1].split("'", 1)[0], "Nonces are per response")

    def test_non_html_responses_are_left_alone(self):
        self.assertNotIn("Content-Security-Policy", self.fetch("/data").headers)


def test_policy_ignores_malformed_hosts():
    policy = web_security.content_security_policy("n", "evil; script-src *")
    assert "script-src *" not in policy
    assert "connect-src 'self';" in policy


def test_origin_must_match_the_requested_host():
    request = Mock(headers={"Host": "play.example:8080"})
    assert web_security.origin_allowed("http://play.example:8080", request)
    assert web_security.origin_allowed("https://PLAY.example:8080", request)
    assert not web_security.origin_allowed("http://play.example", request)
    assert not web_security.origin_allowed("", request)
    assert not web_security.origin_allowed("null", request)
    assert web_security.origin_allowed("https://other.example", request, ["https://other.example/"])
