let allowed = false;

export function allowIntentionalLeave() {
  allowed = true;
}

export function resetIntentionalLeave() {
  allowed = false;
}

export function isIntentionalLeave() {
  return allowed === true;
}
