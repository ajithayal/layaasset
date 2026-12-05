# Security

The API stores salted scrypt password hashes and SHA-256 session token digests. Session cookies are HttpOnly and SameSite=Strict with an eight-hour maximum lifetime. Set COOKIE_SECURE=true only with HTTPS. The local gateway rate-limits login. State-changing requests validate Origin. Inventory reads and writes use the authenticated user's organization scope.

The local MongoDB replica set has no authentication and is reachable only within the Compose network. An external deployment requires a separately hardened configuration. OIDC, MFA, session management, CSP, and operational security validation remain pending.
