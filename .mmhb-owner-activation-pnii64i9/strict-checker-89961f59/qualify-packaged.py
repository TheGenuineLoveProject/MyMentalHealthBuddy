#!/usr/bin/env python3
"""Linux-only actual packaged-runtime qualification; never starts an owner app.

Usage: python3 qualify-packaged.py --build /tmp/mmhb-.../build --node /path/to/node
       [--npm-cli /path/to/npm-cli.js] [--test-timeout 600]
The retained /tmp/mmhb-full-* fixture contains the receipt and logs. Only the
fresh synthetic database is initialized. No network download or installation.
"""
import argparse
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import select
import shutil
import signal
import socket
import stat
import subprocess
import sys
import tempfile
import time
import traceback

HERE = Path(__file__).resolve().parent
PACKAGE_SHA = 'a2f189e3abc52533e9e02ebbf32788f713074bd8dc581d642a5a393466949e12'
LOCK_SHA = '2a9881c946c5621554ff5244621f13df820379a0dd07b3b2f8423ec4cdfdf0f4'
REQUIRED = ('server.mjs', 'schema.canonical.sql', '20261008_revocable_sessions.sql',
            'package-manifest.json', 'client/dist/index.html')
SCHEMAS = ('server/db/schema.canonical.sql', 'migrations/manual/20261008_revocable_sessions.sql',
           'server/db/migrations/private-history-additive.sql', 'migrations/manual/20261114_account_lifecycle.sql')


def need(condition, code):
    if not condition:
        raise RuntimeError(code)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def canonical_json(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':')).encode()


def ordinary(path, root=None):
    path = Path(path)
    info = path.lstat()
    need(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and path.resolve() == path, 'UNSAFE_FILE')
    if root is not None:
        need(root in path.parents, 'FILE_ESCAPES_ROOT')
    need(info.st_size <= 64 * 1024 * 1024, 'FILE_TOO_LARGE')
    flags = os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0) | getattr(os, 'O_NONBLOCK', 0)
    fd = os.open(path, flags)
    try:
        before = os.fstat(fd)
        with os.fdopen(os.dup(fd), 'rb') as reader:
            data = reader.read(64 * 1024 * 1024 + 1)
        after = os.fstat(fd)
        stamp = lambda s: (s.st_dev, s.st_ino, s.st_size, s.st_mtime_ns, s.st_ctime_ns, s.st_mode)
        need(stamp(info) == stamp(before) == stamp(after) == stamp(path.lstat()), 'SOURCE_CHANGED')
        need(len(data) == info.st_size, 'SOURCE_CHANGED')
        return data
    finally:
        os.close(fd)


def inventory(root):
    """Package output should already flatten links: reject all links/specials."""
    need(root.is_dir() and not root.is_symlink() and root.resolve() == root, 'UNSAFE_PACKAGE_ROOT')
    entries = []
    total = 0
    for current, directories, files in os.walk(root, followlinks=False):
        for name in sorted(directories + files):
            path = Path(current) / name
            info = path.lstat()
            need(not stat.S_ISLNK(info.st_mode), 'PACKAGE_LINK_FORBIDDEN')
            need(name != '.npmrc' and not name.startswith('.env'), 'PACKAGE_CONFIG_FORBIDDEN')
            relative = path.relative_to(root).as_posix()
            entry = {'path': relative, 'mode': stat.S_IMODE(info.st_mode)}
            if stat.S_ISDIR(info.st_mode):
                entry['type'] = 'directory'
            else:
                need(stat.S_ISREG(info.st_mode), 'PACKAGE_SPECIAL_FILE')
                data = ordinary(path, root)
                total += len(data)
                entry.update(type='file', bytes=len(data), sha256=digest(data))
            entries.append(entry)
            need(len(entries) <= 100000 and total <= 512 * 1024 * 1024, 'PACKAGE_BUDGET_EXCEEDED')
    return sorted(entries, key=lambda item: item['path'])


def no_configs(build):
    for directory in (build, build / 'client'):
        need(directory.is_dir() and directory.resolve() == directory, 'UNSAFE_BUILD_DIRECTORY')
        need(not any(p.name == '.npmrc' or p.name.startswith('.env') for p in directory.iterdir()), 'AMBIENT_CONFIG_FORBIDDEN')


