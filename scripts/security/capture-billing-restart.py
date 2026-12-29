"""Disposable-only full-response billing restart capture; never configured data."""
import copy
import concurrent.futures
import json
import pathlib
import subprocess
import sys
import time
import urllib.error
import urllib.request

root = pathlib.Path(sys.argv[1]).resolve()
assert root.parent == pathlib.Path("/tmp") and root.name.startswith("mmhb-full-")
port = (root / "pg-port").read_text().strip()
assert port.isdigit() and (root / "data/PG_VERSION").exists()
evidence = {"scope": "synthetic full-package billing restart", "checks": []}
out = pathlib.Path(sys.argv[2])


def sql(text):
    return subprocess.check_output(
        ["psql", "-h", str(root), "-p", port, "-U", "isolated_fixture",
         "-d", "isolated_fixture", "-At", "-v", "ON_ERROR_STOP=1", "-c", text],
        text=True,
    ).strip()


def http(path, token=None, body=None):
    headers = {"Content-Type": "application/json", "Sec-Fetch-Site": "same-origin"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(
        "http://127.0.0.1:6088" + path,
        data=None if body is None else json.dumps(body).encode(), headers=headers,
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as error:
        return error.code, json.load(error)


def capture(token):
    data = {}
    for endpoint in ("overview", "subscriptions", "plan-distribution"):
        status, body = http("/api/admin/billing/" + endpoint, token)
        assert status == 200, (endpoint, status, body)
        data[endpoint] = body
    return data


try:
    identity = {"email": "restart-capture@fixture.invalid", "password": "Synthetic-only-826!"}
    status, _ = http("/api/auth/register", body=identity)
    assert status == 200, ("register", status)
    sql("UPDATE users SET role='admin' WHERE email='restart-capture@fixture.invalid'")
    status, login = http("/api/auth/login", body=identity)
    assert status == 200 and login.get("token"), ("account login", status)
    status, exchange = http("/api/admin/verify-token", body={
        "token": "synthetic-admin-exchange-qualification-only"})
    assert status == 200 and exchange.get("sessionToken"), ("exchange", status)
    tokens = {"account": login["token"], "exchange": exchange["sessionToken"]}
    evidence["actual_login_statuses"] = {"account": 200, "exchange": 200}
    sql("""
    ALTER TABLE subscriptions
      ADD COLUMN IF NOT EXISTS user_id uuid,
      ADD COLUMN IF NOT EXISTS tier text,
      ADD COLUMN IF NOT EXISTS status text,
      ADD COLUMN IF NOT EXISTS current_period_start timestamptz,
      ADD COLUMN IF NOT EXISTS current_period_end timestamptz,
      ADD COLUMN IF NOT EXISTS cancel_at_period_end boolean,
      ADD COLUMN IF NOT EXISTS created_at timestamptz,
      ADD COLUMN IF NOT EXISTS updated_at timestamptz;
    INSERT INTO subscriptions
      (id,user_id,tier,status,current_period_start,current_period_end,
       cancel_at_period_end,created_at,updated_at)
    SELECT v.id::uuid,u.id,v.tier,v.status,'2026-10-01Z','2026-11-01Z',
      false,'2026-10-01Z','2026-10-01Z'
    FROM users u CROSS JOIN (VALUES
      ('11111111-1111-4111-8111-111111111111','starter','active'),
      ('22222222-2222-4222-8222-222222222222','plus','trialing'),
      ('33333333-3333-4333-8333-333333333333','starter','canceled')
    ) v(id,tier,status) WHERE u.email='restart-capture@fixture.invalid';
    """)
    before = {method: capture(token) for method, token in tokens.items()}
    evidence["before"] = before
    # Preserve full bodies before asking the supervisor to restart this cluster.
    out.write_text(json.dumps(evidence, indent=2) + "\n")
    done = root / "restart-db.done"
    previous = done.stat().st_mtime_ns if done.exists() else None
    (root / "restart-db").touch()
    deadline = time.monotonic() + 30
    while not (done.exists() and done.stat().st_mtime_ns != previous):
        assert time.monotonic() < deadline, "database restart deadline"
        time.sleep(0.2)
    evidence["restart_observed"] = True
    after = {method: capture(token) for method, token in tokens.items()}
    evidence["after"] = after
    for method in tokens:
        assert http("/api/admin/verify-session", tokens[method])[0] == 200
        for endpoint in before[method]:
            a, b = copy.deepcopy(before[method][endpoint]), copy.deepcopy(after[method][endpoint])
            timestamps = None
            if endpoint == "overview":
                timestamps = [a["data"].pop("updatedAt"), b["data"].pop("updatedAt")]
                assert timestamps[1] >= timestamps[0]
                assert a["data"]["totalSubscriptions"] == 3
                assert a["data"]["activeSubscriptions"] == 2
                assert a["data"]["mrr"] is None and a["data"]["churnRate"] is None
            assert a == b, (method, endpoint, "full body mismatch")
            evidence["checks"].append({"method": method, "endpoint": endpoint,
                                       "pass": True, "report_timestamps": timestamps})
    evidence["restart_result"] = "PASS"
    if "--failures" in sys.argv[3:]:
        evidence["failure_checks"] = []
        sql("""
        ALTER TABLE subscriptions RENAME TO fixture_subscriptions;
        CREATE FUNCTION fixture_billing_pause() RETURNS boolean
        LANGUAGE plpgsql VOLATILE AS $$
        BEGIN PERFORM pg_sleep(8); RETURN true; END $$;
        CREATE VIEW subscriptions AS
          SELECT * FROM fixture_subscriptions WHERE fixture_billing_pause();
        """)
        for method, token in tokens.items():
            for failure in ("statement_timeout", "billing_connection_termination"):
                assert http("/api/admin/verify-session", token)[0] == 200
                with concurrent.futures.ThreadPoolExecutor(max_workers=1) as executor:
                    start = time.monotonic()
                    pending = executor.submit(http, "/api/admin/billing/overview", token)
                    pid = ""
                    deadline = start + 4
                    while time.monotonic() < deadline:
                        pid = sql("""SELECT pid FROM pg_stat_activity
                        WHERE datname='isolated_fixture' AND state='active'
                        AND wait_event='PgSleep' AND query ILIKE '%count(*)%'
                        AND query ILIKE '%FROM subscriptions%'
                        AND pid <> pg_backend_pid()""")
                        if pid:
                            break
                        time.sleep(.1)
                    assert pid.isdigit(), "actual billing query sleep not observed"
                    assert http("/api/admin/verify-session", token)[0] == 200
                    if failure == "billing_connection_termination":
                        assert sql("SELECT pg_terminate_backend(" + pid + ")") == "t"
                    status, body = pending.result(timeout=10)
                    elapsed = round(time.monotonic() - start, 3)
                    assert status == 503 and body.get("code") == "BILLING_DATA_UNAVAILABLE"
                    assert elapsed < 10
                    assert http("/api/admin/verify-session", token)[0] == 200
                    evidence["failure_checks"].append({
                        "method": method, "failure": failure, "backend_pid": int(pid),
                        "database_wait_observed": "PgSleep", "authorization_during_wait": 200,
                        "http_status": status, "body": body, "elapsed_seconds": elapsed,
                        "session_after_failure": 200,
                    })
                    out.write_text(json.dumps(evidence, indent=2) + "\n")
        sql("""
        DROP VIEW subscriptions;
        ALTER TABLE fixture_subscriptions RENAME TO subscriptions;
        DROP FUNCTION fixture_billing_pause();
        """)
        evidence["failure_recovery"] = {method: capture(token) for method, token in tokens.items()}
        for method in tokens:
            for endpoint in before[method]:
                a = copy.deepcopy(before[method][endpoint])
                b = copy.deepcopy(evidence["failure_recovery"][method][endpoint])
                if endpoint == "overview":
                    a["data"].pop("updatedAt")
                    b["data"].pop("updatedAt")
                assert a == b, (method, endpoint, "post-failure seed mismatch")
        evidence["no_idle_transactions_or_lock_waiters"] = sql("""
            SELECT count(*) FROM pg_stat_activity WHERE datname='isolated_fixture'
            AND (state='idle in transaction' OR wait_event_type='Lock')
        """) == "0"
        assert evidence["no_idle_transactions_or_lock_waiters"]
        time.sleep(1.5)  # Detect deferred process exit, not just the first 503.
        for token in tokens.values():
            assert http("/api/admin/verify-session", token)[0] == 200
        evidence["failure_result"] = "PASS"
    evidence["result"] = "PASS"
except Exception as error:
    evidence["result"] = "FAIL"
    evidence["failure_type"] = type(error).__name__
    raise
finally:
    out.write_text(json.dumps(evidence, indent=2) + "\n")
    (root / "finish").touch()
