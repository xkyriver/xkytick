// Web Push transport over the Workers runtime (RFC 8291 encryption and VAPID
// via @pushforge/builder, WebCrypto only). Returns the push service's HTTP
// status, or null on a network failure; 0 when push is not configured.

import { buildPushHTTPRequest } from '@pushforge/builder'
import type { OutgoingPush } from '../src/server/engine'

export async function sendPush(p: OutgoingPush, env: Env): Promise<number | null> {
  if (!env.VAPID_PRIVATE_JWK) return 0
  let request
  try {
    request = await buildPushHTTPRequest({
      privateJWK: env.VAPID_PRIVATE_JWK,
      subscription: p.subscription,
      message: {
        payload: p.payload,
        adminContact: env.PUSH_CONTACT,
        options: { ttl: Math.min(p.ttl, 86400), urgency: p.urgency, topic: p.topic || undefined },
      },
    })
  } catch {
    return 0
  }
  try {
    // Never follow a redirect to another destination.
    const res = await fetch(request.endpoint, { method: 'POST', headers: request.headers, body: request.body, redirect: 'manual' })
    return res.status
  } catch {
    return null
  }
}
