// The one Durable Object shared by every family: src/server/directory.ts over
// its SQLite. Asked only at sign-in, registration and pairing, so ordinary use
// of the app never waits for it.

import { DurableObject } from 'cloudflare:workers'
import { Directory, type Registrations } from '../src/server/directory'
import { doDb, guard, type Reply } from './db'

export class DirectoryObject extends DurableObject<Env> {
  private directory: Directory

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.directory = new Directory(doDb(ctx.storage), () => Date.now())
    ctx.blockConcurrencyWhile(async () => {
      this.directory.init()
      await this.tidy()
    })
  }

  /** Erases what is past its time and wakes up again for the next, so nothing outlives what the privacy policy says. */
  private async tidy(): Promise<void> {
    this.directory.purge()
    const next = this.directory.nextPurge()
    if (next === null) await this.ctx.storage.deleteAlarm()
    else if ((await this.ctx.storage.getAlarm()) !== next) await this.ctx.storage.setAlarm(next)
  }

  async alarm(): Promise<void> {
    await this.tidy()
  }

  async registrations(max: number): Promise<Registrations> {
    return this.directory.registrations(max)
  }

  async setOpen(open: boolean, max: number): Promise<Registrations> {
    this.directory.setOpen(open)
    return this.directory.registrations(max)
  }

  async familyOf(sub: string): Promise<string | null> {
    return this.directory.familyOf(sub)
  }

  async register(sub: string, terms: string, source: string, max: number): Promise<Reply<string>> {
    const r = guard(() => this.directory.register(sub, terms, source, max))
    await this.tidy()
    return r
  }

  async remove(family: string): Promise<void> {
    this.directory.remove(family)
    await this.tidy()
  }

  async putCode(code: string, family: string, expiresAt: number): Promise<void> {
    this.directory.putCode(code, family, expiresAt)
    await this.tidy()
  }

  async findCode(code: string, source: string): Promise<Reply<string>> {
    const r = guard(() => this.directory.findCode(code, source))
    await this.tidy()
    return r
  }
}
