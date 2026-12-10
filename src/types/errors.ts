export type LocaleVars = Record<string, string | number>;

/** Base error whose message is safe to show to end users (locale key + vars). */
export class UserError extends Error {
  public readonly localeKey: string;
  public readonly vars: LocaleVars;
  constructor(localeKey: string, vars: LocaleVars = {}) {
    super(localeKey);
    this.name = 'UserError';
    this.localeKey = localeKey;
    this.vars = vars;
  }
}

export class InsufficientFundsError extends UserError {
  constructor() {
    super('gambling.error.insufficient');
    this.name = 'InsufficientFundsError';
  }
}

export class CooldownError extends UserError {
  constructor(seconds: number) {
    super('common.error.cooldown', { seconds });
    this.name = 'CooldownError';
  }
}

export class QuotaError extends UserError {
  constructor(reason: 'user' | 'guild' | 'global' | 'breaker') {
    super(`ai.error.quota.${reason}`);
    this.name = 'QuotaError';
  }
}

export class HierarchyError extends UserError {
  constructor(reason: string) {
    super(`mod.error.${reason}`);
    this.name = 'HierarchyError';
  }
}

/** Infrastructure failure: log the full error, show a generic message to the user. */
export class InfraError extends Error {
  constructor(message: string, public override readonly cause?: unknown) {
    super(message);
    this.name = 'InfraError';
  }
}
