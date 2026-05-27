# ShadowSec

ShadowSec is the reusable security subsystem extracted from Barber Bot. It is a local, modular foundation for protection, observability and validation in bots, APIs, SaaS dashboards, automations and microservices.

The first goal is compatibility: Barber Bot keeps its current behavior while security logic moves into a reusable package.

## Architecture

```text
packages/shadowsec/
├── core/              # base initialization, auth, validation, encryption and audit primitives
├── middleware/        # Express-compatible JWT and validation middleware
├── runtime/           # PromptGuard, rate limit and anomaly/flood-detection foundations
├── encryption/        # AES-256-GCM and session encryption helpers
├── validation/        # reusable schemas, sanitization and validation pipelines
├── observability/     # security logs, trace context and metrics placeholders
├── audit/             # incident logging, security reports and runtime events
├── policies/          # default/strict security policies and future RBAC policies
├── adapters/          # Express, WhatsApp and frontend integration points
├── config/            # environment validation and ShadowSec config
└── index.js           # public package facade
```

## Modules

- `core`: creates the ShadowSec context, module registry primitives, JWT helpers, validation helpers, AES-256-GCM and audit logging.
- `middleware`: exposes `verifyToken`, `refreshToken`, `validateBody`, `validateQuery` and `validateParams`.
- `runtime`: exposes `PromptGuard`, memory rate limiting and anomaly scoring foundations.
- `encryption`: exposes `Aes256Gcm` and `SessionEncryption` with the legacy Barber Bot encrypted-session marker.
- `validation`: centralizes the Barber Bot Zod schemas and reusable validator factory.
- `observability`: provides security log, request trace and metrics placeholders.
- `observability/eventBus`: emits structured runtime security events for dashboards, incident timelines, metrics and future SIEM integrations.
- `observability/redaction`: masks tokens, passwords, cookies, sessions and oversized strings before events are persisted or displayed.
- `observability/eventStore`: provides memory and PostgreSQL event stores for `security_events`.
- `audit`: prepares incident logging, runtime events and report generation.
- `policies`: stores default and strict policy packs, ready for auth, validation, runtime and future RBAC policy expansion.
- `adapters`: provides Express and WhatsApp adapters plus frontend hook placeholders.
- `config`: validates environment variables and creates ShadowSec runtime configuration.

## Usage

```js
const {
  createShadowSec,
  PromptGuard,
  SessionEncryption,
  middleware,
} = require('./packages/shadowsec');

const shadowsec = createShadowSec({ name: 'my-service' });
const guard = new PromptGuard({
  maxTokens: shadowsec.policy.promptguard.maxTokens,
});

app.post('/api/private', middleware.verifyToken, handler);
app.post('/api/input', middleware.validateBody(mySchema), handler);
```

## Security Events

ShadowSec modules should emit structured events instead of isolated logs:

```js
const { observability } = require('./packages/shadowsec');

observability.globalEventBus.emit({
  type: 'PROMPT_BLOCKED',
  severity: 'high',
  source: 'PromptGuard',
  traceId: 'request-123',
  metadata: {
    riskScore: 92,
  },
});
```

Events are serialized, assigned an id, redacted, and ready for storage in `security_events` or live dashboard streams.

## Compatibility

Existing Barber Bot imports remain valid:

```js
require('../security/promptGuard');
require('../security/sessionEncryption');
require('../middleware/validationMiddleware');
require('../schemas/validations');
```

Those files now delegate to `packages/shadowsec`, avoiding duplicated security logic without changing the application flow.

## Roadmap

- RBAC and permission policies
- Runtime anomaly detection
- Flood detection and abuse heuristics
- Advanced observability and security metrics
- Distributed tracing integration
- CI security pipeline templates
- SAST integration
- Dependency scanning adapters
- Centralized security dashboard
- Policy packs per project type
