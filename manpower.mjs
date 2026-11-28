// Until every eligible blank is resolved, only the unavoidable deficit is confirmed.
export function shiftCoverage(present, unmarked, target) {
  const gap = target == null ? null : Math.max(0, target - present);
  return {
    short: gap == null ? null : Math.max(0, gap - unmarked),
    pending: gap == null ? 0 : Math.min(gap, unmarked)
  };
}
export function describeShift(label, present, unmarked, target) {
  const {short, pending} = shiftCoverage(present, unmarked, target);
  let result = label + ': ' + present + ' present';
  if (target != null) result += ' / ' + target + ' target';
  if (short) result += ' · at least ' + short + ' short';
  if (pending) result += ' · coverage pending';
  if (unmarked) result += ' · ' + unmarked + ' unmarked';
  return result;
}
