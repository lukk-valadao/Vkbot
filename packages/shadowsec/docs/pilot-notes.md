# Pilot Notes

The Barber Bot is the first real system used to shape ShadowSec.

The pilot already proved useful patterns:

- Apply security incrementally.
- Keep production behavior stable.
- Validate external input before business logic.
- Treat LLM input as untrusted.
- Keep secrets outside source code.
- Keep security documentation close to the repository.
- Preserve audit history instead of deleting ambiguous material.

## What Should Be Extracted Next

- Bot session encryption wrapper.
- API route validation schemas.
- PromptGuard integration in WhatsApp handlers.
- Security audit runner from `.agent`.
- Documentation templates from `.sec`.

## What Should Stay Project-Specific

- Barber Bot business flows.
- Appointment rules.
- Dashboard UI decisions.
- Database schema specifics.
- WhatsApp copywriting and menu behavior.
