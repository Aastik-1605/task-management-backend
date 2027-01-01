# Task Management System — Backend

A production-oriented task management REST API built with Node.js and Express. The backend goes beyond basic CRUD by combining role-based access control, secure session handling, Redis-backed infrastructure, event-driven background processing, and an automated AWS deployment pipeline.

> **Repository scope:** This repository contains the backend application. The frontend is not included in the supplied repository archive.

## Contents

- [Overview](#overview)
- [Features](#features)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [Authentication and session security](#authentication-and-session-security)
- [Task management](#task-management)
- [Caching and background processing](#caching-and-background-processing)
- [Notifications](#notifications)
- [Data model overview](#data-model-overview)
- [API reference](#api-reference)
- [Project structure](#project-structure)
- [Run locally](#run-locally)
- [Environment configuration](#environment-configuration)
- [Docker Compose](#docker-compose)
- [Testing](#testing)
- [CI/CD and production deployment](#cicd-and-production-deployment)
- [Operational commands](#operational-commands)
- [Current limitations and planned work](#current-limitations-and-planned-work)
- [License](#license)

## Overview

The Task Management System is designed to demonstrate practical backend engineering concerns in a single application:

- secure user registration, email verification and authentication;
- access control for task operations;
- task assignment and controlled status transitions;
- paginated task and notification retrieval;
- Redis-backed application infrastructure and rate limiting;
- asynchronous task-related notifications and deadline processing;
- containerized API, worker and Redis services;
- automated tests and GitHub Actions deployment to AWS EC2.

The application uses a layered structure:

```text
HTTP Request
    |
    v
Express Routes
    |
    v
Middleware (authentication, authorization, validation, rate limiting)
    |
    v
Controllers
    |
    v
Services (business rules and orchestration)
    |
    v
Repositories
    |
    v
Mongoose Models / MongoDB
```

Cross-cutting components include configuration, logging, request IDs, event emission, queues, workers and notification services.

## Features

### Identity and access

- User registration and email verification using one-time passwords (OTPs).
- Login with short-lived JWT access tokens.
- Refresh-token-backed sessions.
- Session revocation through logout and logout-all operations.
- Role-based access control with `user` and `admin` roles. The `manager` role exists in the user model but is marked as future scope.
- Authentication and route-level authorization middleware.
- Rate limiting for authentication, OTP resend, task and notification routes.

### Task management

- Create, retrieve, update and delete tasks.
- Assign tasks to users.
- Transition task status through the workflow.
- Task priorities: `low`, `medium`, `high`.
- Task statuses: `todo`, `in-progress`, `review`, `done`.
- Optional due dates and tags.
- Paginated task listing and query validation.
- Database indexes for common task listing and sorting patterns.

### Background processing and notifications

- BullMQ queue named `task-management`.
- Separate worker process with concurrency configured to five.
- Job categories for task assignment, status changes, deadline reminders and overdue tasks.
- Retry configuration with exponential backoff.
- Failed-job logging and unrecoverable-job handling.
- Event-driven handoff from task services to queue producers.
- In-app notification persistence and read-state operations.
- Duplicate notification protection using a unique event identifier.

### Reliability and operations

- Centralized error handling.
- Request ID and request logging middleware.
- Helmet security headers and configured CORS origins.
- Docker Compose services for API, worker and Redis.
- API and Redis health checks.
- Graceful API and worker shutdown handling.
- GitHub Actions unit and integration test jobs.
- Production deployment through AWS OIDC and temporary SSH ingress.
- Deployment commit verification and automatic rollback implementation.

## Technology stack

| Technology | Role |
|---|---|
| Node.js 24 | JavaScript runtime |
| Express 5 | HTTP API |
| JavaScript ES modules | Module system |
| MongoDB | Primary data store |
| Mongoose | MongoDB ODM and schema definitions |
| Redis | Supporting infrastructure, cache/rate-limit/session-related operations and queue storage |
| BullMQ | Background job queue and worker |
| JSON Web Token | Access-token authentication |
| bcrypt | Password hashing |
| Zod | Request and environment validation |
| Nodemailer | Email transport |
| Pino | Structured application logging |
| Swagger / OpenAPI | Interactive API documentation |
| Docker | Application containerization |
| Docker Compose | Local and production service orchestration |
| GitHub Actions | CI/CD automation |
| AWS EC2 / IAM OIDC | Production hosting and CI identity federation |
| Nginx / Certbot | Reverse proxy and TLS termination on the production host |

## Architecture

### Runtime components

```text
                         Clients
                            |
                      HTTPS / Internet
                            |
                     Nginx reverse proxy
                            |
                   127.0.0.1:5000 (host)
                            |
                      Express API
                            |
             +--------------+---------------+
             |              |               |
          MongoDB         Redis        Event emitter
             |              |               |
       Users / Tasks   Supporting       Queue producer
       Sessions /      operations           |
       Notifications                       BullMQ
                                             |
                                        Redis queue
                                             |
                                       Worker process
                                             |
                                        Processors
                                             |
                                   Notification service
                                             |
                                      MongoDB records
```

In production, the API container publishes port `5000` on host loopback (`127.0.0.1:5000`). Nginx is the public-facing reverse proxy. Redis is available to the Compose network and is not published as a public host port.

### API startup

The API startup sequence connects to MongoDB and application Redis, establishes the BullMQ queue Redis connection, waits for queue readiness, registers task event listeners, and then starts the HTTP server. This prevents the HTTP server from accepting traffic before its required infrastructure connections are established.

### Worker startup

The worker is a separate Node.js process. It establishes Redis and MongoDB connections, creates a BullMQ worker for the `task-management` queue, and processes jobs with concurrency `5`. The worker includes connection monitoring and recovery logic for Redis disconnections, plus graceful shutdown handling.

## Authentication and session security

The authentication API supports registration, OTP verification, OTP resend, login, refresh, logout and logout-all.

Access tokens are JWTs. The refresh credential is handled separately as a session-backed credential. The session model stores a token identifier and a hash of the refresh secret rather than the raw secret. Session records include a token-family identifier, expiration and revocation state.

The implementation includes OTP TTL, maximum-attempt and resend-cooldown configuration. Authentication routes have rate limits; the OTP resend route has a stricter dedicated limiter.

The refresh-token cookie is documented by the route definitions as an HttpOnly cookie. Clients should use the API's documented cookie behavior rather than storing refresh credentials in browser-accessible storage.

## Task management

Tasks contain a creator, optional assignee, title, description, status, priority, optional due date and tags. Mongoose timestamps are enabled.

The task model defines indexes for:
- default creation-date ordering;
- tasks created by a user;
- tasks assigned to a user;
- updated-date ordering;
- due-date ordering;
- status filtering and creation-date ordering.

Task status changes are handled through a dedicated transition operation rather than treating status as an unrestricted field update. Deadline scheduling uses a schedule-version field so stale deadline jobs can be recognized when task scheduling changes.

## Caching and background processing

### Queue flow

```text
Task service
    |
    v
Application event
    |
    v
Registered task listener
    |
    v
BullMQ producer
    |
    v
Redis queue: task-management
    |
    v
BullMQ worker (concurrency: 5)
    |
    v
Job processor
    |
    v
Notification service / persistence
```

The queue job categories defined in the code are:

| Job type | Queue job name |
|---|---|
| `ASSIGNED` | `task-assigned` |
| `STATUS_CHANGED` | `task-status-changed` |
| `DEADLINE_REMINDER` | `task-deadline-reminder` |
| `OVERDUE` | `task-overdue` |

The queue producer and worker are separate from the HTTP process so background work does not need to execute inside the request lifecycle.

The worker registers completed, failed and error event handlers. Retryable failures are logged separately from permanently failed jobs. The worker also monitors Redis recovery and recreates its BullMQ worker when required.

Redis is configured in Compose with append-only persistence, a `96mb` max-memory setting and `noeviction` policy. The deployment host has `vm.overcommit_memory=1` configured persistently for Redis operational guidance.

## Notifications

Notification records include recipient, event ID, type, title, message, resource type, resource ID and read state. The event ID has a unique index to protect against duplicate notification persistence.

Notification types defined by the model:

- `TASK_ASSIGNED`
- `TASK_STATUS_CHANGED`
- `TASK_DEADLINE_APPROACHING`
- `TASK_OVERDUE`

The API supports paginated notification history, unread count, marking one notification as read and marking all notifications as read.

Real-time WebSocket delivery is not part of the current deployed implementation; it was deferred until after the deployment work.

## Data model overview

The following is a high-level summary of the Mongoose models present in the repository.

| Model | Main responsibilities / fields |
|---|---|
| User | Name, email, password hash, role, email verification and account status |
| Task | Creator, assignee, title, description, status, priority, due date, tags and deadline schedule version |
| Notification | Recipient, unique event ID, notification type, message, resource reference and read state |
| Session | Refresh-token session state, token identifier/hash, token family, expiration and revocation |
| SessionFamily | Session-family lifecycle and related refresh-token reuse/revocation handling |

The exact schema definitions in `src/models/` are the source of truth.

## API reference

The application mounts these route groups:

| Group | Base path | Purpose |
|---|---|---|
| Health | `/health` | Liveness endpoint |
| Authentication | `/api/auth` | Registration, verification, login and session lifecycle |
| Tasks | `/api/tasks` | Task CRUD, assignment and status transition |
| Notifications | `/api/notifications` | Notification history and read operations |
| Swagger UI | `/api-docs` | Interactive OpenAPI documentation |

### Authentication endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Register a user and initiate email verification |
| POST | `/api/auth/verify-otp` | Verify email using OTP and authenticate |
| POST | `/api/auth/resend-otp` | Resend verification OTP |
| POST | `/api/auth/login` | Authenticate with email and password |
| POST | `/api/auth/refresh` | Refresh access authentication using the session cookie |
| POST | `/api/auth/logout` | Revoke the current session |
| POST | `/api/auth/logout-all` | Revoke all sessions for the authenticated user |

### Task endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/tasks` | Create a task |
| GET | `/api/tasks` | List tasks using validated query parameters |
| GET | `/api/tasks/:taskId` | Retrieve a task visible to the authenticated user |
| PATCH | `/api/tasks/:taskId` | Update task fields |
| DELETE | `/api/tasks/:taskId` | Delete a task |
| PATCH | `/api/tasks/:taskId/assignment` | Assign a task |
| PATCH | `/api/tasks/:taskId/transition` | Transition task status |

Task routes use authentication, request validation and route-level rate limiting. Access visibility depends on the authenticated user's permissions; the route documentation specifies that normal users can view tasks they created or tasks assigned to them, while admins can view any task.

### Notification endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/notifications` | Retrieve paginated notification history |
| GET | `/api/notifications/unread-count` | Retrieve unread notification count |
| PATCH | `/api/notifications/read-all` | Mark all notifications as read |
| PATCH | `/api/notifications/:notificationId/read` | Mark one notification as read |

### Health and API documentation

- Health: `GET /health`
- Swagger UI: `GET /api-docs`

The health endpoint reports application status, process uptime and timestamp. It is a liveness endpoint; it should not be interpreted as a complete external dependency readiness report.

## Project structure

```text
backend/
├── .github/
│   └── workflows/
│       └── ci.yml
├── docs/
│   └── PRODUCTION_RUNBOOK.md
├── scripts/
│   ├── admin/
│   ├── benchmark/
│   └── monitoring/
├── src/
│   ├── config/          # Database, Redis, environment, email and Swagger setup
│   ├── controllers/     # HTTP request handlers
│   ├── events/          # Event constants, emitter and task listeners
│   ├── middlewares/     # Auth, authorization, validation, logging and rate limiting
│   ├── models/          # Mongoose models
│   ├── queues/          # BullMQ queue, producer and job constants
│   ├── repositories/    # Data-access operations
│   ├── routes/          # Express route definitions
│   ├── services/        # Business logic and orchestration
│   ├── utils/           # Shared utilities
│   ├── validations/     # Zod schemas
│   ├── workers/         # Background worker and processors
│   ├── app.js
│   └── server.js
├── testing/             # Focused development and behavior test scripts
├── tests/
│   └── unit/            # Node test-runner unit tests
├── .env.example
├── README.md
├── LICENSE
├── Dockerfile
├── docker-compose.yml
├── package.json
└── package-lock.json
```

## Run locally

### Prerequisites

- Node.js 24 (the Docker image and CI workflow use Node.js 24).
- npm.
- MongoDB. The application uses session functionality that may require a replica-set-capable MongoDB deployment.
- Redis 7 or compatible Redis service.
- Git.

### 1. Clone the repository

```bash
git clone https://github.com/Aastik-1605/task-management-backend.git
cd task-management-backend
```

### 2. Install dependencies

```bash
npm ci
```

### 3. Configure environment

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Edit `.env` with local MongoDB, Redis, JWT and email settings. Never commit `.env`.

### 4. Start the API

```bash
npm run dev
```

The API listens on the configured `PORT` (default `5000`).

### 5. Start the worker in a second terminal

```bash
npm run worker
```

The worker is a separate process and requires access to the same MongoDB and Redis services as the API.

### 6. Explore the API

- Health endpoint: `http://localhost:5000/health`
- Swagger UI: `http://localhost:5000/api-docs`

## Environment configuration

Copy `.env.example` to `.env` and provide values for the environment in which the application runs.

| Variable | Purpose |
|---|---|
| `PORT` | HTTP port; example configuration uses `5000` |
| `NODE_ENV` | Runtime environment |
| `MONGO_URI` | MongoDB connection string |
| `REDIS_URL` | Redis connection URL |
| `RATE_LIMIT_WINDOW` | General rate-limit window |
| `RATE_LIMIT_MAX_REQ` | General rate-limit request limit |
| `BCRYPT_SALT_ROUNDS` | bcrypt work factor |
| `OTP_TTL` | OTP lifetime in seconds |
| `OTP_MAX_ATTEMPTS` | Maximum OTP verification attempts |
| `OTP_RESEND_COOLDOWN` | OTP resend cooldown in seconds |
| `JWT_ACCESS_SECRET` | Secret used to sign access tokens; use a strong random value |
| `JWT_ACCESS_EXPIRES_IN` | Access-token lifetime |
| `SESSION_TTL` | Session lifetime in seconds |
| `ADMIN_NAME` | Admin seeder name |
| `ADMIN_EMAIL` | Admin seeder email |
| `ADMIN_PASSWORD` | Admin seeder password |
| `CORS_ALLOWED_ORIGINS` | Comma-separated trusted browser origins |
| `SMTP_HOST` | SMTP host when email delivery is configured |
| `SMTP_PORT` | SMTP port |
| `SMTP_USER` | SMTP username |
| `SMTP_PASSWORD` | SMTP credential |
| `EMAIL_FROM` | Verified sender address |

Some SMTP settings are commented in `.env.example`; configure them when using a real email provider. Development email testing has used Nodemailer/Ethereal, which is not a production email delivery provider.

Do not paste production credentials into issues, commits, screenshots or documentation.

## Docker Compose

The Compose file defines three services:

| Service | Responsibility |
|---|---|
| `api` | Express HTTP application |
| `worker` | BullMQ background processor |
| `redis` | Queue and supporting Redis infrastructure |

Start the services:

```bash
docker compose up -d --build
```

Inspect status:

```bash
docker compose ps
```

Follow logs:

```bash
docker compose logs -f api
docker compose logs -f worker
docker compose logs -f redis
```

Stop services:

```bash
docker compose down
```

Redis data is stored in the named `redis-data` volume. Do not use `docker compose down -v` unless intentionally deleting that persisted volume.

The API is bound to host loopback (`127.0.0.1:5000`) in the supplied Compose configuration. In production, Nginx proxies public HTTPS requests to this local API binding.

## Testing

The package scripts include:

```bash
npm test
npm run test:integration
```

`npm test` runs the Node.js built-in test runner over `tests/unit/*.test.js`.

The integration script targets `tests/integration/**/*.test.js`. The CI workflow starts Redis and a single-node MongoDB replica set before running the unit and integration test commands.

Additional focused scripts are present under `testing/` for development verification of authentication, sessions, Redis, notifications, email and background jobs. These scripts are not all equivalent to the automated CI suite; consult `testing/README.md` for their intended use.

## CI/CD and production deployment

GitHub Actions workflow: `.github/workflows/ci.yml`.

### Continuous integration

The `test` job:
1. checks out the repository;
2. configures Node.js 24;
3. installs dependencies with `npm ci`;
4. starts Redis;
5. starts MongoDB as a single-node replica set;
6. waits for MongoDB readiness and primary state;
7. runs unit tests;
8. runs integration tests.

### Continuous deployment

The `deploy` job runs only for a successful push to `main`.

The production workflow:
1. validates the GitHub OIDC token claims;
2. assumes an AWS IAM role using OIDC;
3. obtains the GitHub runner's public IPv4 address;
4. temporarily authorizes that runner's `/32` address for SSH in the EC2 security group;
5. reconstructs and validates the deployment SSH key from a GitHub secret;
6. uses strict host-key checking;
7. connects to EC2 and verifies deployment prerequisites;
8. fetches and validates the exact commit being deployed;
9. builds and restarts the API and worker services;
10. performs production service health checks;
11. records the last successful deployment commit;
12. attempts to redeploy the previous successful commit if deployment verification fails;
13. cleans up temporary SSH ingress and credentials.

SSH is not intended to remain open to all internet addresses for CI. The workflow temporarily allows the current runner IP and removes that rule during cleanup.

### Production topology

The deployed backend runs on Ubuntu EC2 with Docker Compose. Nginx terminates HTTPS for the API hostname and proxies to the API bound on `127.0.0.1:5000`. Redis is internal to the Compose network. The deployed API hostname used during verification is:

`https://api.tms.aastikdev.in`

The EC2 instance has an associated Elastic IP. Do not expose MongoDB or Redis publicly.

### Rollback scope

The workflow implements application-code rollback by checking out and redeploying the previously recorded successful Git commit. This is not a substitute for database backup or schema/data migration rollback. Database changes must be designed to remain compatible with the rollback version, or have a separately planned recovery procedure.

The rollback implementation has been statically validated and a successful production deployment has been verified. A deliberately induced production failure has **not** been used to prove rollback recovery end-to-end.

## Operational commands

Run these commands from the backend directory on EC2.

```bash
# Service status
sudo docker compose ps

# API logs
sudo docker compose logs --tail=100 api

# Worker logs
sudo docker compose logs --tail=100 worker

# Redis logs
sudo docker compose logs --tail=100 redis

# Local API liveness check
curl -i http://127.0.0.1:5000/health

# Nginx syntax validation
sudo nginx -t

# Nginx service status
sudo systemctl status nginx --no-pager

# Last successfully recorded deployment commit
cat /home/ubuntu/.task-management-backend/last_successful_sha
```

See [`docs/PRODUCTION_RUNBOOK.md`](docs/PRODUCTION_RUNBOOK.md) for the production operations checklist and recovery notes.

## Known Limitations & Future Improvements

The current implementation focuses on building a reliable backend foundation with authentication, task management, caching, asynchronous processing, event-driven notifications, and automated deployment.

Several advanced capabilities were intentionally postponed to keep the core implementation focused. Others represent opportunities for further reliability, scalability, security, and operational improvements.

### 1. Real-Time Notification Delivery

**Status:** Planned

The current notification system persists notifications in MongoDB and exposes REST APIs for retrieving and managing them.

Real-time notification delivery has not yet been implemented.

**Future improvements:**

- WebSocket-based notification delivery.
- Authenticated client connections.
- User-specific notification channels.
- Real-time unread notification count updates.
- Connection recovery and reconnection handling.

### 2. AI-Powered Task Assistance

**Status:** Planned — Future AI Integration Phase

AI capabilities were separated from the core backend implementation.

Potential features include:

- **Daily Task Summarization:** Generate summaries of pending tasks, deadlines, and daily workload.
- **Intelligent Task Prioritization:** Recommend task priorities using task descriptions and deadlines.
- **Natural Language Task Creation:** Convert natural-language requests into structured tasks.

### 3. Transactional Outbox Pattern

**Status:** Discussed — Not Implemented

The application currently uses an in-process event emitter to connect successful business operations with background job producers.

Although BullMQ provides durable job processing after successful job submission, the database operation and subsequent event publication are not atomic operations.

A process failure between these operations could result in a committed database change without the corresponding background job being submitted.

**Future improvement:**

Implement the Transactional Outbox Pattern to persist business changes and corresponding outbox events within the same MongoDB transaction.

A separate publisher can then deliver pending events to BullMQ, improving reliability across database updates and asynchronous job submission.

### 4. Advanced Observability

**Status:** Future Improvement

The application includes structured logging, health checks, request identification, and background-job monitoring.

Further operational visibility could be introduced through:

- Centralized log aggregation.
- Application performance monitoring.
- API latency and throughput metrics.
- Database and Redis monitoring.
- Queue processing latency metrics.
- Automated error and worker-failure alerts.
- Distributed tracing.

### 5. Backup and Disaster Recovery

**Status:** Future Improvement

A comprehensive, documented, and tested backup and recovery strategy has not yet been established.

Potential improvements include:

- Automated database backups.
- Backup retention policies.
- Database restoration procedures.
- Recovery testing.
- Defined Recovery Point Objective (RPO).
- Defined Recovery Time Objective (RTO).

### 6. High Availability and Horizontal Scaling

**Status:** Future Improvement

The current deployment uses an AWS EC2-based Docker Compose environment with separate API and worker services.

The system has not been established as a multi-instance, highly available deployment.

Potential improvements include:

- Multiple API instances behind a load balancer.
- Horizontal worker scaling.
- Autoscaling policies.
- More resilient Redis and database infrastructure.
- Multi-Availability Zone deployment.

### 7. Advanced Security Assurance

**Status:** Future Improvement

The application implements authentication, authorization, input validation, and other security controls.

Further security assurance could include:

- Automated dependency vulnerability scanning.
- Static application security testing.
- Penetration testing.
- Security audit logging.
- Secret rotation procedures.
- Additional production infrastructure security reviews.

### 8. Performance and Resilience Testing

**Status:** Future Improvement

The project includes automated unit and integration testing. However, formal load and resilience testing has not yet been established.

Potential improvements include:

- Load and stress testing.
- API throughput and latency benchmarking.
- Queue backlog testing.
- Worker failure simulation.
- Redis and MongoDB connectivity failure testing.
- Recovery and sustained-load testing.

### 9. Additional Notification Channels

**Status:** Potential Extension

The current notification system focuses on in-application notifications.

SMTP-based email delivery is configured using Brevo for application emails. However, automated email delivery for task-related notification events is not currently implemented.

Possible future extensions include:

- Email notifications for task assignments and status changes.
- Mobile push notifications.
- User-configurable notification preferences.
- Notification delivery tracking and retry handling.

### 10. Worker Health Monitoring

**Status:** Future Improvement

The worker is verified through process startup and logs, but the current Docker Compose configuration does not define a dedicated application-level health check for the worker.

Potential improvements include:

- Worker-specific health monitoring.
- Queue connectivity monitoring.
- Detection of stalled or unresponsive workers.
- Automated worker failure alerts.
- Monitoring of job-processing throughput and failure rates.

### 11. Database Migration and Deployment Recovery

**Status:** Future Improvement

Automatic deployment rollback is implemented for application deployment failures.

However, application rollback does not automatically reverse database schema or data changes.

Database migrations therefore require independent compatibility, backup, and recovery strategies.

Potential improvements include:

- Backward-compatible database changes.
- Explicit migration versioning.
- Pre-deployment database backups.
- Migration verification.
- Documented database recovery procedures.

### 12. Operational Maintenance and Retention Policies

**Status:** Future Improvement

Additional operational policies have not yet been fully established.

Potential improvements include:

- Notification retention and cleanup policies.
- Failed background-job retention and cleanup.
- Redis memory and persistence monitoring.
- Log retention and rotation.
- Periodic infrastructure and dependency reviews.

---

### Development Philosophy

These improvements represent the next stage of engineering development rather than features that the current implementation claims to provide.

The priority is to preserve the existing architecture while incrementally improving reliability, security, observability, and scalability.


## License

This project is licensed under the [MIT License](LICENSE).

Copyright (c) 2027 Aastik

You are free to use, modify, and distribute this software in accordance with the terms of the MIT License.
