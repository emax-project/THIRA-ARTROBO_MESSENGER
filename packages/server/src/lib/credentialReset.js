/** Privileged credentials can only be reset by a root administrator. */
export function canResetCredentials(actor, target, rootEmails) {
  if (!actor || !target) return false;
  const roots = new Set(rootEmails.map(email => email.trim().toLowerCase()));
  const isRoot = user => roots.has(String(user.email || '').trim().toLowerCase());
  if (isRoot(actor)) return true;
  if (actor.adminGranted !== true) return false;
  return !isRoot(target) && target.adminGranted !== true && target.auditGranted !== true;
}
