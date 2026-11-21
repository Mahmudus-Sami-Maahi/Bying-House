import { AsyncLocalStorage } from 'node:async_hooks';

/** Per-request values available anywhere during that request. */
export interface RequestContext {
  requestId: string;
  /** The visitor's IP as the API trusts it (see client-ip.ts). */
  clientIp?: string;
  /** Set by SessionAuthGuard once the admin session is verified. */
  adminId?: string;
}

export const requestContext = new AsyncLocalStorage<RequestContext>();

export function currentRequestId(): string | undefined {
  return requestContext.getStore()?.requestId;
}

export function currentRequestContext(): RequestContext | undefined {
  return requestContext.getStore();
}
