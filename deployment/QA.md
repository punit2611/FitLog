# Public vault candidate checks

## Local

- PGlite with simulated Supabase Auth roles. Verified anonymous table denial, unconfirmed user denial, one vault per account, two owners using an identical record ID, cross-owner read/write rejection, stale edit rejection, owner-only totals, administrator deletion protection, fresh-session requirement and deletion cascade for a disposable user.
- Chromium and WebKit with local synthetic identities and mocked API. Verified registration UI, vault confirmation, encrypted IndexedDB and request shapes, rejection of modified metadata, offline edit, repeated sync without duplicate writes, opening the same vault in another context, account separation, deletion propagation, synthetic owner import, aggregate display and self-deletion UI. Chromium also reopened the cached site offline and rejected the wrong vault key.
- An initial WebKit signup fixture encountered a 422 response using a fictional address. The final tests substitute an invalid test hostname in a temporary build and intercept requests. Both browser suites completed in the isolated setup.

## Outstanding

No production migration or public registration was performed. Actual hosted Auth, SMTP confirmation, recovery, Supabase session behavior, PostgREST grants, owner import from real devices, deletion and backup restoration require staging checks. No real iPhone or independent security audit was used. Earlier RC9 results do not certify this branch.
