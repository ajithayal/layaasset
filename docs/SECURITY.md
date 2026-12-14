# Security

The API stores salted scrypt password hashes and SHA-256 session token digests. Session cookies are HttpOnly and SameSite=Strict with an eight-hour maximum lifetime. Set COOKIE_SECURE=true only with HTTPS. The local gateway rate-limits login. State-changing requests validate Origin. Inventory reads and writes use the authenticated user's organization scope.

The local MongoDB replica set has no authentication and is reachable only within the Compose network. An external deployment requires a separately hardened configuration. OIDC, MFA, session management, CSP, and operational security validation remain pending.

The API provides capability grants in the authenticated session profile and checks those same grants on dashboard, inventory and audit endpoints. Existing admin and viewer accounts retain their scoped behavior. The new employee role starts without inventory access while assigned-only data views are pending. Administrator readiness pages contain no business records. The privileged CLI accepts --create-user with BOOTSTRAP_ROLE to provision a role. It uses the same tenant isolation as the existing administrator command.

## Asset credentials and scope

Set ASSET_ENCRYPTION_KEY to a secret, base64-encoded 32-byte key. Preserve it alongside protected recovery material. The service encrypts license-key fields with AES-256-GCM and a fresh nonce. API responses, exports and change history mask their values. Missing key configuration blocks saving a new secret field. The local test stack uses the Git-ignored .env.workflow-test file.

Provision restricted accounts with BOOTSTRAP_COMPANY and/or BOOTSTRAP_SITE. The server applies account scope independently of browser headers. Legacy operations without a scope-aware implementation require organization-wide access. QR links require login, and regeneration invalidates the previous token.
