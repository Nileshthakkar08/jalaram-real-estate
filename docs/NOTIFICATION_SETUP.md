# AAPNU HOMES notification setup

This guide describes the integrations currently present in this repository. A provider is not considered operational until a deployment administrator configures credentials and verifies delivery to an approved internal test recipient.

## Current implementation

### Email

Laravel Mail is used through `Mail::html()` and Laravel `MailMessage` notifications. `MAIL_MAILER` currently defaults to `log`, so the API development configuration does not deliver real email. The configured mail transports include SMTP, Amazon SES, Postmark, Resend, sendmail, log, failover and round-robin. SMTP is the only general-purpose provider that needs no extra provider-specific credential variable; SES, Postmark and Resend need their Laravel transport dependencies installed before selecting them.

Email paths currently include:

| Event | Recipient | Current behavior |
| --- | --- | --- |
| Owner registration email verification | Registering owner | Laravel verification email |
| Password reset | Requesting owner | Laravel password reset email |
| Property submitted | Owner and configured admin recipients | Queued property notification outbox delivery |
| Property approved / published by workflow | Owner | The current workflow treats approval as publication; there is no separate published transition |
| Property changes requested, rejected, suspended | Owner | Queued property notification outbox delivery |
| New property enquiry or site-visit request | Staff accounts with email addresses | Queued staff email and in-app notification |
| Public premium-service request | Staff accounts with email addresses | Queued staff email and in-app notification |

The public service-request form collects a phone number, not a customer email, so it cannot email a receipt to the requester. Premium-order status changes do not currently send email. Site-visit requests notify staff; a separate customer visit-confirmation message is not implemented. The custom `notification_logs` screen records property outbox email and WhatsApp deliveries; Laravel queued notification failures are visible in Laravel's queue failure store instead.

### WhatsApp

The existing sender is the official Meta WhatsApp Cloud API, called server-side by `SendPropertyNotification`. It sends approved template messages and stores message IDs. WhatsApp is disabled by default. Property owner messages require both WhatsApp opt-in and a verified phone; the profile flow currently clears these flags when the phone changes. Admin recipients and channel enablement are configured in the admin settings screen.

Current template names (body placeholder order follows `api/app/Jobs/SendPropertyNotification.php`):

