# Staging deploy diagnosis

Checked the MyMentalHealthBuddy-Staging Replit deployment on 2026-12-30.

- Latest deployment `ab336c5b-d1b0-42cf-8522-4de73dd47485` succeeded at 01:11 UTC.
- During startup, `GET /` returned 500 until the server logged that it was listening on port 5000. The deployment then succeeded.
- The earlier failed deployment on 2026-12-14 stopped while pushing the Repl layer. The logs do not show an application compile error, a missing dependency, or a wrong port.
- The repository still contained tracked review zips, backup trees, and one-off scripts. Those files made the deploy upload larger. They are removed from the tree and excluded by `.replitignore`. Git history still contains them.

No deploy was started from this change.
