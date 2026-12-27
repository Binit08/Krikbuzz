// Keep the current tab usable when the browser denies storage or runs out of space.
function browserStore(area: "sessionStorage" | "localStorage") {
  const memory = new Map<string, string | null>();
  return {
    getItem(key: string) {
      if (memory.has(key)) return memory.get(key) ?? null;
      try {
        return window[area].getItem(key);
      } catch {
        return null;
      }
    },
    setItem(key: string, value: string) {
      try {
        window[area].setItem(key, value);
        memory.delete(key);
      } catch {
        memory.set(key, value);
      }
    },
    removeItem(key: string) {
      try {
        window[area].removeItem(key);
        memory.delete(key);
      } catch {
        memory.set(key, null);
      }
    },
  };
}

export const tabStorage = browserStore("sessionStorage");
export const preferences = browserStore("localStorage");
