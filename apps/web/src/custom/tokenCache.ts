/** Reserve 0% and 100% for exact results, even on very large inputs. */
export function formatCacheHit(input: number | null, cached: number | null): string | null {
  if (input == null || cached == null || input <= 0 || cached < 0 || cached > input) return null;
  if (cached === input) return "100%";
  if (cached === 0) return "0%";
  const percent = ((cached / input) * 100).toFixed(2);
  if (percent === "100.00") return ">99.99%";
  if (percent === "0.00") return "<0.01%";
  return `${Number(percent)}%`;
}