def validate_build(value):
    build = Path(value).absolute()
    need(build.resolve() == build and build.is_dir(), 'UNSAFE_BUILD_PATH')
    need(re.match(r'^/(tmp/mmhb-[^/]+|home/runner/mmhb-[^/]+)(/|$)', str(build)) is not None,
         'EXPLICIT_ISOLATED_BUILD_REQUIRED')
    need(Path('/home/runner/workspace') not in (build, *build.parents), 'ACTIVE_OWNER_ROOT_FORBIDDEN')
    no_configs(build)
    need(digest(ordinary(build / 'package.json', build)) == PACKAGE_SHA, 'CURRENT_PACKAGE_MISMATCH')
    need(digest(ordinary(build / 'package-lock.json', build)) == LOCK_SHA, 'CURRENT_LOCK_MISMATCH')
    for relative in ('scripts/check-contract-routes.sh', 'scripts/verify-foundation.mjs'):
        need(b'VERIFY_BASE_URL' in ordinary(build / relative, build), 'TEST_URL_CONTRACT_MISSING')
    for relative in REQUIRED:
        need(len(ordinary(build / 'dist' / relative, build / 'dist')) > 0, 'REQUIRED_ARTIFACT_EMPTY')
    for relative in SCHEMAS:
        need(len(ordinary(build / relative, build)) > 0, 'REQUIRED_SCHEMA_EMPTY')
    return build


def copy_package(build, work):
    before = inventory(build / 'dist')
    app = work / 'app'
    app.mkdir(mode=0o700)
    # No fallback to the workspace's dependencies or ancestor node_modules.
    for ancestor in (app, *app.parents):
        need(not os.path.lexists(ancestor / 'node_modules'), 'ANCESTOR_NODE_MODULES_FORBIDDEN')
    shutil.copytree(build / 'dist', app / 'dist', symlinks=False)
    need(inventory(app / 'dist') == before == inventory(build / 'dist'), 'PACKAGE_COPY_DRIFT')
    for source, packaged in zip(SCHEMAS[:2], REQUIRED[1:3]):
        need(ordinary(build / source, build) == ordinary(app / 'dist' / packaged, app / 'dist'), 'PACKAGED_SQL_MISMATCH')
    sql = ordinary(app / 'dist/20261008_revocable_sessions.sql', app / 'dist')
    manifest = json.loads(ordinary(app / 'dist/package-manifest.json', app / 'dist'))
    need(manifest.get('version') == 1 and manifest.get('automaticallyApplied') is False and manifest.get('artifacts') == [{
        'path': '20261008_revocable_sessions.sql', 'source': SCHEMAS[1], 'bytes': len(sql), 'sha256': digest(sql)
    }], 'PACKAGED_SQL_MANIFEST_MISMATCH')
    schema_dir = work / 'schemas'
    schema_dir.mkdir(mode=0o700)
    schema_records = []
    for index, relative in enumerate(SCHEMAS):
        content = ordinary(build / relative, build)
        # psql is used only as a SQL loader, never as a shell or connection script.
        need(not re.search(rb'(?m)^\s*\\', content) and not re.search(rb'\bPROGRAM\s+[\'\"]', content, re.I), 'SCHEMA_META_COMMAND_FORBIDDEN')
        target = schema_dir / ('%02d.sql' % index)
        target.write_bytes(content)
        target.chmod(0o600)
        schema_records.append({'source': relative, 'sha256': digest(content), 'copy': str(target)})
    return app, before, schema_records


def private_environment(work, node, tool_path):
    for name in ('home', 'tmp', 'socket', 'npm-cache'):
        (work / name).mkdir(mode=0o700)
    for name in ('npm-user.conf', 'npm-global.conf'):
        (work / name).write_bytes(b'')
        (work / name).chmod(0o600)
    return {
        'PATH': str(node.parent) + os.pathsep + tool_path,
        'HOME': str(work / 'home'), 'TMPDIR': str(work / 'tmp'), 'LANG': 'C', 'LC_ALL': 'C',
        'CI': 'true', 'DOTENV_CONFIG_PATH': '/dev/null',
        'npm_config_userconfig': str(work / 'npm-user.conf'),
        'npm_config_globalconfig': str(work / 'npm-global.conf'),
        'npm_config_cache': str(work / 'npm-cache'), 'npm_config_offline': 'true',
        'npm_config_audit': 'false', 'npm_config_fund': 'false', 'npm_config_update_notifier': 'false',
    }


