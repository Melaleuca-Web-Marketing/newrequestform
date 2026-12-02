ALTER TABLE "SmsNotification" ADD COLUMN "deliveryMethod" TEXT NOT NULL DEFAULT 'SMS';
ALTER TABLE "SmsNotification" ADD COLUMN "pushTitle" TEXT;
ALTER TABLE "SmsNotification" ADD COLUMN "pushSubtitle" TEXT;
ALTER TABLE "SmsNotification" ADD COLUMN "pushBodyCopy" TEXT;
ALTER TABLE "SmsNotification" ADD COLUMN "pushCtaLink" TEXT;

ALTER TABLE "SmsNotificationMessageVariant" ADD COLUMN "pushTitle" TEXT;
ALTER TABLE "SmsNotificationMessageVariant" ADD COLUMN "pushSubtitle" TEXT;
ALTER TABLE "SmsNotificationMessageVariant" ADD COLUMN "pushBodyCopy" TEXT;
ALTER TABLE "SmsNotificationMessageVariant" ADD COLUMN "pushCtaLink" TEXT;
