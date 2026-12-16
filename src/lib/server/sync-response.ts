import { Prisma } from "@prisma/client";

/** Prisma treats undefined as "leave this JSON column unchanged". A cleared answer needs SQL NULL. */
export function responseForDb<T extends object>(response: T | null): T | typeof Prisma.DbNull {
  return response === null ? Prisma.DbNull : response;
}
