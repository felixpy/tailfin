import type { CharacterButton, CharacterCommand } from '@/gameplay/expedition';
import { SPORT_KEYS } from '@/config/flight-controls';

export function trickCommand(code: string): CharacterCommand | undefined {
  if (code === SPORT_KEYS.left) return 'trickLeft';
  if (code === SPORT_KEYS.right || code === SPORT_KEYS.trick) return 'technique';
  return undefined;
}
export function isTrickContact(command: CharacterCommand) {
  return command === 'technique' || command === 'trickLeft';
}
export function buttonContacts(button?: CharacterButton, frozenHold?: () => boolean) {
  const consumed = new Map<string, CharacterCommand>();
  const shared = (command: CharacterCommand) => isTrickContact(command) || command === 'absorb';
  const pressed = (command: CharacterCommand) => {
    for (const other of consumed.values()) if (other === command) return true;
    return false;
  };
  function extraDown(token: string, command: CharacterCommand) {
    if (consumed.has(token)) return true;
    if (!shared(command) || !pressed(command)) {
      if (!button?.(command, true)) return false;
    }
    consumed.set(token, command);
    return true;
  }
  function extraUp(token: string) {
    const command = consumed.get(token);
    if (!command) return;
    consumed.delete(token);
    if (isTrickContact(command) && frozenHold?.()) return;
    if (!shared(command) || !pressed(command)) button?.(command, false);
  }
  return { consumed, extraDown, extraUp };
}
