// Generates a VAPID key pair for Web Push with WebCrypto.
// Prints the public key (VAPID_PUBLIC_KEY) and the private JWK (VAPID_PRIVATE_JWK secret).
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
const pub = Buffer.from(raw).toString('base64url')
const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
console.log(`VAPID_PUBLIC_KEY=${pub}`)
console.log(`VAPID_PRIVATE_JWK=${JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d })}`)
