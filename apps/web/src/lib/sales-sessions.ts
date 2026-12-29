import type { CashierSession, Sale } from './types';

export interface SalesSessionGroup {
  id: string;
  branch: string;
  date: string;
  session?: CashierSession;
  legacySessionName?: string;
  sales: Sale[];
}

export function groupSalesByCashierSession(
  sessions: CashierSession[],
  sales: Sale[],
): SalesSessionGroup[] {
  const groups = new Map<string, SalesSessionGroup>();
  const groupsBySessionId = new Map<string, SalesSessionGroup>();

  for (const session of sessions) {
    const group: SalesSessionGroup = {
      id: session.id,
      branch: session.branch,
      date: session.sessionDate,
      session,
      sales: [],
    };
    groups.set(group.id, group);
    groupsBySessionId.set(session.id, group);
  }

  for (const sale of sales) {
    const linkedGroup = sale.sessionId ? groupsBySessionId.get(sale.sessionId) : undefined;
    if (linkedGroup) {
      linkedGroup.sales.push(sale);
      continue;
    }

    const id = `legacy:${sale.branch}:${sale.soldOn}:${sale.sessionName}`;
    const group = groups.get(id) ?? {
      id,
      branch: sale.branch,
      date: sale.soldOn,
      legacySessionName: sale.sessionName,
      sales: [],
    };
    group.sales.push(sale);
    groups.set(id, group);
  }

  return [...groups.values()].sort((left, right) =>
    right.date.localeCompare(left.date) || left.branch.localeCompare(right.branch));
}
