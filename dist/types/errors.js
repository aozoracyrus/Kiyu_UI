/** Base error whose message is safe to show to end users (locale key + vars). */ export class UserError extends Error {
    localeKey;
    vars;
    constructor(localeKey, vars = {}){
        super(localeKey);
        this.name = 'UserError';
        this.localeKey = localeKey;
        this.vars = vars;
    }
}
export class InsufficientFundsError extends UserError {
    constructor(){
        super('gambling.error.insufficient');
        this.name = 'InsufficientFundsError';
    }
}
export class CooldownError extends UserError {
    constructor(seconds){
        super('common.error.cooldown', {
            seconds
        });
        this.name = 'CooldownError';
    }
}
export class QuotaError extends UserError {
    constructor(reason){
        super(`ai.error.quota.${reason}`);
        this.name = 'QuotaError';
    }
}
export class HierarchyError extends UserError {
    constructor(reason){
        super(`mod.error.${reason}`);
        this.name = 'HierarchyError';
    }
}
/** Infrastructure failure: log the full error, show a generic message to the user. */ export class InfraError extends Error {
    cause;
    constructor(message, cause){
        super(message), this.cause = cause;
        this.name = 'InfraError';
    }
}
