// Lightweight stub for @raycast/api when running unit tests outside Raycast runtime.
const store = new Map<string, string>();

export const Color = {
  Blue: "blue",
  Green: "green",
  Magenta: "magenta",
  Orange: "orange",
  Purple: "purple",
  Red: "red",
  Yellow: "yellow",
  PrimaryText: "primaryText",
  SecondaryText: "secondaryText",
} as const;

export const Icon = new Proxy(
  {},
  {
    get: (_target, prop) => String(prop),
  },
);

export class Cache {
  private map = new Map<string, string>();
  get(key: string): string | undefined {
    return this.map.get(key);
  }
  set(key: string, value: string): void {
    this.map.set(key, value);
  }
  remove(key: string): void {
    this.map.delete(key);
  }
  clear(): void {
    this.map.clear();
  }
}

export const LocalStorage = {
  async getItem<T = string>(key: string): Promise<T | undefined> {
    return store.get(key) as T | undefined;
  },
  async setItem(key: string, value: string): Promise<void> {
    store.set(key, value);
  },
  async removeItem(key: string): Promise<void> {
    store.delete(key);
  },
  async clear(): Promise<void> {
    store.clear();
  },
};

export function getPreferenceValues<T>(): T {
  return {} as T;
}

export const LaunchType = {
  UserInitiated: "userInitiated",
  Background: "background",
};

export const environment = {
  launchType: LaunchType.UserInitiated,
  entryPointMode: "view",
};

export const Toast = {
  Style: {
    Success: "success",
    Failure: "failure",
    Animated: "animated",
  },
};

export async function showToast(): Promise<{ hide: () => Promise<void> }> {
  return { hide: async () => undefined };
}

export async function showHUD(): Promise<void> {
  return undefined;
}
