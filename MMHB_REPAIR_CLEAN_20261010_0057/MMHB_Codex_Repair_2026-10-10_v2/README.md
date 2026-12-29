# Apply the cumulative MMHB development repairs

**No Replit AI is required. Release remains NO-GO.** This package updates an existing MMHB project; it does not install dependencies, commit, migrate, activate or deploy anything.

The installer accepts either the exact original handoff bytes or the earlier reviewed repair bytes where a file changed again. It refuses every unknown edit, validates each payload hash, previews by default and keeps an owner-only backup when applying.

## Apply in the ordinary project Shell

1. Extract this folder into the project tree.
2. From the project root, preview without writing:

   ```bash
   python3 -I MMHB_Codex_Repair_2026-10-10_v2/apply_repair.py
   ```

3. Review the listed paths. If preview succeeds, apply:

   ```bash
   python3 -I MMHB_Codex_Repair_2026-10-10_v2/apply_repair.py --apply
   ```

   If any path differs from both reviewed versions, preserve it and reconcile it. Do not force an overwrite or delete the detector. Multi-file writes use guarded rollback but are not a database transaction.

4. Run the dependency-free focused checks:

   ```bash
   node --experimental-vm-modules --test scripts/security/test-account-draft-confirmation.mjs
   node --test scripts/security/test-auth-response-fences.mjs
   node --test scripts/security/test-account-export-session-fence.mjs
   node --test scripts/security/test-private-history-delivery.mjs
   node --test scripts/security/test-private-save-completion-fences.mjs
   node --test scripts/security/test-modal-focus-contracts.mjs
   node --test scripts/security/test-revenue-admin-contract.mjs
   node --test scripts/security/test-equal-json.mjs
   node scripts/security/verify-sensitive-path-guard.mjs
   node scripts/security/verify-auth-session-contracts.mjs
   node scripts/security/verify-rate-limit-ip-spoof.mjs
   node scripts/security/verify-session-verifiers.mjs
   node scripts/safety/verify-safety-guardrails.mjs
   node scripts/billing/verify-stripe-contract.mjs
   node scripts/security/verify-postgres-tls-policy.mjs
   ```

   The mounted React checks need the application dependencies or a separately pinned harness; their prior controlled execution is recorded in the report. These focused checks do not replace full installation, build, server, database or native-browser acceptance.

5. Generate the expanded source handoff with collector v4:

   ```bash
   python3 -I MMHB_Codex_Repair_2026-10-10_v2/export_mmhb_source.py
   ```

6. Review the omission report locally, then upload the new ZIP. Do not upload `.env` files, connection strings, passwords, tokens, database dumps, backups, customer data or mutable publishing-state files. Credential-flagged source remains omitted for separate local review.

Read `MMHB_Direct_Source_Continuation_2026-10-10.md`, `PATCH_MANIFEST.json` and `application.patch` before applying. After the v4 handoff is validated, the next phase is genuine clean installation, dependency verification, typecheck, frontend build, server packaging, isolated boot and the remaining browser/database/accessibility acceptance—not production cutover.
