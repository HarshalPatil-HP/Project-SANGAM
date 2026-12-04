# Decisions

## DEC-001 — MongoDB persistence (accepted)
- Decision: Use MongoDB for the MERN backend. The PostgreSQL design in the earlier PDF is superseded.
- Why: The user confirmed MERN. The draft architecture explicitly relies on PostgreSQL row locks and database row-level security. The PRD requires the resulting capacity, uniqueness, isolation and recovery behavior.
- Alternatives considered: MongoDB replica-set transactions with a shared team write to serialize capacity-changing operations, a unique active membership constraint and mandatory application-scoped authorization. PostgreSQL preserves the diagram's row locks and database isolation boundary.
- Impact: Determines deployment, models, transaction strategy and tenant-isolation verification. MongoDB requires an explicit replacement for SQL row-level security.
- Date: 2026-12-04
