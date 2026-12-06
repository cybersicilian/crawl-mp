const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(process.env.CLIENT_AUTH_SOURCE || path.join(__dirname, '../static/scripts/client-auth.js'), 'utf8');

function fixture({ session = false, status = 204 } = {}) {
    let create, online = true;
    const nodes = new Map(), sent = [], calls = [], posts = [];
    function $(selector) {
        if (!nodes.has(selector)) nodes.set(selector, { value: '', content: '', visible: true, classes: new Set(),
            val(value) { if (value === undefined) return this.value; this.value = value; return this; },
            text(value) { this.content = value; return this; },
            html(value) { this.content = value; return this; },
            show() { this.visible = true; return this; }, hide() { this.visible = false; return this; },
            focus() { calls.push(selector + ':focus'); return this; },
            addClass(value) { this.classes.add(value); return this; },
            removeClass(value) { this.classes.delete(value); return this; } });
        return nodes.get(selector);
    }
    $.cookie = name => name === '_xsrf' ? 'xsrf-fixture' : (() => { throw new Error('script touched ' + name); })();
    function fetch(url, options) {
        posts.push({ url, method: options.method, fields: Object.fromEntries(options.body),
                     credentials: options.credentials });
        return Promise.resolve({ status: url === '/api/session' ? status : 0 });
    }
    const state = {}, api = {};
    for (const name of ['hide_prompt', 'hide_dialog', 'render_party_lobby', 'hash_changed', 'set_layer'])
        api[name] = () => calls.push(name);
    vm.runInNewContext(source, { URLSearchParams, fetch, Promise, login_session: session,
        location: { search: '', reload() { calls.push('reload'); } },
        define(dependencies, factory) {
            const modules = { jquery: $, chat: { reset_visibility() {} }, comm: { send_message(kind, fields) {
                if (!online) return false;
                sent.push({ kind, fields }); return true;
            } }, 'texture-pack': { bindUser() {} }, 'graphics-preferences': {
                bindUser(user) { calls.push('graphics:' + user); }, refresh() { calls.push('graphics:refresh'); } } };
            create = factory(...dependencies.map(name => modules[name]));
        } });
    Object.assign(api, create(api, state));
    return { $, api, state, sent, calls, posts, offline: () => { online = false; } };
}

{
    const f = fixture();
    f.$('#username').val('Adventurer');
    assert.equal(f.api.login(), false);
    assert.equal(f.sent.length, 0, 'Blank passwords never become a shared default');
    assert(f.$('#login_message').content.includes('password'));
    assert(f.calls.includes('#password:focus'));
    f.$('#username').val('   '); f.$('#password').val('secret'); f.api.login();
    assert.equal(f.sent.length, 0);
    assert(f.calls.includes('#username:focus'));
}
{
    const f = fixture(); f.$('#username').val(' Adventurer '); f.$('#password').val(' secret ');
    f.api.login();
    assert.equal(f.sent[0].kind, 'login');
    assert.equal(f.sent[0].fields.username, 'Adventurer');
    assert.equal(f.sent[0].fields.password, ' secret ', 'Passwords retain their exact characters');
    assert.equal(f.state.logging_in, true);
    assert.equal(f.$('#login_form').visible, false);
}
{
    const f = fixture(); f.$('#username').val('Adventurer'); f.$('#password').val('secret'); f.offline();
    f.api.login();
    assert.equal(f.$('#login_form').visible, true);
    assert(f.$('#login_message').content.includes('connection'));
}
(async () => {
{
    const f = fixture(); f.$('#password').val('secret');
    f.api.logged_in({ username: 'Adventurer', admin: false });
    assert.equal(f.state.current_user, 'Adventurer');
    assert(f.$('.welcome-entry').classes.has('signed-in'));
    assert.equal(f.$('#password').val(), '', 'Clear entered credentials after sign-in');
    assert(f.calls.includes('hash_changed'), 'The requested expedition continues after sign-in');
    assert(!f.calls.includes('graphics:Adventurer'), 'Account HTTP reads wait for the authenticated cookie');
    assert.equal(await f.api.set_login_cookie({ ticket: 'one-use' }), true);
    assert.deepEqual(f.posts[0], { url: '/api/session', method: 'POST', credentials: 'same-origin',
                                   fields: { ticket: 'one-use', _xsrf: 'xsrf-fixture' } });
    assert(f.calls.includes('graphics:Adventurer'));
    assert(f.calls.includes('graphics:refresh'));
    f.api.start_login();
    assert.equal(f.sent.at(-1).kind, 'token_login', 'A redeemed cookie is used on reconnect');
    f.api.login_failed({ reason: 'Session expired' });
    assert.equal(f.state.current_user, null);
    assert.equal(f.$('.welcome-entry').classes.has('signed-in'), false);
    assert.equal(f.$('#login_form').visible, true);
    assert.equal(f.$('#party_lobby_panel').visible, false);
}
{
    const f = fixture({ status: 403 }); f.api.logged_in({ username: 'Adventurer', admin: false });
    assert.equal(await f.api.set_login_cookie({ ticket: 'stale' }), false);
    assert(!f.calls.includes('graphics:Adventurer'), 'A refused ticket leaves account HTTP reads unbound');
}
{
    const f = fixture();
    f.api.start_login();
    assert.equal(f.sent.length, 0, 'Without a session cookie the form waits for a password');
}
{
    const f = fixture({ session: true });
    f.api.start_login();
    assert.equal(f.sent[0].kind, 'token_login');
    assert.deepEqual(Object.keys(f.sent[0].fields), [], 'The server reads the HttpOnly cookie from the handshake');
    f.api.logout(false);
    assert.equal(f.state.current_user, null);
    assert.equal(f.$('#login_form').visible, true);
    assert.equal(f.$('.welcome-entry').classes.has('signed-in'), false);
    assert.equal(f.sent.at(-1).kind, 'forget_login_cookie');
    assert.equal(f.posts.at(-1).url, '/logout', 'HTTP clears the cookie script cannot touch');
    assert.equal(f.posts.at(-1).fields._xsrf, 'xsrf-fixture');
    f.api.logout(true);
    await new Promise(resolve => setImmediate(resolve));
    assert(f.calls.includes('reload'), 'Reload waits for the cookie to be cleared');
}
console.log('Required credentials, exact passwords, offline retry, sign-in, session recovery and logout passed.');
})().catch(error => { console.error(error); process.exit(1); });
