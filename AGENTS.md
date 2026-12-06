# Public source maintenance rules

This repository must remain suitable for public distribution. The owner's current instruction is to keep it public and remove sensitive information.

- Never copy an entire production Site checkout or question archive into this repository.
- Do not commit production questions, answers, solutions, hidden tests, private figures, grading records, real emails, machine paths, device/network identifiers, secrets, or real deployment IDs.
- Only `demo-content/` may contain tracked synthetic examples. Production `content/`, private assets and local hosting configuration must stay ignored.
- Preserve owner isolation and the server-only public DTO whitelist.
- Run `privacy:check`, `content:validate`, tests and an appropriate build before publishing source changes.
- Use a noreply or reserved placeholder Git identity. Do not reintroduce old commits after the privacy history rewrite.
- Existing live deployments and databases are separate; a public-source update does not authorize replacing their private data with demonstration data.
