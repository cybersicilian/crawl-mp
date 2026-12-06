"""Browser logout shared by the lobby and read-only record pages."""
from urllib.parse import unquote

import tornado.web

from webtiles import auth


def login_cookie(handler):
    cookie = handler.get_cookie("login", "")
    return unquote(cookie) if "%20" not in cookie else cookie


def signed_in_user(handler):
    username, valid = auth.check_login_cookie(login_cookie(handler))
    return username if valid else None


class SessionHandler(tornado.web.RequestHandler):
    """Turn the socket's one-use ticket into the HttpOnly login cookie.

    The XSRF check refuses login CSRF (a page planting its own ticket).
    """
    def post(self):
        self.check_xsrf_cookie()
        self.set_header("Cache-Control", "no-store")
        cookie = auth.redeem_session_ticket(self.get_body_argument("ticket", None))
        if cookie is None:
            raise tornado.web.HTTPError(403)
        auth.set_login_cookie(self, cookie)
        self.set_status(204)


class LogoutHandler(tornado.web.RequestHandler):
    def post(self):
        # The form in templates/logout.html carries the XSRF token; refuse a
        # cross-site POST that would revoke the victim's session.
        self.check_xsrf_cookie()
        # jQuery.cookie encodes the token delimiter a second time; cookies
        # issued directly by the HTTP login helper already contain %20.
        auth.forget_login_cookie(login_cookie(self))
        self.clear_cookie("login", path="/")
        self.set_header("Cache-Control", "no-store")
        self.redirect("/#lobby", status=303)
