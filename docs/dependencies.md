# Dependencies & Security Alerts

This document covers dependency management patterns, Dependabot workflows, and how to handle transitive vulnerability alerts in this project.

## 1. How Dependabot Works Here

Dependabot is configured in [.github/dependabot.yml](../.github/dependabot.yml) for `npm` (root `/` and `/functions`) and `github-actions`, with `minor-and-patch` grouping. It opens PRs automatically for **direct** dependency updates, but **cannot** create PRs for transitive (indirect) dependencies — those require manual intervention.

When a Dependabot alert appears without a corresponding PR, it means the vulnerable package is a transitive dependency. See section 3 for how to handle those.

## 2. Transitive Dependency Vulnerabilities — Decision Guide

When a Dependabot alert has no auto-fix PR, evaluate using this checklist:

1. **Is it dev-only?** Run `pnpm why <pkg>` — if the chain goes through a `devDependency`, it never reaches production.
2. **Is the vulnerable code path exercised?** Check if the specific vulnerable API (e.g. a specific function with a specific argument) is actually called.
3. **Can it be fixed via override?** Try `pnpm.overrides` — but verify with `pnpm test` that nothing breaks.
4. **If not fixable:** Dismiss the alert on GitHub with a clear justification.

## 3. Active pnpm.overrides

The following overrides were added to force patched versions of transitive dependencies that upstream packages haven't updated yet. **Remove each entry once `pnpm why <pkg>` no longer shows the vulnerable version without the override.**

| File | Package | Override | Fixes | Remove when |
|---|---|---|---|---|
| [package.json](../package.json) | `faye-websocket` | `>=0.12.0` | Resolves `websocket-driver` (10 High) and `websocket-extensions` (1 High) vulnerabilities (via `firebase` → `@firebase/database`) | `firebase` updates `@firebase/database` to pull `faye-websocket >= 0.12.0` natively |
| [package.json](../package.json) | `protobufjs` | `^7.6.6` | Resolves 2 patched `protobufjs` Medium vulnerabilities (via `firebase` → `@firebase/firestore` → `@grpc/proto-loader`) without jumping to major 8.x | `@grpc/proto-loader` / `firebase` pulls `protobufjs >= 7.6.6` natively |
| [functions/package.json](../functions/package.json) | `@fastify/busboy` | `^3.2.7` | CVE-2026-19481, CVE-2026-19484, CVE-2026-74866 (via `firebase-admin`) | `firebase-admin` pulls `@fastify/busboy >= 3.2.7` natively |
| [functions/package.json](../functions/package.json) | `@grpc/grpc-js` | `^1.14.5` | Critical & Medium Snyk issues (via `google-gax`) | `google-gax` pulls `@grpc/grpc-js >= 1.14.5` natively |
| [functions/package.json](../functions/package.json) | `body-parser` | `^2.4.0` | High & Medium Snyk issues (via `@google-cloud/functions-framework`, `express`) | upstream pulls `body-parser >= 2.4.0` natively |
| [functions/package.json](../functions/package.json) | `fast-uri` | `^3.1.9` | 11 High/Medium Snyk issues (via `ajv`) | `ajv` pulls `fast-uri >= 3.1.9` natively |
| [functions/package.json](../functions/package.json) | `fast-xml-parser` | `^5.12.1` | 2 Medium Snyk issues (via `@google-cloud/storage`) | `@google-cloud/storage` pulls `fast-xml-parser >= 5.12.1` natively |
| [functions/package.json](../functions/package.json) | `faye-websocket` | `>=0.12.0` | 10 High `websocket-driver` + 1 High `websocket-extensions` (via `firebase-admin` → `@firebase/database`) | `firebase-admin` pulls `faye-websocket >= 0.12.0` natively |
| [functions/package.json](../functions/package.json) | `protobufjs` | `^7.6.6` | 3 patched High/Medium Snyk issues (via `firebase-functions`, `@google-cloud/firestore`, `google-gax`) without jumping to major 8.x | upstream pulls `protobufjs >= 7.6.6` natively |
| [functions/package.json](../functions/package.json) | `proxy-addr` | `^2.0.8` | Critical CVE-2026-90711 (via `express`) | `express` pulls `proxy-addr >= 2.0.8` natively |
| [functions/package.json](../functions/package.json) | `qs` | `^6.16.2` | 4 High/Medium Snyk issues (via `body-parser`, `express`) | upstream pulls `qs >= 6.16.2` natively |
| [functions/package.json](../functions/package.json) | `semver` | `^7.8.6` | Medium Snyk issue (via `jsonwebtoken`, `normalize-package-data`) | upstream pulls `semver >= 7.8.6` natively |
| [functions/package.json](../functions/package.json) | `uuid` | `>=11.1.1` | CVE-2026-41907 (via `@google-cloud/functions-framework` → `cloudevents`) | `cloudevents` pulls `uuid >= 11.1.1` natively |

## 4. Dismissed Alerts

Alerts dismissed intentionally — do not re-open without re-evaluating.

| Alert | Package | CVE | Reason |
|---|---|---|---|
| #11, #12 | `undici` | CVE-2026-9678, CVE-2026-9697 | Dev-only via `jsdom` (test environment). Originally unfixable on `jsdom@29.1.1`; `jsdom@31.3.0` now pulls `undici@8.14.1`. |
| #7 | `js-yaml` | CVE-2026-53550 | Dev-only via `firebase-tools` internals. Only processes trusted local Firebase config files, never user-supplied YAML. |
| #2 | `uuid` | CVE-2026-41907 | Dev-only via `firebase-tools`. Fixed in root via `pnpm.overrides` above; this alert refers to the `package-lock.json` manifest which is not used by pnpm. |
