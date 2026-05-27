# ShadowSec Roadmap

## Phase 1: Local Framework

- Create package structure.
- Extract reusable PromptGuard.
- Extract JWT middleware factory.
- Extract Zod-compatible validator helpers.
- Extract AES-256-GCM encryption helper.
- Add audit logger and event model.
- Copy `.sec` and `.agent` knowledge into package.

## Phase 2: Project Adapters

- Express adapter.
- WhatsApp adapter.
- Docker hardening checks.
- React frontend security checklist.
- API route policy helpers.

## Phase 3: DevSecOps Automation

- Secret scanning hook.
- Dependency audit wrapper.
- SAST rule runner.
- CI templates for GitHub Actions.
- Security score report.

## Phase 4: Runtime Detection

- Abuse scoring.
- Brute-force detection.
- Flood/spam detection.
- PromptGuard contextual scoring.
- Incident event sink.

## Phase 5: Dashboard

- Security event viewer.
- Policy status.
- Audit history.
- Risk score per project.

## Phase 6: Distribution

- Promote package to private npm package.
- Add semantic versioning.
- Add migration guides.
- Add template projects.
