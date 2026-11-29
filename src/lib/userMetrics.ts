export type CoinFields<T = number> = {
  slakeCoins: T;
  slakeCredits: T;
  coins: T;
  slakeBalance: T;
};

export function getUserCoins(data?: Record<string, any> | null): number {
  if (!data) return 0;
  return Math.max(
    Number(data.slakeCoins) || 0,
    Number(data.slakeCredits) || 0,
    Number(data.coins) || 0,
    Number(data.slakeBalance) || 0
  );
}

export function coinFieldsUpdate<T>(value: T): CoinFields<T> {
  return {
    slakeCoins: value,
    slakeCredits: value,
    coins: value,
    slakeBalance: value,
  };
}

export function areCoinFieldsSynced(data: Record<string, any> | null | undefined, expected: number): boolean {
  if (!data) return false;
  return (
    data.slakeCoins === expected &&
    data.slakeCredits === expected &&
    data.slakeBalance === expected &&
    data.coins === expected
  );
}

export function computeTenureCoinsBaseline(
  totalTasks: number,
  waterGlasses: number,
  streak: number,
  appAge: number
): number {
  return 1000 + totalTasks * 250 + waterGlasses * 500 + streak * 1000 + appAge * 200;
}

export function computeHighestStreakFromDates(datesSortedDesc: string[], baseHighest = 0): number {
  if (datesSortedDesc.length === 0) return baseHighest;
  let computedHighest = 1;
  let tempStreak = 1;
  for (let i = 0; i < datesSortedDesc.length - 1; i++) {
    const d1 = new Date(datesSortedDesc[i]).getTime();
    const d2 = new Date(datesSortedDesc[i + 1]).getTime();
    if (!isNaN(d1) && !isNaN(d2)) {
      if (Math.abs(d1 - d2 - 86400000) < 3600000) {
        tempStreak++;
        if (tempStreak > computedHighest) computedHighest = tempStreak;
      } else {
        tempStreak = 1;
      }
    }
  }
  return Math.max(baseHighest, computedHighest);
}

export function computeTaskStats(
  tasks: ReadonlyArray<{ completed?: boolean; name?: string; createdAt?: any }>
) {
  const activeDates = new Set<string>();
  let totalTasks = 0;
  let totalWaterGlasses = 0;

  for (const t of tasks) {
    if (!t.completed) continue;
    totalTasks++;
    if (t.name?.toLowerCase().includes('water')) totalWaterGlasses++;
    if (t.createdAt) {
      try {
        activeDates.add(new Date(t.createdAt).toISOString().split('T')[0]);
      } catch {}
    }
  }

  const dates = Array.from(activeDates).sort((a, b) => b.localeCompare(a));
  const highestStreak = computeHighestStreakFromDates(dates, 0);

  const today = new Date().toISOString().split('T')[0];
  const yesterdayStr = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  let currentStreak = 0;
  if (dates.length > 0 && (dates.includes(today) || dates.includes(yesterdayStr))) {
    let checkDate = new Date(dates[0]);
    while (!isNaN(checkDate.getTime())) {
      const key = checkDate.toISOString().split('T')[0];
      if (!activeDates.has(key)) break;
      currentStreak++;
      checkDate = new Date(checkDate.getTime() - 86400000);
    }
  }

  let appAge = 0;
  const oldestTask = tasks.length > 0 ? tasks[tasks.length - 1] : null;
  if (oldestTask?.createdAt) {
    const oldestMs = new Date(oldestTask.createdAt).getTime();
    if (!isNaN(oldestMs)) {
      appAge = Math.floor((Date.now() - oldestMs) / 86400000);
    }
  }

  return {
    today,
    activeDates,
    dates,
    totalTasks,
    totalWaterGlasses,
    highestStreak,
    currentStreak,
    appAge,
  };
}