class Proc:
    """Linux process/socket identity; signals always use pinned pidfds."""
    def __init__(self, root=Path('/proc')):
        self.root = root

    def identity(self, pid):
        folder = self.root / str(pid)
        raw = (folder / 'stat').read_text()
        fields = raw[raw.rfind(') ') + 2:].split()
        need(len(fields) >= 20, 'INVALID_PROCESS_STAT')
        return {'pid': pid, 'startTicks': fields[19], 'pgrp': int(fields[2]), 'session': int(fields[3])}

    def members(self, leader):
        result = []
        for folder in self.root.iterdir():
            if folder.name.isdigit():
                try:
                    item = self.identity(int(folder.name))
                except (FileNotFoundError, ProcessLookupError):
                    continue
                if item['pgrp'] == leader and item['session'] == leader:
                    result.append(item)
        return result

    def pin(self, identity):
        need(self.identity(identity['pid']) == identity, 'PROCESS_IDENTITY_CHANGED')
        fd = os.pidfd_open(identity['pid'], 0)
        try:
            need(self.identity(identity['pid']) == identity, 'PROCESS_IDENTITY_CHANGED')
        except BaseException:
            os.close(fd)
            raise
        return fd

    def send(self, fd, sig):
        signal.pidfd_send_signal(fd, sig)

    def close(self, fd):
        os.close(fd)

    def alive(self, fd):
        # pidfds become readable on exit, including unreaped zombies. Signal 0
        # alone would incorrectly count a zombie as a still-running fixture.
        return not bool(select.select([fd], [], [], 0)[0])

    def socket_inodes(self, pid):
        result = set()
        for entry in (self.root / str(pid) / 'fd').iterdir():
            try:
                target = os.readlink(entry)
            except FileNotFoundError:
                continue
            match = re.fullmatch(r'socket:\[([0-9]+)\]', target)
            if match:
                result.add(match.group(1))
        return result

    def listener(self, identity, port):
        need(self.identity(identity['pid']) == identity, 'LAUNCHED_PROCESS_CHANGED')
        matches = []
        for filename in ('tcp', 'tcp6'):
            try:
                rows = (self.root / 'net' / filename).read_text().splitlines()[1:]
            except FileNotFoundError:
                # Linux omits tcp6 when IPv6 is disabled in this namespace.
                # The IPv4 table remains mandatory for this IPv4-only fixture.
                if filename == 'tcp6':
                    continue
                raise
            for line in rows:
                row = line.split()
                if len(row) > 9 and row[3] == '0A' and int(row[1].split(':')[1], 16) == port:
                    matches.append((filename, row[1].split(':')[0], row[9]))
        if not matches:
            return None
        need(len(matches) == 1 and matches[0][0:2] == ('tcp', '0100007F'), 'UNEXPECTED_LISTENER_ADDRESS')
        inode = matches[0][2]
        need(inode in self.socket_inodes(identity['pid']), 'PORT_OWNED_BY_ANOTHER_PROCESS')
        need(self.identity(identity['pid']) == identity, 'LAUNCHED_PROCESS_CHANGED')
        return {'pid': identity['pid'], 'startTicks': identity['startTicks'], 'inode': inode,
                'address': '127.0.0.1', 'port': port}


