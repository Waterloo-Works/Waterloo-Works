type Clear = () => void;

let clear: Clear = () => {};

export function registerSavedMarkReset(next: Clear) {
  clear = next;
  return () => {
    if (clear === next) clear = () => {};
  };
}

export function resetSavedMarks() {
  clear();
}
