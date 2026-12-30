export const activityInput = {
  unlock: 'tailfin:unlock',
  pause: 'tailfin:pause',
  release: 'tailfin:release-input',
} as const;

export function sendActivityInput(action: keyof typeof activityInput) {
  window.dispatchEvent(new Event(activityInput[action]));
}