class OwnedProcess:
    def __init__(self, process, proc):
        self.process, self.proc = process, proc
        self.identity, self.pins = None, {}
        try:
            item = proc.identity(process.pid)
            need(item['pgrp'] == process.pid and item['session'] == process.pid, 'CHILD_SESSION_NOT_ISOLATED')
            self.identity = item
            self.pins[process.pid] = (item, proc.pin(item))
        except (FileNotFoundError, ProcessLookupError):
            need(process.poll() is not None, 'CHILD_IDENTITY_UNAVAILABLE')

    def exited(self):
        if self.identity is None:
            return self.process.poll() is not None
        # Do not reap the leader yet. Its zombie retains the original PID/SID
        # anchor, so an orphaned same-session child can still be proven ours.
        return not self.proc.alive(self.pins[self.process.pid][1])

    def capture(self):
        if self.identity is None:
            need(self.process.poll() is not None, 'MISSING_CHILD_IDENTITY')
            return
        need(self.proc.identity(self.process.pid) == self.identity, 'CHILD_IDENTITY_CHANGED')
        members = self.proc.members(self.process.pid)
        need(self.proc.identity(self.process.pid) == self.identity, 'CHILD_IDENTITY_CHANGED')
        for item in members:
            need(int(item['startTicks']) >= int(self.identity['startTicks']), 'UNPROVEN_SESSION_MEMBER')
            previous = self.pins.get(item['pid'])
            if previous is not None:
                need(previous[0] == item, 'CHILD_PID_REUSED')
                continue
            try:
                self.pins[item['pid']] = (item, self.proc.pin(item))
            except (FileNotFoundError, ProcessLookupError):
                continue

    def stop(self):
        """Retain leader until orphan discovery; signal only pinned members."""
        errors = []
        for sig, seconds in ((signal.SIGTERM, 2), (signal.SIGKILL, 2)):
            sent = set()
            end = time.monotonic() + seconds
            while True:
                try:
                    self.capture()  # also after leader exit; its PID is unreaped
                except BaseException as error:
                    errors.append(type(error).__name__)
                for _, fd in self.pins.values():
                    try:
                        if fd not in sent and self.proc.alive(fd):
                            self.proc.send(fd, sig)
                            sent.add(fd)
                    except ProcessLookupError:
                        pass
                if not any(self.proc.alive(fd) for _, fd in self.pins.values()):
                    # A final new /proc snapshot catches a last child forked
                    # between the preceding snapshot and its parent's exit.
                    try:
                        self.capture()
                    except BaseException as error:
                        errors.append(type(error).__name__)
                    if not any(self.proc.alive(fd) for _, fd in self.pins.values()):
                        break
                if time.monotonic() >= end:
                    break
                time.sleep(0.05)
        alive = [item['pid'] for item, fd in self.pins.values() if self.proc.alive(fd)]
        # Reap only after membership discovery and all owned-process signals.
        self.process.poll()
        for _, fd in self.pins.values():
            self.proc.close(fd)
        self.pins.clear()
        need(not alive and not errors, 'OWNED_PROCESS_CLEANUP_INCOMPLETE')
        return {'leaderPid': self.process.pid, 'stopped': True, 'signalsUsedPidfds': True,
                'unreapedSessionAnchorUsed': self.identity is not None}


class Runner:
    def __init__(self, work, proc):
        self.work, self.proc, self.children = work, proc, []
        self.cleanup_results = []

    def start(self, name, command, cwd, env):
        with (self.work / (name + '.log')).open('wb') as log:
            child = subprocess.Popen([str(value) for value in command], cwd=cwd, env=env,
                                     stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT,
                                     start_new_session=True, close_fds=True)
        try:
            owned = OwnedProcess(child, self.proc)
        except BaseException:
            # Popen owns this unreaped direct child; its PID cannot be recycled
            # before we reap it. Pin it before any emergency signal, even when
            # /proc identity inspection failed during initialization.
            if child.poll() is None:
                fd = os.pidfd_open(child.pid, 0)
                try:
                    signal.pidfd_send_signal(fd, signal.SIGKILL)
                    child.wait(timeout=5)
                finally:
                    os.close(fd)
            raise
        self.children.append(owned)
        return owned

    def run(self, name, command, cwd, env, timeout):
        owned = self.start(name, command, cwd, env)
        deadline = time.monotonic() + timeout
        while not owned.exited():
            owned.capture()
            need(time.monotonic() < deadline, 'COMMAND_TIMEOUT_' + name)
            time.sleep(0.1)
        # Discover orphaned descendants while the exited leader stays unreaped.
        self.cleanup_results.append(owned.stop())
        status = owned.process.returncode
        self.children.remove(owned)
        need(status == 0, 'COMMAND_FAILED_' + name)
        return (self.work / (name + '.log')).read_bytes()

    def cleanup(self):
        errors = []
        for owned in reversed(self.children):
            try:
                self.cleanup_results.append(owned.stop())
            except BaseException as error:
                errors.append(type(error).__name__)
        self.children.clear()
        return {'status': 'PASS' if not errors else 'INCOMPLETE', 'processes': self.cleanup_results, 'errors': errors}


