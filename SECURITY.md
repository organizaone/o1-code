# Security policy

## Reporting a vulnerability

Report security issues privately, through GitHub's private vulnerability reporting:
[open a new advisory](https://github.com/organizaone/o1-code/security/advisories/new).

Do not open a public issue or discussion for a vulnerability. Include what you found, how to
reproduce it, the version you tested (`o1-code --version`), and the impact you expect. You will get
an answer in the advisory thread.

This channel is for security issues only. Bugs go to the issue tracker, and questions and ideas to
the Discussions.

## Supported versions

Only the latest release receives security fixes.

## Verifying a release

Each release lists `SHA256SUMS` for its archives, and each VS Code companion has its own `.sha256`
file. The npm package `@organizaone/o1-code` is published from this repository's `publish.yml`
workflow with npm provenance, which `npm audit signatures` verifies.
