# Property notification deployment

## Existing lifecycle

The Laravel `PropertyWorkflow` owns listing transitions. Owners submit into `pending`; moderators approve directly to `published`; rejection and suspension are separate transitions. Approval and first publication are the same existing transition, so this implementation sends an approval message and does not invent a second publication event. Expiry, availability, and withdrawal remain internal lifecycle events. “Request changes” is available while pending and records an audit entry without introducing a new status.

## Implemented

- A transactional `notification_outbox` event is written with the property transition.
- Independent `notification_logs` entries and queue jobs deliver email and WhatsApp separately.
- Outbox and stale delivery recovery commands run from the existing Laravel scheduler.
- Admin-only history, operational counts, filters, and eligible retry UI are at `/admin/notifications`.
- Admin recipients and channel switches are in Administration → Settings. Owner WhatsApp opt-in is on the owner Profile page.
- WhatsApp owner delivery is blocked until the account has both opted in and has a verified phone timestamp. The current app has no phone verification flow, so owner WhatsApp remains disabled until a verification process is configured. A phone edit clears previous verification and opt-in.
- The owner-facing lifecycle currently supports submission received, approved, changes requested, rejected, and suspended. There is no separate published event because the current workflow publishes at approval.

## Required environment and provider setup

Use the existing Laravel mailer configuration. For Amazon SES, configure the existing mail variables in the API server environment, for example `MAIL_MAILER=ses`, `MAIL_FROM_ADDRESS=notifications@aapnuhomes.com`, `MAIL_FROM_NAME="AAPNU HOMES"`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `AWS_DEFAULT_REGION`. Do not put credentials in the database or frontend.

For Meta WhatsApp Cloud API configure the API server environment:

```dotenv
WHATSAPP_ENABLED=true
WHATSAPP_PROVIDER=meta
WHATSAPP_API_VERSION=vXX.X
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_BUSINESS_ACCOUNT_ID=...
WHATSAPP_ACCESS_TOKEN=...
WHATSAPP_TEMPLATE_LANGUAGE=en
```

Keep tokens and IDs in the deployment secret store. Only the official Meta Cloud API is called. Meta webhook verification is available at `GET/POST /api/v1/webhooks/whatsapp`. Configure the public HTTPS callback URL in Meta, use `WHATSAPP_WEBHOOK_VERIFY_TOKEN` for the challenge, and set `WHATSAPP_APP_SECRET` so POST signatures are checked against the raw request body. Failed delivery callbacks update the matching provider message log; invalid signatures are rejected.

Create and get Meta approval for these transactional templates in the WhatsApp Business Manager before enabling owner or admin WhatsApp delivery. Use exactly the placeholder order below (body only):

| Template | Body placeholders |
| --- | --- |
| `admin_new_property_submission` | property title, reference, owner name, locality, purpose, asking price |
| `owner_property_submission_received` | owner name, property title, reference, locality, status |
| `owner_property_approved` | owner name, property title, reference, locality, status |
| `owner_property_published` | owner name, property title, reference, locality, status, public URL |
| `owner_property_changes_requested` | owner name, property title, reference, locality, status, actual correction reason |
| `owner_property_rejected` | owner name, property title, reference, locality, status, actual rejection reason |
| `owner_property_suspended` | owner name, property title, reference, locality, status, actual suspension reason |

Admin recipients are configured in Administration → Settings as comma-separated email addresses and country-code phone numbers. Secret credentials remain in server configuration.

## Migration and worker steps

Review the migration, then run it during a planned deployment:

```bash
cd /path/to/api
php artisan migrate --force
```

This creates the outbox, delivery history, owner event preferences, and WhatsApp opt-in/verification fields. It does not update existing property statuses or send messages for old properties.

Set a persistent queue connection such as `QUEUE_CONNECTION=database` (not `sync`) and ensure the existing queue tables are migrated. The existing scheduler queues outbox processing and recovers stale work each minute. Keep the current scheduler running. Check workers and failures with:

```bash
php artisan queue:failed
php artisan queue:retry all
php artisan schedule:list
```

Before adding a long-running Supervisor worker, identify the actual API deployment directory and PHP executable on that host:

```bash
pwd
command -v php
php -v
php artisan about
```

The repository currently uses a scheduled `queue:work --stop-when-empty` worker from `bootstrap/app.php`. Do not add a second worker until the production scheduler and queue setup have been checked.

## Production verification

1. Confirm API mail delivery with a controlled internal recipient and inspect `notification_logs`.
2. Confirm the queue connection is asynchronous and failed jobs are monitored.
3. Confirm each WhatsApp template is approved in the configured locale and the Meta sender is production-ready.
4. Configure the Meta webhook callback and verify a signed delivery status callback.
5. Keep WhatsApp disabled until credentials, templates, admin recipients, and owner phone verification are in place.
6. Submit a test property, verify admin and owner email records independently, then exercise approval, correction request, rejection, and suspension.
7. Verify no owner can read notification history; only admins can open `/admin/notifications`.

No production migration, environment change, worker change, or service restart is performed by this implementation.
