"""
test_admin_required.py

Checks that every request that could change something needs an admin token,
apart from the few routes meant for the public.
"""

import time

import pytest
from app import admin_sessions, create_app

# Anyone may call these. Adding to this list opens a route to the public.
PUBLIC_WRITES = {
    "auth.admin_login",
    "auth.admin_verify",
    "auth.admin_logout",
    "submissions.create_submission",
    "submissions.lookup_submissions",
}


def _write_routes():
    app = create_app({"TESTING": True, "DATABASE": ":memory:"})
    for rule in app.url_map.iter_rules():
        for method in sorted(rule.methods - {"GET", "HEAD", "OPTIONS"}):
            url = rule.build({name: "1" if name == "page" else 1 for name in rule.arguments}, append_unknown=False)[1]
            yield pytest.param(rule.endpoint, method, url, id=f"{method} {rule.rule}")


WRITE_ROUTES = list(_write_routes())


@pytest.mark.parametrize("endpoint, method, url", WRITE_ROUTES)
def test_changes_need_admin_token(app_client, endpoint, method, url):
    def status(headers=None):
        return app_client.open(url, method=method, headers=headers, json={}).status_code

    if endpoint in PUBLIC_WRITES:
        assert "Admin login required" not in app_client.open(url, method=method, json={}).get_data(as_text=True)
        return
    assert status() == 401
    assert status({"Authorization": "Bearer made-up"}) == 401
    assert status({"Authorization": admin_sessions.create_token()}) == 401  # not "Bearer <token>"
    # Past the login check: whatever the route makes of an empty request.
    try:
        assert status({"Authorization": f"Bearer {admin_sessions.create_token()}"}) != 401
    except Exception as error:  # the empty request reached the route and upset it
        assert not isinstance(error, AssertionError)


def test_every_public_write_route_exists():
    assert PUBLIC_WRITES <= {param.values[0] for param in WRITE_ROUTES}


def test_expired_token_is_refused(app_client, monkeypatch):
    token = admin_sessions.create_token()
    headers = {"Authorization": f"Bearer {token}"}
    assert app_client.delete("/api/delete-wildlife/?id=999", headers=headers).status_code == 404
    later = time.time() + admin_sessions.TOKEN_TTL + 1
    monkeypatch.setattr(admin_sessions.time, "time", lambda: later)
    assert app_client.delete("/api/delete-wildlife/?id=999", headers=headers).status_code == 401


def test_token_in_url_does_not_allow_changes(app_client):
    token = admin_sessions.create_token()
    assert app_client.delete(f"/api/delete-wildlife/?id=999&admin_token={token}").status_code == 401


def test_reading_and_preflight_stay_open(app_client):
    assert app_client.get("/api/get-wildlife/").status_code == 200
    assert app_client.options("/api/add-image/").status_code == 200
