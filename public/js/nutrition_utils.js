export function nutrition_now(timezone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const { year, month, day, hour, minute } = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return { date: `${year}-${month}-${day}`, time: `${hour}:${minute}` };
}

export function format_nutrition_number(value, digits = 1) {
  return String(Number(Number(value || 0).toFixed(digits)));
}

export function nutrition_totals_summary(totals = {}) {
  return {
    calories: Number(totals.calories || 0),
    protein_g: Number(totals.protein_g || 0),
    carbs_g: Number(totals.carbs_g || 0),
    fat_g: Number(totals.fat_g || 0),
  };
}

export function item_totals(items) {
  const totals = nutrition_totals_summary();
  for (const item of items) {
    for (const key of Object.keys(totals)) totals[key] += Number(item[key] || 0);
  }
  return totals;
}

export function macro_line(item) {
  const fmt = format_nutrition_number;
  return `${fmt(item.calories)} cal · P ${fmt(item.protein_g)}g · C ${fmt(item.carbs_g)}g · F ${fmt(item.fat_g)}g`;
}

export function food_label(food) {
  const brand = food.brand ? ` · ${food.brand}` : '';
  const serving = [food.serving_amount, food.serving_unit].filter(Boolean).join(' ');
  return `${food.name}${brand}${serving ? ` (${serving})` : ''}`;
}

export function nutrition_day(plans, entries, now) {
  // Legacy "eaten" plans already have log rows. New plans count in place.
  const meals = plans.filter((plan) => plan.status !== 'eaten').map((plan) => ({
    ...plan, kind: 'plan', time: plan.plan_time, date: plan.plan_date,
  }));
  for (const entry of entries) {
    meals.push({
      ...entry, kind: 'log', status: 'logged', title: entry.food_name,
      date: entry.entry_date, time: entry.entry_time, items: [entry],
    });
  }
  meals.sort((a, b) => (a.time || '24:00').localeCompare(b.time || '24:00'));
  const counted = [];
  const upcoming = [];
  for (const meal of meals) {
    if (meal.status === 'skipped') continue;
    const due_today = meal.time ? meal.time <= now.time : meal.kind === 'log';
    const due = meal.date < now.date || (meal.date === now.date && due_today);
    if (due) {
      counted.push(...meal.items);
      if (meal.kind === 'plan') meal.status = 'counted';
    } else {
      upcoming.push(...meal.items);
    }
  }
  return {
    meals,
    consumed: item_totals(counted),
    projected: item_totals([...counted, ...upcoming]),
    has_upcoming: upcoming.length > 0,
  };
}
