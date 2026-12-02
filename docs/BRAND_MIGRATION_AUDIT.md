# AAPNU HOMES Brand Migration Audit

Audit performed before implementation on 2 December 2026. Scope: frontend source, Laravel application source/configuration, SEO/PWA files, public asset inventory and package metadata. Generated output, dependencies, vendor code and environment files were excluded.

## Findings

### Customer-facing references

- Frontend global metadata, Open Graph/Twitter metadata, business JSON-LD and SEO descriptions.
- Public pages: home, buy/rent/all listings, clean listing routes, locality pages, property details, about, contact, sell/list property, requirement, login/registration/password flows and policy pages.
- Shared navbar/footer/auth card, owner/admin/team workspace shell, enquiry/requirement forms, property form guidance, listing empty states, site-visit messaging, push prompt and service worker notification fallback.
- Laravel password reset and email verification subjects, plus user-facing deactivated-account and owner-listing validation messages.

### Internal admin/team references

- Workspace branding and administrator access copy.
- Finance/help text and source comments refer to Jalaram operationally. These comments do not render to customers; financial labels and calculations must remain unchanged.
- Development seeder account email addresses and database identifiers use `jalaram` for local/test data. They are operational identifiers, not customer-facing brand copy.

### Legal and policy references

- Privacy Policy and Terms identify the operating brokerage by its former name. Update the entity display name while preserving the existing legal language and workflow disclosures.
- Historical audit documents record the former brand/domain as facts about the prior deployment. Keep them as historical records.

### Technical domain and metadata references

- `NEXT_PUBLIC_SITE_URL` controls canonical metadata, sitemap, robots, JSON-LD and property-link sharing; several call sites currently fall back to localhost. Centralize the fallback at the new public website origin.
- Laravel server requests use `API_INTERNAL_URL`; Next rewrites use `API_PROXY_TARGET`. Browser requests stay same-origin through `/api` and `/sanctum`; preserve this proxy architecture.
- `project/netlify.toml` redirects the Netlify staging hostname to the former public domain. Preserve this migration/legacy rule; do not redirect or remove old-domain support without approval.
- The API's `APP_URL` and frontend email-link `FRONTEND_URL` are environment-configured. Do not inspect or modify environment values as part of this source migration.
- Frontend npm package metadata still uses the old project slug.

### Assets

- `project/app/icon.svg`, `project/public/icon-192.png`, `project/public/icon-512.png`, `project/app/apple-icon.png` and `project/app/favicon.ico` show the same generic house glyph in the existing green/gold palette; none contains the old brand name.
- `api/public/favicon.ico` is empty. Do not add a new API website or unofficial logo.
- No official AAPNU HOMES logo asset is present. Retain the simple house glyph and use a text-based AAPNU HOMES wordmark in UI.

## Migration boundaries

- Change customer-facing brand text, PWA labels, SEO brand metadata and canonical defaults.
- Keep the green/gold design system, routes, API payloads, data, authentication, permissions, workflows and existing public contact settings.
- Keep historical audit/deployment records and internal test identifiers unless a public-facing output uses them.
- Do not change `.env` files, production hosting rules, database structures/records or deployment services.
