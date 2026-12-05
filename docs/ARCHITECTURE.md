# Architecture

Browser → Nginx → Next.js or NestJS/Fastify → Mongoose → MongoDB replica set.

Nginx serves both web and API traffic from the same origin. The frontend uses JSON endpoints in /api/v1. Lifecycle transitions and audit history share a MongoDB transaction. Redis, background jobs, and live event delivery are planned.
