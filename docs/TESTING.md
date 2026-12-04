# Testing

Test service rules, HTTP validation and object-level access against the selected real database configuration. Cover one-time challenge expiry and reuse, session invalidation, cross-team and cross-host denial, parallel last-seat acceptance, same-event double acceptance and retry after timeout. Reconcile roster and audit records after restore. Verify frontend workflows against the running API before calling the MVP complete.
# Live MongoDB test

Set `MONGODB_TEST_URI` to an isolated transaction-capable test deployment and run `npm run test:api`. Two simultaneous leader decisions compete for the last seat. The test checks denial for a non-leader, one acceptance, one conflict, a repeat decision and final capacity. It creates and drops a random test database. HTTP auth and email tests use substitutes.