def free_port(exclude=()):
    for _ in range(20):
        with socket.socket() as reservation:
            reservation.bind(('127.0.0.1', 0))
            port = reservation.getsockname()[1]
        if port not in exclude:
            return port
    raise RuntimeError('NO_UNIQUE_FIXTURE_PORT')


def wait_listener(owned, port, timeout):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        need(not owned.exited() and owned.identity is not None, 'FIXTURE_PROCESS_EXITED')
        owned.capture()
        binding = owned.proc.listener(owned.identity, port)
        if binding:
            return binding
        time.sleep(0.1)
    raise RuntimeError('FIXTURE_LISTEN_TIMEOUT')


def http_get(owned, port, route):
    before = owned.proc.listener(owned.identity, port)
    need(before is not None, 'FIXTURE_LISTENER_MISSING')
    connection = http.client.HTTPConnection('127.0.0.1', port, timeout=3)
    try:
        connection.request('GET', route, headers={'Connection': 'close'})
        response = connection.getresponse()
        content = response.read(2 * 1024 * 1024 + 1)
        need(len(content) <= 2 * 1024 * 1024, 'HTTP_RESPONSE_TOO_LARGE')
        result = {'status': response.status, 'contentType': response.getheader('Content-Type', ''), 'body': content}
    finally:
        connection.close()
    need(owned.proc.listener(owned.identity, port) == before, 'FIXTURE_LISTENER_CHANGED')
    return result


def smoke(owned, port, timeout):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        need(not owned.exited(), 'PACKAGED_PROCESS_EXITED')
        try:
            ready = http_get(owned, port, '/readyz')
            if ready['status'] == 200 and json.loads(ready['body']).get('status') == 'ready':
                break
        except (OSError, json.JSONDecodeError, http.client.HTTPException):
            pass
        time.sleep(0.2)
    else:
        raise RuntimeError('PACKAGED_READINESS_TIMEOUT')
    results = []
    for route, expected in (('/readyz', 200), ('/ready', 200), ('/api/health', 200), ('/', 200),
                            ('/api/account/export', 401), ('/api/account/sessions', 401)):
        response = http_get(owned, port, route)
        need(response['status'] == expected, 'PACKAGED_HTTP_SMOKE_FAILED_' + route)
        if route == '/':
            need('text/html' in response['contentType'] and b'<html' in response['body'].lower(), 'PACKAGED_FRONTEND_NOT_HTML')
        results.append({'route': route, 'status': response['status'], 'bytes': len(response['body'])})
    return results


