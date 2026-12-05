# Deployment

The Compose stack publishes Nginx on 127.0.0.1:8080 and keeps MongoDB private. A single-node replica set makes transactions available for development. Data resides in the Compose volume. Use Docker Compose logs for troubleshooting.

Production deployment remains pending TLS, authenticated MongoDB, tested backup and restore, retained audit logs, monitoring, image hardening, and approval. No staging or public endpoint is provisioned.
