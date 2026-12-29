"""Additional full-server checks; disposable harness at :6088 only."""
import concurrent.futures, json, pathlib, subprocess, sys, urllib.request, urllib.error, uuid
root = pathlib.Path(sys.argv[1])
assert str(root).startswith("/tmp/mmhb-full-")
port = (root / "data/postmaster.pid").read_text().splitlines()[3]
def sql(statement):
    subprocess.run(["psql", "-h", str(root), "-p", port, "-U", "isolated_fixture",
                    "-d", "isolated_fixture", "-v", "ON_ERROR_STOP=1", "-c", statement],
                   check=True, stdout=subprocess.DEVNULL)
def call(path, body=None, token=None, cookie=None):
    headers = {"Sec-Fetch-Site":"same-origin", "Content-Type":"application/json"}
    if token: headers["Authorization"] = "Bearer "+token
    if cookie: headers["Cookie"] = cookie
    req = urllib.request.Request("http://127.0.0.1:6088"+path, headers=headers,
        data=json.dumps(body).encode() if body is not None else None)
    try: response = urllib.request.urlopen(req, timeout=15)
    except urllib.error.HTTPError as error: response = error
    cookies = response.headers.get_all("Set-Cookie", [])
    refresh = next((c.split(";")[0] for c in cookies if c.startswith("refresh_token=")), None)
    return response.status, json.loads(response.read()), refresh

for order in ("refresh-first", "logout-first", "simultaneous"):
    status, account, cookie = call("/api/auth/register",
        {"email":f"race-{uuid.uuid4()}@example.invalid", "password":"Synthetic-runtime-password-1"})
    assert status == 200 and cookie
    token = account["token"]
    refresh = lambda: call("/api/auth/refresh", {}, cookie=cookie)
    logout = lambda: call("/api/auth/logout", {}, token=token, cookie=cookie)
    if order == "refresh-first": refreshed, ended = refresh(), logout()
    elif order == "logout-first": ended, refreshed = logout(), refresh()
    else:
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
            r, l = executor.submit(refresh), executor.submit(logout)
            refreshed, ended = r.result(), l.result()
    assert ended[0] == 200
    assert call("/api/auth/me", token=token)[0] == 401
    if refreshed[0] == 200:
        assert call("/api/auth/me", token=refreshed[1]["token"])[0] == 401
        assert call("/api/auth/refresh", {}, cookie=refreshed[2])[0] == 401
    else: assert refreshed[0] in (401,409)
    print("PASS full-server", order, "old and returned successor credentials denied")

status, account, _ = call("/api/auth/login", {
    "email":"runtime-fixture@example.invalid", "password":"Synthetic-runtime-password-1"})
assert status == 200
status, exchanged, _ = call("/api/admin/verify-token",
    {"token":"synthetic-admin-exchange-qualification-only"})
assert status == 200
tokens = (account["token"], exchanged["sessionToken"])
fixture_id = str(uuid.uuid4())
sql(f"INSERT INTO subscriptions (id,tier,status) VALUES ('{fixture_id}','synthetic-plan','active')")
try:
    for token in tokens:
        status, data, _ = call("/api/admin/billing/overview", token=token)
        assert status == 200 and data["data"]["activeSubscriptions"] == 1
        assert data["data"]["mrr"] is None and data["data"]["churnRate"] is None
        status, data, _ = call("/api/admin/billing/subscriptions", token=token)
        assert status == 200 and any(s["id"] == fixture_id for s in data["data"]["subscriptions"])
        status, data, _ = call("/api/admin/billing/plan-distribution", token=token)
        assert status == 200 and any(s["tier"] == "synthetic-plan" for s in data["data"]["distribution"])
    sql("ALTER TABLE subscriptions RENAME COLUMN status TO fixture_missing_status")
    try:
        for token in tokens:
            for endpoint in ("overview","subscriptions","plan-distribution"):
                status, data, _ = call("/api/admin/billing/"+endpoint, token=token)
                assert status == 503 and data["code"] == "BILLING_SCHEMA_UNAVAILABLE"
    finally: sql("ALTER TABLE subscriptions RENAME COLUMN fixture_missing_status TO status")
finally: sql(f"DELETE FROM subscriptions WHERE id='{fixture_id}'")
print("PASS both actual administrator methods: populated truthful reads and explicit missing-schema denial")
