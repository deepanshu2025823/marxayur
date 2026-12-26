import "server-only";
import { db } from "./db";
import { decrypt, encrypt } from "./crypto";
import type { IntakeAnswers } from "./intake";

export type StoredIntake = { answers: IntakeAnswers; formVersion: number; createdAt: Date; updatedAt: Date };

/** Decrypted health form for an order. Only call this for someone allowed to read health details. */
export async function readIntake(orderId: number | null | undefined): Promise<StoredIntake | null> {
  if (!orderId) return null;
  const row = await db.healthIntake.findUnique({ where: { orderId } });
  if (!row) return null;
  let answers: IntakeAnswers = {};
  try {
    answers = JSON.parse(decrypt(row.data) || "{}");
  } catch {
    answers = { other: "[could not decrypt]" };
  }
  return { answers, formVersion: row.formVersion, createdAt: row.createdAt, updatedAt: row.updatedAt };
}

/** When the form was sent, without opening it (for staff who may not read health details). */
export const intakeStamp = (orderId: number | null | undefined) =>
  orderId ? db.healthIntake.findUnique({ where: { orderId }, select: { createdAt: true, updatedAt: true } }) : Promise.resolve(null);

export async function saveIntake(orderId: number, customerId: number, answers: IntakeAnswers, formVersion: number) {
  const data = encrypt(JSON.stringify(answers))!;
  return db.healthIntake.upsert({ where: { orderId }, create: { orderId, customerId, data, formVersion }, update: { data, formVersion, customerId } });
}
