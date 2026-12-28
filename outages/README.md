# Outages and engineering incidents

Keep dated, paired records: `YYYY-MM-DD-short-slug.md` for the human-readable
incident and matching `.json` for the structured summary. Follow `schema.json`.
Use UTC dates and include the observed symptom, root cause (or say it remains
unproven), resolution or outstanding gate, verification, and public evidence.
Keep discovered defects separate from suspected causes of unrelated failures.
Do not include raw logs, credentials, personal information, access tokens or
private operational context. Unresolved incidents must remain explicitly open;
a proposed fix does not establish recovery.

Validation: `python3 -B -m unittest discover -s tests/outages -v` checks the
schema's supported fields, dates, exact pairing, and evidence references without
network or dependency installation.
