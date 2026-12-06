/* Sign-in, session cookies, account bindings and administrator controls.
 * Session state and cross-feature callbacks are supplied by client.js. */
define(["jquery", "chat", "comm", "texture-pack", "graphics-preferences"], function ($, chat, comm, texturePack, graphics) {
    return function create(api, state) {
        var send_message = comm.send_message;
        // The login token lives in an HttpOnly cookie that script cannot read;
        // the page says whether one came with it, and redemptions update it.
        var remembered = typeof login_session !== "undefined" && login_session === true;

        // #login_message is a styled callout; the tone class is presentational only.
        function set_status(text, tone, as_html)
        {
            var status = $("#login_message").removeClass("is-error is-busy");
            if (tone)
                status.addClass("is-" + tone);
            if (as_html)
                status.html(text);
            else
                status.text(text);
        }

        function start_login()
        {
            $(".welcome-entry").removeClass("signed-in");
            if (remembered)
            {
                $("#login_form").hide();
                $("#reg_link").hide();
                $("#forgot_link").hide();
                set_status("Signing you in…", "busy");
                // The server reads the cookie from the socket handshake.
                state.logging_in = send_message("token_login", {});
            }
            else
                $("#username").focus();
        }

        function login()
        {
            var username = ($("#username").val() || "").trim();
            var password = $("#password").val();
            if (!username || !password) {
                set_status(username ? "Enter your password to sign in."
                    : "Enter your account name and password.", "error");
                $(username ? "#password" : "#username").focus();
                return false;
            }
            if (!send_message("login", {
                username: username,
                password: password
            })) {
                set_status("Waiting for a connection… try again in a moment.", "error");
                return false;
            }
            state.logging_in = true;
            $("#login_form").hide();
            $("#reg_link").hide();
            $("#forgot_link").hide();
            set_status("Signing you in…", "busy");
            return false;
        }

        function auth_error(data)
        {
            var reason = data.reason;
            set_status(reason ? reason : "Sign-in failed. Check your name and password.", "error", !!reason);
        }

        function login_failed(data)
        {
            state.logging_in = false;
            set_login_cookie(null);
            auth_error(data);
            $("#login_form").show();
            $(".welcome-entry").removeClass("signed-in");
            $("#party_lobby_panel").hide();
            $("#reg_link").show();
            $("#forgot_link").show();
            $("#password").focus();
            state.current_user = null;
            texturePack.bindUser(null);
            graphics.bindUser(null);
            state.admin_user = false;
            api.set_layer("lobby");
        }

        function logged_in(data)
        {
            state.logging_in = false;
            var username = data.username;
            api.hide_prompt();
            set_status("Logged in as " + username, null, true);
            state.current_user = username;
            texturePack.bindUser(username);
            // HTTP account settings wait for the matching session cookie.
            graphics.bindUser(null);
            state.admin_user = data.admin;
            api.hide_dialog();
            $("#login_form").hide();
            $(".welcome-entry").addClass("signed-in");
            $("#password").val("");
            $("#party_lobby_panel").show();
            $("#reg_link").hide();
            $("#forgot_link").hide();
            $('#chem_link').show();
            $('#chpw_link').show();
            $("#logout_form").show();

            chat.reset_visibility(true);
            $("#chat_input").show();
            $("#chat_login_text").hide();
            if (state.admin_user)
                $("#admin_panel_button").show();
            else
                $("#admin_panel_button").hide();

            send_message("set_login_cookie");
            send_message("party_lobby_list");
            api.render_party_lobby();

            if (!state.watching)
            {
                state.current_hash = null;
                api.hash_changed();
            }
        }

        function xsrf_token()
        {
            return $.cookie("_xsrf") || "";
        }

        function post_form(url, fields)
        {
            var body = new URLSearchParams(fields);
            body.set("_xsrf", xsrf_token());
            return fetch(url, { method: "POST", body: body, credentials: "same-origin",
                                redirect: "manual" });
        }

        // The server sends a one-use ticket; redeeming it over HTTP sets the
        // HttpOnly, Secure, SameSite=Lax login cookie.
        function set_login_cookie(data)
        {
            if (!data || !data.ticket)
            {
                remembered = false;
                return Promise.resolve(false);
            }
            var user = state.current_user;
            return post_form("/api/session", { ticket: data.ticket }).then(function (response) {
                if (response.status !== 204 || state.current_user !== user)
                    return false;
                remembered = true;
                graphics.bindUser(user); graphics.refresh();
                if (new URLSearchParams(location.search).get("graphics") === "1") location.replace("/settings/graphics");
                if (new URLSearchParams(location.search).get("profile") === "1") location.replace("/profile");
                return true;
            }, function () { return false; });
        }

        function handle_logout(data)
        {
            logout(false);
            auth_error(data);
        }

        function logout(force_reload=true)
        {
            // Revoke this socket's tokens, then have HTTP clear the cookie.
            send_message("forget_login_cookie", {});
            var cleared = post_form("/logout", {}).catch(function () {});
            remembered = false;
            state.current_user = null;
            texturePack.bindUser(null);
            graphics.bindUser(null);
            state.admin_user = false;
            $("#login_form").show();
            $(".welcome-entry").removeClass("signed-in");
            $("#party_lobby_panel").hide();
            $("#reg_link").show();
            $("#forgot_link").show();
            $('#chem_link').hide();
            $('#chpw_link').hide();
            $("#logout_form").hide();
            $("#account_restricted").hide();
            $("#play_now").html("");

            $("#admin_panel_button").hide();
            $("#admin_panel").hide();
            // unless this results from a player click directly, it'll prompt the
            // player. So we skip it for a logout message from the server. This
            // *should* be ok, maybe with some glitches.
            if (force_reload)
                cleared.then(function () { location.reload(); });
        }

        function toggle_admin_panel()
        {
            if (state.admin_user)
                $("#admin_panel").toggle();
        }

        function admin_announce()
        {
            var text = $("#announcement_text").val();
            if (text.length > 0)
            {
                send_message("admin_announce", {text: text});
                $("#announcement_text").val('');
            }
        }

        function admin_pw_reset()
        {
            var username = $("#admin_username").val();
            if (username.length == 0)
                admin_log_msg("No username provided!");
            else
                send_message("admin_pw_reset", {username: username});
        }

        function admin_pw_reset_done(data)
        {
            if (data.error)
                admin_log_msg("Password reset failed: " + data.error);
            else
            {
                admin_log_msg("Password reset token set for " + data.username);
                $("#ok_message_content").html("<div><span><b>Password reset info:</b></span></div>");
                $("#ok_message_content").append("<div><span>Username: " + data.username + "</span></div>");
                $("#ok_message_content").append("<div><span>User email: <tt>" + data.email + "</tt></span></div>");
                $("#ok_message_content").append("<div>Message to send:<pre>" + data.email_body + "</pre></div>");
                api.show_dialog("#floating_ok_message");
            }
        }

        function admin_pw_reset_clear()
        {
            var username = $("#admin_username").val();
            if (username.length == 0)
                admin_log_msg("No username provided!");
            else
            {
                admin_log_msg("Password reset token cleared for " + username);
                send_message("admin_pw_reset_clear", {username: username});
            }
        }

        function admin_log_msg(text)
        {
            $("#admin_panel_log").append(
                '<div><span>' + text + "</span></div>");
        }

        function admin_log(data)
        {
            admin_log_msg(data.text);
        }

        function server_announcement(data)
        {
            var text = '<span class="fg5">Serverwide announcement: </span><span>'
                + data.text + '</span>';
            chat.show_in_chat(text);
        }

        // Show/hide the typed password. Presentation only; nothing is sent.
        function bind_password_toggle()
        {
            var toggle = document.getElementById("password_toggle");
            var field = document.getElementById("password");
            if (!toggle || !field) return;
            toggle.addEventListener("click", function () {
                var reveal = field.type === "password";
                field.type = reveal ? "text" : "password";
                toggle.textContent = reveal ? "Hide" : "Show";
                toggle.setAttribute("aria-pressed", String(reveal));
                toggle.setAttribute("aria-label", (reveal ? "Hide" : "Show") + " password");
                field.focus();
            });
            // Never leave a revealed password behind after a sign-in attempt.
            $("#login_form").on("submit", function () {
                if (field.type !== "password") toggle.click();
            });
        }

        function bind_account_events()
        {
            $("#login_form").bind("submit", login);
            bind_password_toggle();

            $("#chat_login_link").bind("click", api.chat_login);

            $("#reg_link").bind("click", api.start_register);

            $("#register_form").bind("submit", api.register);

            $("#reg_cancel").bind("click", api.cancel_register);

            $("#chem_link").bind("click", api.ask_change_email);

            $("#chem_form").bind("submit", api.change_email);

            $("#chem_cancel").bind("click", api.cancel_change_email);

            $("#chpw_link").bind("click", api.ask_change_password);

            $("#chpw_form").bind("submit", api.change_password);

            $("#chpw_cancel").bind("click", api.cancel_change_password);

            $("#floating_ok_message input").bind("click", api.hide_dialog);

            $("#forgot_link").bind("click", api.start_forgot_password);

            $("#forgot_form").bind("submit", api.forgot_password);

            $("#forgot_cancel").bind("click", api.cancel_forgot_password);

            $("#forgot_2 input").bind("click", api.hide_dialog);

            if ( $("#reset_pw").length )
            {
                $("#reset_pw_cancel").bind("click", api.cancel_reset_password);
                $("#reset_pw_form").bind("submit", api.reset_password);
            }

            $("#rc_edit_form").bind("submit", api.send_rc);

            $("#force_terminate_no").click(api.force_terminate_no);

            $("#force_terminate_yes").click(api.force_terminate_yes);

            $("#admin_panel_button").click(toggle_admin_panel);

            $("#announcement_submit").click(admin_announce);

            $("#admin_pw_reset").click(admin_pw_reset);

            $("#admin_pw_reset_clear").click(admin_pw_reset_clear);
        }

        return {
            start_login: start_login,
            login: login,
            auth_error: auth_error,
            login_failed: login_failed,
            logged_in: logged_in,
            set_login_cookie: set_login_cookie,
            handle_logout: handle_logout,
            logout: logout,
            toggle_admin_panel: toggle_admin_panel,
            admin_announce: admin_announce,
            admin_pw_reset: admin_pw_reset,
            admin_pw_reset_done: admin_pw_reset_done,
            admin_pw_reset_clear: admin_pw_reset_clear,
            admin_log_msg: admin_log_msg,
            admin_log: admin_log,
            server_announcement: server_announcement,
            bind_account_events: bind_account_events
        };
    };
});
