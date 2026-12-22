export function subscriptionGrantsAccess(status: string | null | undefined) {
  return status === "active" || status === "trialing";
}

type Membership = {status: string; currentPeriodEnd: Date | null; trialEnd: Date | null};
export function currentSubscriptionGrantsAccess(subscription: Membership | null | undefined, now = Date.now()) {
  if (!subscription || !subscriptionGrantsAccess(subscription.status)) return false;
  const end = subscription.status === "trialing" ? subscription.trialEnd ?? subscription.currentPeriodEnd : subscription.currentPeriodEnd;
  return Boolean(end && Number.isFinite(end.getTime()) && end.getTime() > now);
}
