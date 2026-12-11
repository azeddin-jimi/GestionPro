# Runtime Validation Report

**Generated:** 2026-11-30T15:10:41Z
**Target:** `C:\Users\JIMI AZEDDINE\Gestion des tâches et des projets`

## Summary

| Check | Status | Evidence |
|---|---|---|
| Full Maven package | PASS | `mvn -f pom.xml package`, exit code 0; all six modules packaged. |
| Full Maven tests | PASS | `mvn -f pom.xml test`, exit code 0; `TaskValuesTest`: 3 passed, 0 failed, 0 skipped. No other module has test sources. |
| Spring versions | PASS (build) | Java 25, Spring Boot 3.5.16, Spring Cloud 2025.0.3 resolved in the six-module build. |
| Service startup / Eureka | PASS | All expected ports listen; Eureka has UP instances for Gateway and all four business services. User, Task and Member were restarted from the rebuilt JARs. |
| Database access | PASS | Hikari connected for restarted User, Task and Member services. Authenticated `GET /api/projects` also returned JSON from Project Service after the fix. |
| Authenticated REST smoke checks | PASS with expected authorization/lookup outcomes | Post-fix project/task/member/user GET routes return JSON; details below. |
| Frontend route walkthrough | PASS (interactive) | Dashboard, Projects, Tasks, Calendar, Team, Reports and Settings rendered without an unhandled UI alert. After the Team-page fix, `/team` rendered for the signed-in `MEMBRE` without the global-user-list error. |
| Frontend production build | PASS (current run) | `npm run build` exited 0 (TypeScript + Vite). Vite reported a non-fatal 697.79 kB bundle warning. |
| Postman | UNCHANGED | No collection changes were needed. |

## Diagnosis and Changes

The reported `IllegalArgumentException` is caused by Spring MVC needing a method parameter name that is neither explicitly declared in the binding annotation nor retained in compiled bytecode. The observed `String` type is consistent with the earlier unnamed String `@RequestParam` in the project listing handler. That parameter is explicitly named in the current `ProjectController`.

The same defect remained in other controllers and affected the frontend's parallel API requests and Project Service Feign calls:

- Task list query parameters (`projectId`, `statut`, `priorite`, `status`, `priority`) and task path variables were implicit.
- Member controller path variables (`projectId`, `userId`) were implicit.
- User profile path variables (`id`) were implicit.
- Maven did not globally retain parameter names.

An authenticated baseline against the running old service processes reproduced HTTP 500 for `/api/tasks`, `/api/members/1/projects`, `/api/tasks/project/1/statistics` and `/api/users/1`; `/api/projects` returned 502 because its Feign call to the failing Member Service returned 500. The generic HTTP error response did not contain the underlying exception. No original application log files or terminal output were available to inspect; the exception text above was supplied by the user.

Corrections made:

- Enabled compiler parameter metadata for all modules in the root Maven compiler configuration.
- Added explicit names to request/path binding annotations in Task, Member and User controllers.
- Declared the Discovery Server main class explicitly so the full reactor can be repackaged.
- Updated the Team page so only `ADMIN` and `CHEF_PROJET` roles request the global `/api/users` list.
- Kept member management available to the selected project's owner; when the owner cannot browse the global user list, the existing manual user-ID entry is explained instead of displaying the unrelated 403 as a load failure.
- Made non-owner, non-manager Team views read-only and hid member-management actions, consistent with backend authorization.

## Runtime Evidence

All expected ports were listening after the restarts: 8761 Discovery, 8080 Gateway, 8081 User, 8082 Project, 8083 Task, 8084 Member, 5173 frontend, and 3306 MySQL.

Fresh startup logs showed `Started UserApplication` (24.2s), `Started TaskApplication` (27.5s) and `Started MemberApplication` (26.5s), with successful Hikari connections for each restarted service. The Project endpoint returning 200 exercised its database-backed repository read. Eureka showed UP entries for API-GATEWAY, USER-SERVICE, PROJECT-SERVICE, TASK-SERVICE and MEMBER-SERVICE.

Authenticated API calls after restart:

| Request | Result |
|---|---|
| `GET /api/projects` | 200, JSON array |
| `GET /api/projects?statut=PLANIFIE` | 200, JSON array |
| `GET /api/tasks` | 200, JSON array |
| `GET /api/tasks?status=TODO&priority=HIGH` | 200, JSON array |
| `GET /api/members/1/projects` | 200, JSON array |
| `GET /api/members/1/workload` | 200, JSON object |
| `GET /api/users/1` and `/api/users/me` | 200, JSON object |
| `GET /api/tasks/project/1/statistics` | 404 for the tested project ID; no parameter-binding 500 |
| `GET /api/users` | 403 for the signed-in `MEMBRE` role, as required by the existing authorization policy |

The browser route walkthrough visited `/`, `/projects`, `/tasks`, `/calendar`, `/team`, `/reports` and `/settings`. After the Team-page change, `/team` was reloaded while signed in as `MEMBRE`; the project selector and Team table rendered, and the previous “Impossible de charger la liste des utilisateurs” message was absent. The selected project is owned by this user, so the existing owner permission keeps the manual-ID add form and removal actions visible. The table contained no member rows in this check. The frontend now skips the global `/api/users` request for this role; the backend's `GET /api/users` 403 restriction remains unchanged.

Eureka currently reports two UP USER-SERVICE registrations on port 8081. Both advertise the same IP/port, but one has an older renewal timestamp; this appears to be a stale/duplicate registry entry and should be checked. It did not prevent the tested API calls from succeeding.

## Validation Verdict

```text
environment:
  docker: UNAVAILABLE — docker command not installed; project uses local MySQL
  node: AVAILABLE — Node.js v26.13.1; npm 11.20.0
  playwright: AVAILABLE — integrated browser tooling used; standalone Playwright package is not installed in frontend
  infra-tier: PRIMARY(local MySQL) — Hikari connections and database-backed GET paths observed
  browser-tier: PRIMARY(integrated browser) — seven SPA routes visited
startup: PASS — rebuilt User, Task and Member JARs started and registered; existing Discovery, Project, Gateway and frontend listeners remained up
integration: PARTIAL — Maven exit_code: 0; passed: 3, failed: 0, skipped: 0 unit tests; HTTP cross-service checks passed, but no dedicated integration-test suite exists
e2e: PARTIAL — browser tool completed successfully; seven pages rendered and `/team` was reloaded after the role-aware fix; no persistent automated Playwright spec or CLI exit code
overall: NEEDS_SIGNOFF — reported binding failures are fixed and targeted API/UI checks pass; investigate duplicate User Service registration and add a persistent automated E2E suite for complete sign-off
```

## Remaining Checks

1. Investigate/remove the stale duplicate `USER-SERVICE` Eureka registration if it persists after lease expiry.
2. Add a persistent integration/E2E test suite; the current repository has no dedicated integration or Playwright tests.
3. Use a project ID that exists and is accessible to verify a successful task-statistics response; ID `1` returned 404 in this run.
4. The original failing process logs were unavailable, so the historical stack trace beyond the user-provided exception could not be independently retrieved.
