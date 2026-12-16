import { ulid } from 'ulid';

export type EntityId = string;

export function createId(): EntityId {
  return ulid();
}

export function isEntityId(value: string): boolean {
  return /^[0-9A-HJKMNP-TV-Z]{26}$/i.test(value);
}
