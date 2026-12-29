"""Synthetic qualification requests only; never import into the application."""
import json, pathlib, sys, urllib.request, urllib.error, subprocess, os, uuid
import base64, hashlib, hmac

root = pathlib.Path(sys.argv[1])
if not str(root).startswith("/tmp/mmhb-full-"):
    raise RuntimeError("Disposable qualification directory required")
base = "http://127.0.0.1:6088"
evidence = []
failures = []

def expired_fixture_token(token):
    """Sign an expired fixture credential; never use configured application secrets."""
    def encode(value):
        return base64.urlsafe_b64encode(json.dumps(value).encode()).rstrip(b"=")
    payload = json.loads(base64.urlsafe_b64decode(token.split(".")[1] + "=="))
    payload["exp"] = 1
    message = encode({"alg":"HS256","typ":"JWT"}) + b"." + encode(payload)
    signature = hmac.new(b"synthetic-qualification-secret-at-least-32-characters",
                         message,hashlib.sha256).digest()
    return (message + b"." + base64.urlsafe_b64encode(signature).rstrip(b"=")).decode()

def call(path, method="GET", body=None, token=None, csrf=None):
    headers = {"Sec-Fetch-Site": "same-origin"}
    if body is not None:
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = "Bearer " + token
    if csrf:
        headers["X-CSRF-Token"] = csrf
        headers["Cookie"] = "csrf_secret=" + csrf
    req = urllib.request.Request(base + path, data=None if body is None else json.dumps(body).encode(),
                                 headers=headers, method=method)
    try:
        response = urllib.request.urlopen(req, timeout=12)
    except urllib.error.HTTPError as error:
        response = error
    raw = response.read()
    try:
        result = json.loads(raw)
    except ValueError:
        result = {}
    evidence.append({"method": method, "path": path, "status": response.status})
    return response.status, result

