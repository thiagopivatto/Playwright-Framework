# Execution & Worker Architecture

## Principles

- Control plane never executes untrusted test code in-process in production configurations.
- Workers advertise capabilities and resource limits.
- Jobs are claimed atomically (Redis/BullMQ).
- Cancellation is cooperative with hard timeout escalation.
- Artifacts stream to object storage; control plane stores metadata only.

## Worker lifecycle

1. Authenticate with worker token
2. Register capabilities
3. Heartbeat loop
4. Claim job → validate → execute → upload → complete
5. Drain on SIGTERM

## Local development shortcut

CLI may invoke an in-process local runner for developer velocity. This runner still uses the same engine contracts and result model so behavior matches remote workers.
