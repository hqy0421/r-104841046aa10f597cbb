const archiveName = "eradial-classroom-archive";

export class ArchiveQueue {
  constructor(locks) {
    this.locks = locks;
    this.scheduled = Promise.resolve();
  }

  write(operation) {
    const entry = () => this.locks?.request ?
      this.locks.request(archiveName, {mode:"exclusive"}, operation) :
      Promise.resolve().then(operation);
    const pending = this.scheduled.then(entry);
    this.scheduled = pending.catch(() => {});
    return pending;
  }
}

export function safeStorage(which) {
  try {
    const service = window[which];
    if (service) return service;
  } catch {}
  const records = new Map();
  return {
    getItem(key) {return records.get(key) ?? null;},
    setItem(key, value) {records.set(key, value);},
    removeItem(key) {records.delete(key);},
    sessionOnly: true,
  };
}