try:
    if "--reopen" in sys.argv:
        receipt = json.loads((root/"restart-receipt.json").read_text())
        if receipt.get("revokedAdmin"):
            assert call("/api/admin/browser-health",token=receipt["revokedAdmin"])[0] == 401
            print("PASS pre-restart revoked administrator remains rejected",flush=True)
        code, journals = call("/api/journal",token=receipt["token"])
        assert code == 200
        rows = journals["data"]
        if isinstance(rows,dict):
            rows = rows.get("entries",rows.get("journals",[]))
        found = next(row for row in rows if row["id"] == receipt["entry"]["id"])
        assert found["content"] == receipt["entry"]["content"]
        print("PASS exact journal reopened after genuine full-server process restart",flush=True)
        assert call("/api/auth/logout","POST",{},token=receipt["token"])[0] == 200
        code, _ = call("/api/auth/me",token=receipt["token"])
        assert code == 401, ("RELEASE BLOCKER: access credential replay after logout",code)
        sys.exit(0)
    csrf = None  # Source explicitly exempts secret exchange; auth writes use same-origin metadata.
    code, exchanged = call("/api/admin/verify-token", "POST",
                           {"token": "synthetic-admin-exchange-qualification-only"}, csrf=csrf)
    assert code == 200, ("secret exchange", code)
    admin = exchanged["sessionToken"]
    assert call("/api/admin/verify-session", token=admin)[0] == 200
    assert call("/api/admin/browser-health", token=admin)[0] == 200
    assert call("/api/auth/refresh", "POST", {}, token=admin, csrf=csrf)[0] == 403
    assert call("/api/admin/browser-health")[0] in (401, 403)
    assert call("/api/admin/browser-health", token="invalid")[0] in (401, 403)
    email = "runtime-fixture@example.invalid"
    password = "Synthetic-runtime-password-1"
    code, created = call("/api/auth/register","POST",{"email":email,"password":password})
    assert code == 200 and created.get("user",{}).get("id") and created.get("token"), ("register",code)
    ordinary = created["token"]
    assert call("/api/admin/billing/overview",token=ordinary)[0] == 403
    def sql(statement):
        subprocess.run(["psql","-h",str(root),"-p",os.environ["ISOLATED_PG_PORT"],
                        "-U","isolated_fixture","-d","isolated_fixture","-v","ON_ERROR_STOP=1",
                        "-c",statement],check=True,stdout=subprocess.DEVNULL)
    for endpoint in ("overview","subscriptions","plan-distribution"):
        code, unavailable = call("/api/admin/billing/"+endpoint,token=admin)
        assert code == 503 and unavailable.get("code") == "BILLING_SCHEMA_UNAVAILABLE"
    # Compatible legacy-shaped fixture only; never run this against configured data.
    sql("""ALTER TABLE subscriptions ADD COLUMN user_id uuid, ADD COLUMN tier text,
        ADD COLUMN status text, ADD COLUMN current_period_start timestamptz,
        ADD COLUMN current_period_end timestamptz, ADD COLUMN cancel_at_period_end boolean,
        ADD COLUMN created_at timestamptz DEFAULT now(), ADD COLUMN updated_at timestamptz DEFAULT now()""")
    code, empty = call("/api/admin/billing/overview",token=admin)
    assert code == 200 and empty["data"]["totalSubscriptions"] == 0
    assert empty["data"]["mrr"] is None and empty["data"]["churnRate"] is None
    sql("UPDATE users SET role='admin' WHERE email='runtime-fixture@example.invalid'")
    code, signed = call("/api/auth/login","POST",{"email":email,"password":password})
    assert code == 200
    account_admin = signed["token"]
    for token in (admin, account_admin):
        assert call("/api/admin/browser-health",token=expired_fixture_token(token))[0] == 401
        for endpoint in ("/api/admin/verify-session","/api/admin/browser-health",
                         "/api/admin/dashboard-stats","/api/admin/billing/overview",
                         "/api/admin/billing/subscriptions","/api/admin/billing/plan-distribution",
                         "/api/admin/health-deep/export"):
            code, _ = call(endpoint,token=token)
            if code != 200:
                failures.append((endpoint,code))
        for action in ("pause","resume"):
            endpoint = "/api/admin/health-deep/scheduler/" + action
            code, _ = call(endpoint,"POST",{},token=token)
            if code != 200:
                failures.append((endpoint,code))
    sql("UPDATE users SET role='user' WHERE email='runtime-fixture@example.invalid'")
    assert call("/api/admin/browser-health",token=account_admin)[0] == 403
    entry = {"id":str(uuid.uuid4()),"title":"Full runtime persistence",
             "content":"  Synthetic restart content αβ\n"*120}
    code, saved = call("/api/journal","POST",entry,token=ordinary)
    assert code in (200,201) and saved["data"]["content"] == entry["content"]
    (root/"restart-receipt.json").write_text(json.dumps({"token":ordinary,"entry":entry}))
    other_email = "second-runtime-fixture@example.invalid"
    code, other = call("/api/auth/register","POST",{"email":other_email,"password":password})
    assert code == 200 and other["user"]["id"] != created["user"]["id"]
    for token in (other["token"],None):
        for method, body in (("GET",None),("PUT",{"content":"Unauthorized synthetic edit"}),
                             ("DELETE",None)):
            code, denied = call("/api/journal/"+entry["id"],method,body,token=token)
            if token is None:
                assert code in (401,403), (method,code)
            else:
                # Existing API deliberately conceals absent/non-owned records with 400.
                assert code == 400 and denied == {
                    "ok":False,"message":"Journal entry not found."
                }, (method,code)
    code, reopened = call("/api/journal/"+entry["id"],token=ordinary)
    assert code == 200 and reopened["data"]["content"] == entry["content"]
    sql("UPDATE users SET role='admin' WHERE email='second-runtime-fixture@example.invalid'")
    code, removable = call("/api/auth/login","POST",{"email":other_email,"password":password})
    assert code == 200
    assert call("/api/admin/browser-health",token=removable["token"])[0] == 200
    sql("DELETE FROM users WHERE email='second-runtime-fixture@example.invalid'")
    # Deleted accounts no longer authenticate; demoted existing accounts get 403.
    assert call("/api/admin/browser-health",token=removable["token"])[0] == 401
    print("PASS two-account/guest journal read-edit-delete denial, unchanged owner content, both admin credential expiries and removed-admin denial",flush=True)
    sql("UPDATE users SET role='admin' WHERE email='runtime-fixture@example.invalid'")
    assert call("/api/admin/browser-health",token=account_admin)[0] == 200
    subprocess.run(["pg_ctl","-D",str(root/"data"),"-m","fast","-w","stop"],
                   check=True,stdout=subprocess.DEVNULL)
    try:
        assert call("/api/admin/browser-health",token=account_admin)[0] == 503
    finally:
        options = (f"-k {root} -p {os.environ['ISOLATED_PG_PORT']} -c listen_addresses='127.0.0.1' "
                   f"-c unix_socket_permissions=0700 -c ssl=on -c ssl_cert_file={root}/server.crt -c ssl_key_file={root}/server.key")
        subprocess.run(["pg_ctl","-D",str(root/"data"),"-l",str(root/"postgres.log"),"-o",options,"-w","start"],
                       check=True,stdout=subprocess.DEVNULL)
    assert call("/api/admin/browser-health",token=account_admin)[0] == 200
    print("PASS full-server administrator authorization fails closed during real disposable database outage and recovers after restart",flush=True)
    assert call("/api/auth/logout","POST",{},token=admin)[0] == 200
    assert call("/api/admin/browser-health",token=admin)[0] == 401
    (root/"restart-receipt.json").write_text(json.dumps({"token":ordinary,"entry":entry,"revokedAdmin":admin}))
finally:
    filename = "restart-statuses.json" if "--reopen" in sys.argv else "acceptance-statuses.json"
    (root / filename).write_text(json.dumps(evidence, indent=2) + "\n")
print("Completed actual registration, both administrator sign-ins, listed read/export probes, role change and denials")
assert not failures, ("Administrator operations failed",failures)
