# Changelog

## 0.1.0-pilot

- Created the reusable ShadowSec package facade.
- Added public module folders for middleware, runtime, encryption, validation, observability, audit, policies, adapters and config.
- Centralized Barber Bot JWT, validation, PromptGuard, session encryption and environment validation logic.
- Kept legacy Barber Bot import paths as compatibility wrappers.
- Added minimum tests for PromptGuard, JWT middleware, AES-256-GCM session encryption and validation middleware.
