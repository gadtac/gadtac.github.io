export const MAX_HEARTS = 5;
export const SOLVE_COIN_REWARD = 10;
export const GLUCOSE_DURATION_MS = 24 * 60 * 60 * 1000;

export type InventoryKey =
  | "apple"
  | "goldenApple"
  | "streakFreeze"
  | "glucose100"
  | "glucose50"
  | "glucose25"
  | "water";

export type Inventory = Record<InventoryKey, number>;

export type ShopItemId = "apple" | "goldenApple" | "streakFreeze" | "glucose100" | "water";

export type GlucoseFactor = 1 | 2 | 4;

export type GlucoseEffect = {
  factor: GlucoseFactor;
  expiresAt: string;
};

export type UserEconomy = {
  coins?: number;
  hearts?: number;
  streak?: number;
  streakAnchor?: string | null;
  solveMap?: Record<string, number>;
  frozenDates?: string[];
  inventory?: Partial<Inventory> | null;
  glucoseEffect?: GlucoseEffect | null;
};

export const EMPTY_INVENTORY: Inventory = {
  apple: 0,
  goldenApple: 0,
  streakFreeze: 0,
  glucose100: 0,
  glucose50: 0,
  glucose25: 0,
  water: 0,
};

export const SHOP_ITEMS: {
  id: ShopItemId;
  inventoryKey: InventoryKey;
  name: string;
  price: number;
  image: string;
  description: string;
}[] = [
  {
    id: "apple",
    inventoryKey: "apple",
    name: "Apple",
    price: 10,
    image: "/shop/apple.svg",
    description: "Restores 1 heart. It cannot be used while your hearts are full.",
  },
  {
    id: "goldenApple",
    inventoryKey: "goldenApple",
    name: "Golden Apple",
    price: 25,
    image: "/shop/golden-apple.svg",
    description: "Restores 3 hearts. It cannot be used while your hearts are full.",
  },
  {
    id: "streakFreeze",
    inventoryKey: "streakFreeze",
    name: "Streak Freeze",
    price: 20,
    image: "/shop/freeze.svg",
    description:
      "Used automatically on a day you do not solve a problem. One freeze protects one missed day, and only if you have enough freezes to cover every missed day.",
  },
  {
    id: "glucose100",
    inventoryKey: "glucose100",
    name: "Bottle of 100% Glucose",
    price: 15,
    image: "/shop/glucose.svg",
    description:
      "Doubles coins earned from problems for 24 hours. Dilute it with distilled water for a weaker bonus that makes more bottles.",
  },
  {
    id: "water",
    inventoryKey: "water",
    name: "Bottle of Distilled Water",
    price: 1,
    image: "/shop/water.svg",
    description: "Used to dilute 100% glucose. It has no effect on its own.",
  },
];

const GLUCOSE_KEY: Record<GlucoseFactor, InventoryKey> = {
  1: "glucose100",
  2: "glucose50",
  4: "glucose25",
};

