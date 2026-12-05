# LayaAsset development

The official repository is ajithayal/layaasset. Target develop for validated development commits. Use staging for integration validation and leave main for approved releases. Use feature/*, fix/* and release/* as needed. Preserve repository history.

Keep all mutable inventory queries scoped to the authenticated organization. Use MongoDB transactions for lifecycle mutations and their audit entries. Validate input at the API boundary and keep database access in the backend. Preserve the original MIT license and document obligations for any future imported code.

Use commands documented in README.md for builds and tests. Update docs/IMPLEMENTATION_STATUS.md when shipping a phase. Keep secrets outside Git and require administrator approval before public deployment or merging main.
