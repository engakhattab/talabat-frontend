/** The agent's first name, or `null` when the API sent none: the caller then says "your agent". */
export function agentName(order: { readonly deliveryAgentFirstName?: string | null }): string | null {
  return order.deliveryAgentFirstName?.trim() || null;
}