export function kstDateKey(date = new Date()): string {
  return new Date(date.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function addDays(key: string, days: number): string {
  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function normalizeInventory(raw: Partial<Inventory> | null | undefined): Inventory {
  const inventory = { ...EMPTY_INVENTORY };
  if (!raw) return inventory;

  (Object.keys(EMPTY_INVENTORY) as InventoryKey[]).forEach((key) => {
    const value = raw[key];
    inventory[key] =
      typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  });

  return inventory;
}

export function coinRate(factor: number): number {
  if (!Number.isFinite(factor) || factor <= 0) return 1;
  return 2 ** (1 / factor);
}

export function formatRate(factor: number): string {
  return `${coinRate(factor).toFixed(2)}×`;
}

export function glucoseLabel(factor: GlucoseFactor): string {
  if (factor === 1) return "100% glucose";
  if (factor === 2) return "50% glucose";
  return "25% glucose";
}

/** 23.41 becomes 24 with probability 0.41, and 23 otherwise. */
export function probabilisticRound(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  const absolute = Math.abs(value);
  const whole = Math.floor(absolute);
  const fraction = absolute - whole;
  return sign * (whole + (Math.random() < fraction ? 1 : 0));
}

export function activeGlucoseFactor(
  effect: GlucoseEffect | null | undefined,
  now = new Date()
): GlucoseFactor | null {
  if (!effect || (effect.factor !== 1 && effect.factor !== 2 && effect.factor !== 4)) return null;
  const expires = new Date(effect.expiresAt).getTime();
  if (!Number.isFinite(expires) || expires <= now.getTime()) return null;
  return effect.factor;
}

export type StreakState = {
  streak: number;
  streakAnchor: string | null;
  frozenDates: string[];
  freezes: number;
  usedFreezes: number;
  broke: boolean;
};

function latestSolveDate(solveMap: Record<string, number>, today: string): string | null {
  const dates = Object.keys(solveMap)
    .filter((date) => date <= today && (solveMap[date] || 0) > 0)
    .sort();
  return dates.length > 0 ? dates[dates.length - 1] : null;
}

export function reconcileStreak(
  user: UserEconomy,
  today = kstDateKey()
): StreakState {
  const solveMap = user.solveMap && typeof user.solveMap === "object" ? user.solveMap : {};
  const frozen = new Set(
    (user.frozenDates || []).filter((date) => typeof date === "string" && date < today)
  );
  const inventory = normalizeInventory(user.inventory);
  let freezes = inventory.streakFreeze;
  let streak = typeof user.streak === "number" && user.streak > 0 ? Math.floor(user.streak) : 0;
  let anchor =
    typeof user.streakAnchor === "string" && user.streakAnchor <= today ? user.streakAnchor : null;

  if (!anchor) {
    anchor = latestSolveDate(solveMap, today);
    if (!anchor && streak > 0) {
      anchor = addDays(today, -1);
    }
  }

  const unchanged = (): StreakState => ({
    streak,
    streakAnchor: anchor,
    frozenDates: [...frozen].sort(),
    freezes,
    usedFreezes: 0,
    broke: false,
  });

  if (!anchor || anchor >= today) {
    return unchanged();
  }

  const missed: string[] = [];
  let cursor = addDays(anchor, 1);
  while (cursor < today) {
    const solved = (solveMap[cursor] || 0) > 0;
    if (!solved && !frozen.has(cursor)) missed.push(cursor);
    cursor = addDays(cursor, 1);
  }

  if (missed.length === 0) return unchanged();

  if (streak <= 0 || freezes < missed.length) {
    return {
      streak: 0,
      streakAnchor: null,
      frozenDates: [...frozen].sort(),
      freezes,
      usedFreezes: 0,
      broke: streak > 0,
    };
  }

  missed.forEach((date) => frozen.add(date));
  return {
    streak,
    streakAnchor: missed[missed.length - 1],
    frozenDates: [...frozen].sort(),
    freezes: freezes - missed.length,
    usedFreezes: missed.length,
    broke: false,
  };
}

export function sameStringList(left: string[] | undefined, right: string[]): boolean {
  const a = [...(left || [])].sort();
  const b = [...right].sort();
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

export function streakPatch(user: UserEconomy, today = kstDateKey()) {
  const next = reconcileStreak(user, today);
  const inventory = normalizeInventory(user.inventory);
  const changed =
    next.streak !== (typeof user.streak === "number" ? Math.floor(user.streak) : 0) ||
    (user.streakAnchor ?? null) !== next.streakAnchor ||
    !sameStringList(user.frozenDates, next.frozenDates) ||
    inventory.streakFreeze !== next.freezes;

  inventory.streakFreeze = next.freezes;
  return { next, changed, inventory };
}

export type SolveReward = {
  awarded: number;
  factor: GlucoseFactor | null;
  rate: number;
  usedFreezes: number;
  streak: number;
  hearts: number;
  patch: Record<string, unknown>;
};

export function buildSolveReward(user: UserEconomy, now = new Date()): SolveReward {
  const today = kstDateKey(now);
  const reconciled = streakPatch(user, today);
  const solveMap = {
    ...(user.solveMap && typeof user.solveMap === "object" ? user.solveMap : {}),
  };
  const alreadyToday = (solveMap[today] || 0) > 0;
  solveMap[today] = (solveMap[today] || 0) + 1;

  const streak = alreadyToday ? reconciled.next.streak : reconciled.next.streak > 0 ? reconciled.next.streak + 1 : 1;
  const currentHearts = typeof user.hearts === "number" ? user.hearts : 0;
  const hearts = Math.min(MAX_HEARTS, currentHearts + 2);
  const factor = activeGlucoseFactor(user.glucoseEffect, now);
  const rate = factor ? coinRate(factor) : 1;
  const awarded = probabilisticRound(SOLVE_COIN_REWARD * rate);
  const coins = Math.max(0, Math.floor(user.coins || 0)) + awarded;

  return {
    awarded,
    factor,
    rate,
    usedFreezes: reconciled.next.usedFreezes,
    streak,
    hearts,
    patch: {
      coins,
      hearts,
      solveMap,
      streak,
      streakAnchor: today,
      frozenDates: reconciled.next.frozenDates,
      inventory: reconciled.inventory,
      glucoseEffect: factor ? user.glucoseEffect : null,
    },
  };
}

function requireItem(inventory: Inventory, key: InventoryKey, name: string) {
  if (inventory[key] < 1) {
    throw new Error(`You don't have ${name}.`);
  }
}

export function purchaseItem(user: UserEconomy, itemId: ShopItemId) {
  const item = SHOP_ITEMS.find((entry) => entry.id === itemId);
  if (!item) throw new Error("That item is not for sale.");

  const coins = Math.floor(user.coins || 0);
  if (coins < item.price) throw new Error("Not enough coins.");

  const inventory = normalizeInventory(user.inventory);
  inventory[item.inventoryKey] += 1;
  return { coins: coins - item.price, inventory };
}

export function useHeartItem(user: UserEconomy, itemId: "apple" | "goldenApple") {
  const hearts = typeof user.hearts === "number" ? user.hearts : MAX_HEARTS;
  if (hearts >= MAX_HEARTS) throw new Error("Hearts are already full.");

  const inventory = normalizeInventory(user.inventory);
  const amount = itemId === "apple" ? 1 : 3;
  const key: InventoryKey = itemId === "apple" ? "apple" : "goldenApple";
  requireItem(inventory, key, itemId === "apple" ? "an apple" : "a golden apple");
  inventory[key] -= 1;

  return {
    hearts: Math.min(MAX_HEARTS, hearts + amount),
    inventory,
  };
}

export function useGlucose(user: UserEconomy, factor: GlucoseFactor, now = new Date()) {
  const inventory = normalizeInventory(user.inventory);
  const key = GLUCOSE_KEY[factor];
  requireItem(inventory, key, `a bottle of ${glucoseLabel(factor)}`);
  inventory[key] -= 1;

  return {
    inventory,
    glucoseEffect: {
      factor,
      expiresAt: new Date(now.getTime() + GLUCOSE_DURATION_MS).toISOString(),
    } satisfies GlucoseEffect,
  };
}

export function diluteGlucose(user: UserEconomy, times: 2 | 4) {
  const inventory = normalizeInventory(user.inventory);
  if (inventory.glucose100 < 1) {
    throw new Error("Dilution starts from a bottle of 100% glucose.");
  }

  if (times === 2) {
    if (inventory.water < 1) {
      throw new Error("×2 dilution needs 1 bottle of distilled water.");
    }
    inventory.glucose100 -= 1;
    inventory.water -= 1;
    inventory.glucose50 += 2;
  } else {
    if (inventory.water < 3) {
      throw new Error("×4 dilution needs 3 bottles of distilled water.");
    }
    inventory.glucose100 -= 1;
    inventory.water -= 3;
    inventory.glucose25 += 4;
  }

  return { inventory };
}
