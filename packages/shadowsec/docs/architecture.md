# ShadowSec Architecture

ShadowSec is a Security Abstraction Layer.

It does for operational protection what ORMs do for database access: it centralizes common security capabilities behind reusable modules, policies and integrations.

## Design Goals

- Keep application behavior stable.
- Make security composable.
- Prefer local framework first, SaaS later.
- Keep policies explicit and versioned.
- Emit auditable events for sensitive paths.
- Support bots, APIs, dashboards and automations.

## Module Groups

### Core

Reusable primitives:

- `auth`: JWT, sessions and future RBAC.
- `validation`: schema validation and payload inspection.
- `encryption`: AES-256-GCM and secure storage helpers.
- `audit`: security logs, incidents and trace metadata.
- `config`: policy loading and framework configuration.

### Runtime

Protection while the application is running:

- `promptguard`: prompt injection and LLM abuse detection.
- `anomaly`: suspicious activity scoring.
- `ratelimit`: lightweight request/message throttling.
- `abuse-detection`: future spam, brute force and fraud rules.

### DevSecOps

Automation around the development lifecycle:

- `git-hooks`: pre-commit checks.
- `sast`: static analysis adapters.
- `dependency-scan`: package audit.
- `env-check`: environment validation.
- `ci`: CI templates and security gates.

### Integrations

Adapters for common runtimes:

- Express
- WhatsApp bots
- Fastify
- React dashboards
- Docker and Compose

### Policies

Security posture presets:

- `default`: production-friendly baseline.
- `strict`: tighter settings for sensitive systems.
- `custom`: project-specific overlays.

## Pilot Boundary

This package does not replace the current Barber Bot security code yet. It packages the patterns into a reusable subsystem. Migration should happen module by module after the package API stabilizes.