def qualify(args):
    need(sys.platform == 'linux' and hasattr(os, 'pidfd_open') and hasattr(signal, 'pidfd_send_signal'), 'LINUX_PIDFD_REQUIRED')
    build = validate_build(args.build)
    node = Path(args.node or shutil.which('node') or '').resolve()
    npm = Path(args.npm_cli or shutil.which('npm') or '').resolve()
    need(node.is_file() and os.access(node, os.X_OK) and npm.is_file(), 'NODE_NPM_UNAVAILABLE')
    tools = {name: shutil.which(name) for name in ('openssl', 'initdb', 'postgres', 'psql')}
    need(all(tools.values()), 'POSTGRES_TLS_TOOLS_UNAVAILABLE')
    work = Path(tempfile.mkdtemp(prefix='mmhb-full-', dir='/tmp'))
    work.chmod(0o700)
    receipt = {'status': 'RUNNING', 'fixture': str(work), 'build': str(build),
        'identityProvider': 'MOCKED_OIDC_DISCOVERY_ONLY', 'externalProviders': 'BLOCKED',
        'database': 'FRESH_SYNTHETIC_TLS_POSTGRES', 'applicationDatabaseAccessed': False,
        'allArtifactsRequired': list(REQUIRED), 'accountLifecycle36': 'SEPARATE_GATE_REQUIRED',
        'activeApplicationModified': False, 'deploymentPerformed': False, 'startedAt': time.time()}
    runner = Runner(work, Proc())
    def save():
        (work / 'receipt.json').write_text(json.dumps(receipt, indent=2) + '\n')
    save()
    print(json.dumps({'status': 'PACKAGED_QUALIFICATION_STARTED', 'fixture': str(work)}), flush=True)
    failure = None
    previous_handlers = {}
    def interrupted(signum, frame):
        raise RuntimeError('QUALIFICATION_INTERRUPTED_' + str(signum))
    for sig in (signal.SIGTERM, signal.SIGINT):
        previous_handlers[sig] = signal.signal(sig, interrupted)
    try:
        clean = private_environment(work, node, os.environ.get('PATH', '/usr/bin:/bin'))
        need(runner.run('node-version', [node, '--version'], work, clean, 10).decode().strip().startswith('v24.'), 'NODE_24_REQUIRED')
        app, package, schemas = copy_package(build, work)
        receipt.update(packageTreeSha256=digest(canonical_json(package)), artifacts={relative: digest(ordinary(app / 'dist' / relative, app / 'dist')) for relative in REQUIRED}, schemas=schemas)
        barrier = ordinary(HERE / 'packaged-network-barrier.mjs', HERE)
        (app / 'barrier.mjs').write_bytes(barrier)
        receipt['barrierSha256'] = digest(barrier)
        pg_port = free_port()
        app_port = free_port((pg_port,))
        password = secrets.token_hex(24)
        (work / 'pg-password').write_text(password + '\n')
        (work / 'pg-password').chmod(0o600)
        runner.run('certificate', [tools['openssl'], 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1', '-keyout', work / 'server.key', '-out', work / 'server.crt'], work, clean, 30)
        (work / 'server.key').chmod(0o600)
        runner.run('initdb', [tools['initdb'], '-D', work / 'data', '-U', 'fixture_admin', '--auth-local=trust', '--auth-host=scram-sha-256', '--pwfile=' + str(work / 'pg-password'), '--no-locale'], work, clean, 30)
        (work / 'data/pg_hba.conf').write_text('local all fixture_admin trust\nlocal all all reject\nhostssl all fixture_admin 127.0.0.1/32 scram-sha-256\nhost all all 0.0.0.0/0 reject\nhost all all ::/0 reject\n')
        pg = runner.start('postgres', [tools['postgres'], '-D', work / 'data', '-k', work / 'socket', '-p', pg_port, '-h', '127.0.0.1', '-c', 'unix_socket_permissions=0700', '-c', 'ssl=on', '-c', 'ssl_cert_file=' + str(work / 'server.crt'), '-c', 'ssl_key_file=' + str(work / 'server.key')], work, clean)
        receipt['postgresBinding'] = wait_listener(pg, pg_port, 30)
        psql = [tools['psql'], '-X', '-h', work / 'socket', '-p', pg_port, '-U', 'fixture_admin', '-v', 'ON_ERROR_STOP=1']
        runner.run('create-database', psql + ['-d', 'postgres', '-c', 'CREATE DATABASE fixture_runtime'], work, clean, 20)
        for index, schema in enumerate(schemas):
            runner.run('schema-' + str(index), psql + ['-d', 'fixture_runtime', '-f', schema['copy']], work, clean, 30)
        tls_env = {**clean, 'PGPASSWORD': password, 'PGSSLMODE': 'verify-full', 'PGSSLROOTCERT': str(work / 'server.crt')}
        tls = runner.run('tls-proof', [tools['psql'], '-X', '-h', '127.0.0.1', '-p', pg_port, '-U', 'fixture_admin', '-d', 'fixture_runtime', '-v', 'ON_ERROR_STOP=1', '-Atc', 'SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()'], work, tls_env, 20)
        need(tls.strip() == b't', 'FIXTURE_TLS_NOT_VERIFIED')
        receipt['tlsVerified'] = True
        fixture_env = {**clean, 'NODE_ENV': 'production', 'PORT': str(app_port), 'BIND_HOST': '127.0.0.1',
            'ISOLATED_SOCKET': str(work / 'socket'), 'ISOLATED_PG_PORT': str(pg_port),
            'ISSUER_URL': 'https://identity.fixture.invalid', 'REPL_ID': 'isolated-fixture',
            'ADMIN_TOKEN': 'synthetic-admin-qualification-only', 'OPENAI_API_KEY': 'synthetic-unusable-fixture-only',
            'JWT_SECRET': 'synthetic-qualification-secret-at-least-32-characters',
            'JWT_REFRESH_SECRET': 'synthetic-refresh-qualification-at-least-32-characters',
            'SESSION_SECRET': 'synthetic-session-qualification-at-least-32-characters',
            'DATABASE_URL': 'postgresql://fixture_admin:' + password + '@127.0.0.1:' + str(pg_port) + '/fixture_runtime',
            'PGSSLROOTCERT': str(work / 'server.crt'), 'HEAL_AUTO_ENABLED': 'false'}
        launched = runner.start('packaged-runtime', [node, '--import', app / 'barrier.mjs', app / 'dist/server.mjs'], app, fixture_env)
        receipt['packagedBinding'] = wait_listener(launched, app_port, 60)
        receipt['smokeBeforeTests'] = smoke(launched, app_port, 60)
        need(not pg.exited() and runner.proc.listener(pg.identity, pg_port) == receipt['postgresBinding'], 'FIXTURE_POSTGRES_CHANGED')
        save()
        test_env = {**clean, 'NODE_ENV': 'test', 'VERIFY_BASE_URL': 'http://127.0.0.1:' + str(app_port)}
        no_configs(build)
        runner.run('npm-test', [node, npm, '--offline', '--no-audit', '--no-fund', 'test'], build, test_env, args.test_timeout)
        receipt['npmTest'] = {'status': 'PASS', 'VERIFY_BASE_URL': test_env['VERIFY_BASE_URL'], 'pretestIncluded': True, 'foundationIncluded': True, 'configuredDatabaseOrProviderCredentialsInherited': False}
        receipt['smokeAfterTests'] = smoke(launched, app_port, 10)
        need(not pg.exited() and runner.proc.listener(pg.identity, pg_port) == receipt['postgresBinding'], 'FIXTURE_POSTGRES_CHANGED')
        need(runner.proc.listener(launched.identity, app_port) == receipt['packagedBinding'], 'PACKAGED_LISTENER_CHANGED')
        need(inventory(app / 'dist') == package == inventory(build / 'dist'), 'PACKAGED_ARTIFACT_DRIFT')
        validate_build(build)
        for item in schemas:
            need(digest(ordinary(build / item['source'], build)) == item['sha256'], 'SCHEMA_SOURCE_DRIFT')
        receipt['status'] = 'PACKAGED_RUNTIME_QUALIFICATION_PASS'
    except BaseException as error:
        failure = error
        private_error = work / 'private-exception.log'
        with open(private_error, 'w', opener=lambda path, flags: os.open(path, flags, 0o600)) as stream:
            traceback.print_exc(file=stream)
        receipt['status'] = 'PACKAGED_RUNTIME_QUALIFICATION_FAIL'
        receipt['failure'] = {'type': type(error).__name__, 'code': str(error) if isinstance(error, RuntimeError) else 'SEE_PRIVATE_LOGS'}
        receipt['failure']['privateLog'] = str(private_error)
    finally:
        # Ignore repeat interruption only during bounded owned-process cleanup.
        for sig in previous_handlers:
            signal.signal(sig, signal.SIG_IGN)
        receipt['cleanup'] = runner.cleanup()
        # A clean postmaster shutdown waits for its backends and removes this
        # owned fixture PID file. Never claim PG cleanup after a forced crash.
        receipt['cleanup']['postgresCleanShutdown'] = not os.path.lexists(work / 'data/postmaster.pid')
        if not receipt['cleanup']['postgresCleanShutdown']:
            receipt['cleanup']['status'] = 'INCOMPLETE'
        if receipt['cleanup']['status'] != 'PASS':
            receipt['status'] = 'PACKAGED_RUNTIME_CLEANUP_INCOMPLETE'
        receipt['finishedAt'] = time.time()
        save()
        for sig, handler in previous_handlers.items():
            signal.signal(sig, handler)
        print(json.dumps({'status': receipt['status'], 'receipt': str(work / 'receipt.json'), 'fixture': str(work)}), flush=True)
    return 0 if receipt['status'] == 'PACKAGED_RUNTIME_QUALIFICATION_PASS' and failure is None else 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--build', required=True)
    parser.add_argument('--node')
    parser.add_argument('--npm-cli')
    parser.add_argument('--test-timeout', type=int, default=600)
    args = parser.parse_args()
    need(10 <= args.test_timeout <= 1800, 'INVALID_TEST_TIMEOUT')
    return qualify(args)


if __name__ == '__main__':
    sys.exit(main())
