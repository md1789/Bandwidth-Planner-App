export function createId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}

export function relationId(left: string, right: string): string {
  return `${left}:${right}`;
}
