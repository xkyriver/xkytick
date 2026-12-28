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
    ctx.blockConcurrencyWhile(async () => this.directory.init())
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
    return guard(() => this.directory.register(sub, terms, source, max))
  }

  async remove(family: string): Promise<void> {
    this.directory.remove(family)
  }

  async putCode(code: string, family: string, expiresAt: number): Promise<void> {
    this.directory.putCode(code, family, expiresAt)
  }

  async findCode(code: string, source: string): Promise<Reply<string>> {
    return guard(() => this.directory.findCode(code, source))
  }
}