| Template name | Event / recipient |
| --- | --- |
| `admin_new_property_submission` | New property submission to configured admins |
| `owner_property_submission_received` | Owner property submission |
| `owner_property_approved` | Owner approval (the workflow's publication transition) |
| `owner_property_published` | Available in the sender mapping, but not emitted as a separate current workflow event |
| `owner_property_changes_requested` | Owner changes requested |
| `owner_property_rejected` | Owner rejection |
| `owner_property_suspended` | Owner suspension |

Lead enquiries, site visits and service requests do not currently send WhatsApp templates. The anonymous service request does not collect WhatsApp opt-in, so it must not be used for a customer WhatsApp message. The webhook verifies GET subscription challenges and validates POST `X-Hub-Signature-256` against the raw request body. Its current status handler records failures; it does not update delivered/read statuses or process incoming messages.

## Email configuration

All email credentials belong in the API server's secret store or `api/.env`, never in Next.js variables or committed files.

### SMTP

Use the names already read by `api/config/mail.php`:

```dotenv
MAIL_MAILER=smtp
MAIL_SCHEME=smtps
MAIL_HOST=<provider-smtp-host>
MAIL_PORT=<provider-port>
MAIL_USERNAME=<smtp-username>
MAIL_PASSWORD=<smtp-password-or-app-password>
MAIL_FROM_ADDRESS=<verified-sender@your-domain>
MAIL_FROM_NAME="AAPNU HOMES"
```

Use the exact host, port, and TLS/SSL scheme supplied by the chosen mail provider. `MAIL_SCHEME` may be left empty when the provider's documented port/configuration does not use it. `MAIL_EHLO_DOMAIN` is optional and otherwise derives from `APP_URL`.

### Amazon SES

The repository already has the SES mailer and `services.ses` configuration. Configure:

```dotenv
MAIL_MAILER=ses
MAIL_FROM_ADDRESS=<verified-sender@your-domain>
MAIL_FROM_NAME="AAPNU HOMES"
AWS_ACCESS_KEY_ID=<least-privilege-ses-sending-key>
AWS_SECRET_ACCESS_KEY=<secret>
AWS_DEFAULT_REGION=<ses-identity-region>
```

Verify the sender address or domain in the same SES region. Publish the SES-provided DKIM records and any custom MAIL FROM/SPF records in the domain's DNS. Publish a DMARC policy aligned with the organization's mail policy. Check SES sandbox status and sending quotas before production. Use a restricted IAM identity with only the sending permissions the application needs.

### Postmark or Resend

These transports are present in `config/mail.php` and their service key names are present in `config/services.php`:

- Postmark: `MAIL_MAILER=postmark`, `POSTMARK_API_KEY=<server-token>`.
- Resend: `MAIL_MAILER=resend`, `RESEND_API_KEY=<api-key>`.

Confirm the relevant transport package is installed in `api/composer.json` before selecting either driver. Verify the sender/domain with the chosen provider and publish its SPF/DKIM DNS records. Follow that provider's current setup instructions for DMARC alignment and account limits.

Official references: [Laravel mail](https://laravel.com/docs/12.x/mail), [Amazon SES sending setup](https://docs.aws.amazon.com/ses/latest/dg/getting-started-sending.html).

## Meta WhatsApp Cloud API configuration

The current implementation reads these exact API environment variables from `api/config/services.php`:

| Variable | Needed for | Where it comes from |
| --- | --- | --- |
| `WHATSAPP_ENABLED` | Global sender switch; keep `false` until approved and tested | Deployment secret/configuration |
| `WHATSAPP_PROVIDER` | Sender label; current implementation is `meta` | Set to `meta` |
| `WHATSAPP_API_VERSION` | Graph API path segment | Select a currently supported version in Meta for Developers |
| `WHATSAPP_PHONE_NUMBER_ID` | Cloud API `/messages` endpoint | WhatsApp > API Setup / phone number details in Meta for Developers |
| `WHATSAPP_ACCESS_TOKEN` | Bearer token for sending templates | Meta Business Settings: create a System User, assign the WhatsApp asset and required permissions, then create a production token |
| `WHATSAPP_TEMPLATE_LANGUAGE` | Language code sent with every template | Must exactly match the approved template translation; current default is `en` |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Secret string used only for webhook GET challenge verification | Generate and store a private random value in Meta and the API environment |
| `WHATSAPP_APP_SECRET` | Validates Meta webhook POST signatures | Meta for Developers > App settings > Basic |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | Stored in config for WABA reference/management setup; not currently used by the message sender | WhatsApp Business Account details in Meta Business Settings |

The sender code does **not** read a `META_APP_ID` variable. A Meta app is needed to configure the webhook and manage the Cloud API integration, but this application does not require the App ID at runtime. The App Secret is required by the current POST webhook signature check. The WABA ID is configured but is not used in the send request; the Phone Number ID is.

Setup:

1. In [Meta for Developers](https://developers.facebook.com/), create or select a Business app and add the WhatsApp product.
2. Connect the business's WhatsApp Business Account and production phone number. Record the WABA ID and Phone Number ID.
3. In Meta Business Settings, create a System User, assign the WhatsApp Business Account and phone-number assets, and issue a production access token with the permissions required by the Cloud API. Keep it in the API secret store.
4. In WhatsApp Manager, submit each template listed above as a utility notification, with the matching placeholders and the language set in `WHATSAPP_TEMPLATE_LANGUAGE`. Wait for approval and keep placeholder order exactly as implemented.
5. Set the webhook callback URL to `https://aapnuhomes.com/api/v1/webhooks/whatsapp`. Subscribe the app to WhatsApp Business Account message/status events. Enter the same private `WHATSAPP_WEBHOOK_VERIFY_TOKEN` in Meta and the API secret store. Put the Meta App Secret in `WHATSAPP_APP_SECRET` so POST signatures can be checked.
6. Configure admin WhatsApp recipients in Administration → Settings. Keep WhatsApp disabled while templates, webhook verification, recipient numbers, and owner consent/verification are incomplete.
7. Set `WHATSAPP_ENABLED=true` only after the controlled test below succeeds. Never put these credentials in the frontend or a `NEXT_PUBLIC_` variable.

Meta references: [Cloud API overview](https://developers.facebook.com/docs/whatsapp/cloud-api/), [WABA message templates](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/message_templates/), [WhatsApp Business Account](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/), [Meta webhooks](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/).

## Queue, setup and controlled testing

The API example uses `QUEUE_CONNECTION=database`. Run the existing database migrations during an approved deployment and operate a Laravel queue worker and scheduler. Do not run production migrations or restart services as part of this setup guide. The property outbox has a four-attempt delivery job with backoff; queued Laravel notifications use the queue's configured retry policy. Monitor `php artisan queue:failed`, the admin notification log, Laravel logs, and provider delivery dashboards.

For a controlled test after credentials are configured:

1. Use a staff-owned test inbox/phone and an approved WhatsApp template recipient. Do not use a customer record.
2. Verify Laravel's configured default mailer and sender; trigger a test registration/reset only for the approved internal test account, or submit a test lead/service request in a non-production environment.
3. Verify the API queue worker processes the email and review queue failures. For property outbox messages, confirm the separate email and WhatsApp log rows and delivery status.
4. Verify Meta's GET webhook handshake. Send a test status callback through Meta's webhook tooling and confirm a valid signature is accepted; an invalid signature must receive 401.
5. Send a WhatsApp message only to the approved internal test recipient after the template is approved. Confirm Meta returns a message ID and inspect the API notification log. Do not test by messaging real customers.

No provider credentials are included in this repository. Until a provider admin configures them and an authorized test is delivered successfully, email/WhatsApp delivery must be considered unverified.

## Browser favicon/PWA refresh

Brand icons use the approved AAPNU mark from `/icon-192.png` and `/icon-512.png`, plus `/favicon.ico` and `/apple-touch-icon.png`. Browser favicons and installed PWA icons are cached separately from normal page assets. After an icon deployment, hard-refresh the site; if a tab still shows the old icon, close/reopen it or clear the site's cached data. For an installed PWA, remove and reinstall it after its manifest/icon cache updates.
