import { z } from 'zod';

const endpoint = z
  .url('Invalid push endpoint')
  .max(1000)
  .startsWith('https://', 'Push endpoints must use https');

/** The JSON a browser's PushSubscription turns into (`subscription.toJSON()`). */
export const pushSubscriptionSchema = z.object({
  endpoint,
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
});
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;

export const removeSubscriptionSchema = z.object({ endpoint });
export type RemoveSubscriptionInput = z.infer<typeof removeSubscriptionSchema>;
