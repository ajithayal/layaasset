# Deployment

The Compose stack publishes Nginx on 127.0.0.1:8080 and keeps MongoDB private. A single-node replica set makes transactions available for development. Data resides in the Compose volume. Use Docker Compose logs for troubleshooting.

Production deployment remains pending TLS, authenticated MongoDB, tested backup and restore, retained audit logs, monitoring, image hardening, and approval. No staging or public endpoint is provisioned.

## Isolated workflow test environment

In PowerShell set COMPOSE_PROJECT_NAME to layaasset-workflow-test, APP_PORT to 8081 and APP_ORIGIN to http://127.0.0.1:8081 in the same terminal. Run docker compose up -d --build --wait followed by npm run test:integration. The separate Compose project uses its own MongoDB volume and exposes only the loopback test port. The integration suite provisions disposable test accounts and records in that project.
