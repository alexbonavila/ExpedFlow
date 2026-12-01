"""Generate a private ZAP requestor plan for the guarded loopback server."""

import http.cookiejar
import urllib.error
import json
import re
import sys
import urllib.parse
import urllib.request


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def send(client, base, path, status, *, data=None, headers=None):
    request = urllib.request.Request(
        base + path,
        data=json.dumps(data).encode() if data is not None else None,
        headers={"Accept": "application/json", "Content-Type": "application/json", **(headers or {})},
    )
    try:
        response = client.open(request, timeout=10)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        if response.status != status:
            raise RuntimeError(f"Unexpected HTTP status for {path}")
        return json.load(response)["data"] if status in (200, 201) and path.startswith("/api/") else None


def authenticated_requests(base, account, paths, *, administrator):
    cookies = http.cookiejar.CookieJar()
    client = urllib.request.build_opener(
        urllib.request.ProxyHandler({}), NoRedirect(), urllib.request.HTTPCookieProcessor(cookies)
    )
    origin = {"Referer": base + "/app", "Origin": base}
    send(client, base, "/sanctum/csrf-cookie", 204, headers=origin)
    csrf = next(cookie for cookie in cookies if cookie.name == "XSRF-TOKEN")
    login = send(
        client, base, "/api/v1/auth/login", 200,
        data={key: account[key] for key in ("email", "password")},
        headers={**origin, "X-XSRF-TOKEN": urllib.parse.unquote(csrf.value)},
    )
    me = send(client, base, "/api/v1/me", 200, headers=origin)
    if login["id"] != account["id"] or me["id"] != account["id"]:
        raise RuntimeError("Unexpected ZAP actor")
    send(client, base, "/api/v1/roles", 200 if administrator else 403, headers=origin)
    if not any(cookie.has_nonstandard_attr("httponly") for cookie in cookies):
        raise RuntimeError("Missing HttpOnly session cookie")

    # The browser path intentionally issues a readable XSRF cookie. Verify it directly
    # above and passively inspect the canonical bearer transport without filter changes.
    api = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    issued = send(
        api, base, "/api/v1/auth/token", 201,
        data={"email": account["email"], "password": account["password"], "device_name": "Passive ZAP fixture"},
    )
    token = "Bearer " + issued["token"]
    bearer = send(api, base, "/api/v1/me", 200, headers={"Authorization": token})
    if bearer["id"] != account["id"]:
        raise RuntimeError("Unexpected ZAP bearer actor")
    return [
        {
            "url": base + path,
            "method": "GET",
            "responseCode": 200,
            "headers": ["Accept: application/json", "Authorization: " + token],
        }
        for path in paths
    ]


def plan(port, fixture):
    if not re.fullmatch(r"[1-9][0-9]{3,4}", port) or int(port) > 65535:
        raise ValueError("Invalid testing port")
    base = f"http://127.0.0.1:{port}"
    first = int(fixture["firstId"])
    api = "/api/v1"
    send(urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect()),
         base, api + "/me", 401)
    shared = ["/me"]
    ordinary = ["/expedients", "/expedients/board", f"/expedients/{first}", f"/expedients/{first}/tasks",
                "/calendar/tasks?from=2028-02-29&to=2028-02-29", "/clients", "/expedient-types", "/tags"]
    restricted = ["/users", "/roles", "/audit", "/incidents"]
    requests = authenticated_requests(base, fixture["accounts"][0],
                                      [api + path for path in shared + ordinary], administrator=False)
    requests += authenticated_requests(base, fixture["accounts"][3],
                                       [api + path for path in shared + restricted], administrator=True)
    return {
        "env": {
            "contexts": [{"name": "ExpedFlow authenticated API", "urls": [base + api]}],
            "parameters": {"failOnError": True, "failOnWarning": True},
        },
        "jobs": [
            {"type": "passiveScan-config", "parameters": {"scanOnlyInScope": True}},
            {"type": "requestor", "requests": requests},
            {"type": "passiveScan-wait", "parameters": {"maxDuration": 2}},
            {"type": "report", "parameters": {
                "template": "traditional-json", "reportDir": "/zap/wrk", "reportFile": "authenticated.json",
            }},
            {"type": "exitStatus", "parameters": {"errorLevel": "High", "warnLevel": "Low"}},
        ],
    }


if __name__ == "__main__":
    try:
        json.dump(plan(sys.argv[1], json.load(sys.stdin)), sys.stdout)
    except (RuntimeError, ValueError, KeyError, OSError, StopIteration):
        sys.exit("Unable to verify synthetic authentication and prepare the passive ZAP plan.")
