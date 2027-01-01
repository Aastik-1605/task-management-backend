# Production Deployment & Operations Runbook

This runbook describes the currently deployed Task Management Backend topology and routine operational checks. It is intended to complement the repository [README](../README.md).

## 1. Production topology

- Host: Ubuntu on AWS EC2.
- Application directory: `/home/ubuntu/task-management-backend`.
- Compose services: `api`, `worker`, `redis`.
- API host binding: `127.0.0.1:5000`.
- Reverse proxy: Nginx.
- API hostname verified: `api.tms.aastikdev.in`.
- Public address: Elastic IP associated with the EC2 instance.
- Deployment workflow: GitHub Actions, AWS IAM OIDC and SSH.

Public requests follow:

```text
Internet -> EC2 Security Group -> Nginx :443 -> 127.0.0.1:5000 -> API container
```

The worker consumes BullMQ jobs from Redis. MongoDB is the primary application database. Redis and MongoDB must not be exposed through public inbound rules.

## 2. Security group principles

Keep inbound access limited to required services:

| Port | Purpose | Exposure |
|---|---|---|
| 22 | SSH | Restricted administrator IP and temporary GitHub Actions runner `/32` |
| 80 | HTTP / certificate or redirect handling | Public when required by Nginx/Certbot |
| 443 | HTTPS | Public |
| 5000 | API container host binding | Not publicly exposed |
| 6379 | Redis | Not publicly exposed |
| 27017 | MongoDB | Not publicly exposed |

The GitHub Actions workflow temporarily authorizes the runner's current public IP on TCP/22 and removes the temporary rule during cleanup. Review the security group after deployments if cleanup fails.

## 3. Elastic IP and GitHub configuration

The instance uses an associated Elastic IP so the public IPv4 address remains stable across stop/start while the address remains associated.

The production GitHub Environment contains deployment secrets. Secret names referenced by the workflow include:

- `AWS_REGION`
- `AWS_ROLE_TO_ASSUME`
- `EC2_HOST`
- `EC2_KNOWN_HOSTS`
- `EC2_SECURITY_GROUP_ID`
- `EC2_SSH_KEY_B64`

Do not place secret values in this runbook. `EC2_HOST` should match the current Elastic IP. `EC2_KNOWN_HOSTS` must contain a verified host-key entry for the address used by SSH. Do not disable strict host-key checking to work around a mismatch.

The workflow uses OIDC to assume an AWS role; long-lived AWS access keys are not required by the deployment job.

## 4. Deployment flow

A push to `main` triggers CI. Deployment runs only if the test job succeeds and the event is a push to `refs/heads/main`.

Deployment sequence:
1. Validate expected OIDC issuer, audience and subject.
2. Assume the configured AWS role.
3. Obtain the runner public IPv4 address.
4. Add temporary SSH ingress for that `/32`.
5. Configure SSH key and known-hosts files.
6. Verify EC2 connectivity and deployment prerequisites.
7. Fetch and validate the exact Git commit.
8. Build and restart API and worker with Docker Compose.
9. Verify API health and production services.
10. Update `/home/ubuntu/.task-management-backend/last_successful_sha`.
11. Remove temporary SSH ingress and temporary credentials.

Feature-branch CI does not deploy to production.

## 5. Post-deployment verification

On EC2:

```bash
cd /home/ubuntu/task-management-backend
sudo docker compose ps
curl -i http://127.0.0.1:5000/health
cat /home/ubuntu/.task-management-backend/last_successful_sha
```

Check worker and Redis:

```bash
sudo docker compose logs --tail=100 worker
sudo docker compose logs --tail=100 redis
```

Check Nginx:

```bash
sudo nginx -t
sudo systemctl status nginx --no-pager
```

From a client machine:

```bash
curl.exe -i https://api.tms.aastikdev.in/health
```

A successful response should return HTTP 200 and the API health JSON. The health endpoint is a liveness check; inspect service logs and dependency state separately.

## 6. Nginx and TLS

The active Nginx site is enabled through `/etc/nginx/sites-enabled/task-management-api` and proxies the configured API hostname to `http://127.0.0.1:5000`. Certbot-managed certificate paths are under `/etc/letsencrypt/live/api.tms.aastikdev.in/`.

Before changing Nginx:

```bash
sudo nginx -T
sudo nginx -t
```

After a reviewed configuration change:

```bash
sudo systemctl reload nginx
```

Do not overwrite Certbot-managed TLS settings without understanding the renewal implications.

## 7. Redis host setting

The EC2 host has this persistent sysctl configuration:

`/etc/sysctl.d/99-redis.conf`

```text
vm.overcommit_memory = 1
```

Verify:

```bash
sysctl vm.overcommit_memory
```

Expected:

```text
vm.overcommit_memory = 1
```

This setting was applied with `sysctl --system` and is intended to persist across reboots.

## 8. Rollback behavior and limitations

The workflow stores the last successful deployment commit in:

`/home/ubuntu/.task-management-backend/last_successful_sha`

If deployment verification fails, the workflow attempts to deploy the previously recorded successful commit and verify it. The deployment job still exits unsuccessfully so the failed release remains visible in GitHub Actions.

Important limitations:
- This is application-code rollback, not database rollback.
- It does not automatically reverse MongoDB data changes or destructive schema migrations.
- Database changes should follow backward-compatible/expand-contract practices where possible.
- A successful deployment has been verified; a deliberately induced production failure has not been used to prove rollback end-to-end.

## 9. Troubleshooting checklist

### API unhealthy
```bash
sudo docker compose ps
sudo docker compose logs --tail=200 api
curl -i http://127.0.0.1:5000/health
```

### Worker not processing
```bash
sudo docker compose ps worker
sudo docker compose logs --tail=200 worker
sudo docker compose logs --tail=100 redis
```

Look for Redis connection readiness, MongoDB connection, BullMQ worker startup, job failures and retry messages.

### Nginx returns 404
Check the requested hostname against the configured `server_name` and inspect the active virtual host:

```bash
sudo nginx -T
```

A request sent to `127.0.0.1` without the configured host header can select a different server block. Test the configured host locally with:

```bash
curl -i https://127.0.0.1/health -H "Host: api.tms.aastikdev.in" -k
```

Use `-k` only for this local diagnostic; external HTTPS tests should validate the certificate normally.

### DNS does not resolve
Check the API hostname's A record and verify it points to the current associated Elastic IP:

```powershell
nslookup api.tms.aastikdev.in
```

### Deployment SSH failure
Check:
- EC2 instance state and status checks;
- `EC2_HOST` value;
- current security-group SSH rules;
- OIDC role trust and permissions;
- `EC2_KNOWN_HOSTS` host-key entry;
- temporary ingress cleanup in the Actions log.

Never fix host-key errors by setting `StrictHostKeyChecking=no`.

## 10. Backup and recovery considerations

This runbook does not establish a verified MongoDB backup policy. Before treating the service as production-critical, define and test:
- MongoDB backup frequency and retention;
- restore procedure and restore verification;
- Redis persistence and acceptable recovery point;
- recovery objectives;
- protection of `.env` and other credentials;
- database migration compatibility with application rollback.

Redis persistence is configured in Compose using append-only mode and a named Docker volume. This does not replace database backups.

## 11. Cost and lifecycle hygiene

- Keep the Elastic IP associated with the running instance when it is required.
- Stop or terminate unused compute resources deliberately; understand that stopping an instance affects availability.
- Review EBS volumes, snapshots, data transfer and public IPv4 charges.
- Remove unused security-group rules and stale AWS resources.
- Do not release the Elastic IP while it is still required by DNS or production deployment configuration.
