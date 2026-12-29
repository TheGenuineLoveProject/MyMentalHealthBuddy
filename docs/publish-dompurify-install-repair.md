# Publishing installation failure — targeted repair

Inspected failed build `194a3a3c-d08a-4fa9-b7d4-3f89f1b28246`.
Failure occurs in npm installation before compilation: E403 for DOMPurify3.4.16,
blocked by the Replit/Socket package security policy citing a critical CVE.
The logs do not identify a CVE number. The npm major-version notice is unrelated.

Applied only the DOMPurify3.4.17 manifest/lockfile update. The normal package
installation tool succeeded through the configured firewall, without bypassing
the registry/security policy or removing sanitization. Although installed modules
were reconciled, the lockfile diff contains only the root dependency requirement
and DOMPurify entry. Existing untracked MMHB scripts were untouched.

Verification:
- PASS: policy-mediated installation of3.4.17.
- PASS: frontend build and TypeScript noEmit in an isolated source copy.
- Initial package check rejected a symlinked node_modules root as designed.
  A full dependency-tree copy then exceeded the command timeout; this is not a
  demonstrated application/package defect.
- PASS: frontend build and full server-package build using the workspace's
  ordinary installed dependency directory and a sanitized build environment.
  The build script bundles without executing the server, SQL or external services.
- PASS: public /blog preview renders; anonymous401 logged separately.
- UNRUN: four malicious/safe-HTML sanitization assertions. The local headless
  browser could not launch because libglib-2.0.so.0 was unavailable. No application
  assertion ran; no assertion failure or security-wide pass is claimed.
- Not run: new clean installation, complete qualification/runtime suite or a
  publish retry. Installed dependencies were reused for build verification.

Only package.json and package-lock.json application configuration changed.
No publishing settings, configured services, secrets or databases were changed.
No server was started for qualification, no production cutover was performed,
and no publishing action was initiated. Existing Task60 release gates still apply.

Logs: /tmp/mmhb-publish-root-build.log,
/tmp/mmhb-publish-root-package.log, /tmp/mmhb-publish-type.log.
The historical deployment metadata still lists an older successful live build;
this does not establish runtime health or deployment of this repair.
