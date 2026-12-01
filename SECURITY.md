# Security policy

## Report a problem privately

Please do not open a public issue for a security problem.
Open a private report instead:

1. Go to <https://github.com/isatimur/invoice-md/security/advisories/new>.
2. Describe the problem, the version or commit, and the steps to reproduce it.
3. Attach a small invoice JSON file that shows it, if you have one. Use invented names and placeholder bank details.

Only the maintainer can read the report.
The maintainer aims to answer within seven days.
When a fix ships, the advisory credits you, unless you ask to stay anonymous.

## Supported versions

Only the newest release gets fixes.

## What counts

Good reports for this project include:

- an invoice JSON file that makes `render` write HTML that runs a script, breaks out of an attribute, or loads a remote resource the JSON does not name;
- a `logo` or payment link that the validator accepts but should reject, such as a `javascript:` URL;
- a file path option that reads or writes outside the folder the user asked for;
- money maths that gives a wrong total without an error.

A wrong total is also a correctness bug.
If it is not a security risk, a public issue is fine.

## What invoice-md does not do

invoice-md has no runtime dependencies and no server. The CLI makes no network requests.
It reads the JSON file you give it, plus a local logo image if the JSON names one, and writes HTML, CSV or PDF.
A rendered page loads a remote logo only when the JSON gives an `https://` logo URL.
`pdf` uses Playwright only if you installed it yourself.
