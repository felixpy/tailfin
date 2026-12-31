export function isEditingOrInDialog(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable ||
    target.closest(
      'dialog[open], [role="dialog"][data-open], [contenteditable=""], [contenteditable="true"]',
    ) !== null
  );
}

export function acceptsShortcut(event: KeyboardEvent) {
  return (
    !event.isComposing &&
    !event.defaultPrevented &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !isEditingOrInDialog(event.target)
  );
}
