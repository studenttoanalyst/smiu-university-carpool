import { and, asc, desc, eq, gte, isNull, lt, lte, or, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import {
  bannedEmailHash,
  block,
  otpChallenge,
  profile,
  session,
  termsAcceptance,
  user,
  verificationRequest,
} from "./schema";
import type {
  BannedEmailHashRecord,
  BlockRecord,
  BlockRelation,
  IdentityAccessRepository,
  OtpChallengeRecord,
  ProfileRecord,
  SessionRecord,
  UserRecord,
  VerificationRequestRecord,
} from "./types";

type DrizzleRunner = NodePgDatabase<Record<string, never>>;

function asRunner(db: DrizzleRunner, tx: unknown): DrizzleRunner {
  return (tx as DrizzleRunner | undefined) ?? db;
}

export function createDrizzleIdentityRepository<Tx = unknown>(
  db: DrizzleRunner,
): IdentityAccessRepository<Tx> {
  return {
    async findUserById(tx, id) {
      const rows = await asRunner(db, tx)
        .select()
        .from(user)
        .where(eq(user.id, id))
        .limit(1);
      return rows[0] ? { ...rows[0] } : null;
    },

    async findUserByEmail(tx, email) {
      const rows = await asRunner(db, tx)
        .select()
        .from(user)
        .where(eq(user.email, email))
        .limit(1);
      return rows[0] ? { ...rows[0] } : null;
    },

    async insertUser(tx, input) {
      const now = input.createdAt ?? new Date();
      const rows = await asRunner(db, tx)
        .insert(user)
        .values({
          email: input.email,
          accountStatus: input.accountStatus ?? "active",
          lastActiveAt: input.lastActiveAt ?? null,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      return { ...rows[0]! };
    },

    async updateUser(tx, id, patch) {
      const rows = await asRunner(db, tx)
        .update(user)
        .set(patch)
        .where(eq(user.id, id))
        .returning();
      return rows[0] ? { ...rows[0] } : null;
    },

    async deleteUser(tx, userId) {
      const rows = await asRunner(db, tx)
        .delete(user)
        .where(eq(user.id, userId))
        .returning({ id: user.id });
      return rows.length > 0;
    },

    async findProfileByUserId(tx, userId) {
      const rows = await asRunner(db, tx)
        .select()
        .from(profile)
        .where(eq(profile.userId, userId))
        .limit(1);
      return rows[0] ? { ...rows[0] } : null;
    },

    async insertProfile(tx, input) {
      const now = input.createdAt ?? new Date();
      const rows = await asRunner(db, tx)
        .insert(profile)
        .values({
          userId: input.userId,
          fullName: input.fullName ?? "",
          gender: input.gender ?? "not_specified",
          department: input.department ?? null,
          semester: input.semester ?? null,
          adultConfirmed: input.adultConfirmed ?? false,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      return { ...rows[0]! };
    },

    async updateProfile(tx, userId, patch) {
      const rows = await asRunner(db, tx)
        .update(profile)
        .set(patch)
        .where(eq(profile.userId, userId))
        .returning();
      return rows[0] ? { ...rows[0] } : null;
    },

    async insertTermsAcceptance(tx, input) {
      await asRunner(db, tx)
        .insert(termsAcceptance)
        .values({
          userId: input.userId,
          termsVersion: input.termsVersion,
          acceptedAt: input.acceptedAt,
        })
        .onConflictDoNothing({
          target: [termsAcceptance.userId, termsAcceptance.termsVersion],
        });
    },

    async hasTermsAcceptance(tx, userId, termsVersion) {
      const rows = await asRunner(db, tx)
        .select({ id: termsAcceptance.id })
        .from(termsAcceptance)
        .where(
          and(
            eq(termsAcceptance.userId, userId),
            eq(termsAcceptance.termsVersion, termsVersion),
          ),
        )
        .limit(1);
      return rows.length > 0;
    },

    async insertSession(tx, input) {
      const rows = await asRunner(db, tx)
        .insert(session)
        .values({
          userId: input.userId,
          tokenHash: input.tokenHash,
          kind: input.kind,
          lastUsedAt: input.lastUsedAt,
          expiresAt: input.expiresAt,
          createdAt: input.createdAt ?? input.lastUsedAt,
        })
        .returning();
      return { ...rows[0]! };
    },

    async findSessionByTokenHash(tx, tokenHash) {
      const rows = await asRunner(db, tx)
        .select()
        .from(session)
        .where(eq(session.tokenHash, tokenHash))
        .limit(1);
      return rows[0] ? { ...rows[0] } : null;
    },

    async updateSession(tx, id, patch) {
      const rows = await asRunner(db, tx)
        .update(session)
        .set(patch)
        .where(eq(session.id, id))
        .returning();
      return rows[0] ? { ...rows[0] } : null;
    },

    async deleteSession(tx, id) {
      await asRunner(db, tx).delete(session).where(eq(session.id, id));
    },

    async deleteSessionsByUserId(tx, userId) {
      await asRunner(db, tx).delete(session).where(eq(session.userId, userId));
    },

    async findLatestOtpForEmail(tx, email) {
      const rows = await asRunner(db, tx)
        .select()
        .from(otpChallenge)
        .where(eq(otpChallenge.email, email))
        .orderBy(desc(otpChallenge.createdAt))
        .limit(1);
      return rows[0] ? ({ ...rows[0] } as OtpChallengeRecord) : null;
    },

    async countOtpsCreatedSince(tx, email, since) {
      const rows = await asRunner(db, tx)
        .select({ count: sql<number>`count(*)::int` })
        .from(otpChallenge)
        .where(
          and(
            eq(otpChallenge.email, email),
            gte(otpChallenge.createdAt, since),
          ),
        );
      return rows[0]?.count ?? 0;
    },

    async invalidateActiveOtps(tx, email, at) {
      await asRunner(db, tx)
        .update(otpChallenge)
        .set({ invalidatedAt: at })
        .where(
          and(
            eq(otpChallenge.email, email),
            isNull(otpChallenge.consumedAt),
            isNull(otpChallenge.invalidatedAt),
          ),
        );
    },

    async insertOtp(tx, input) {
      const rows = await asRunner(db, tx)
        .insert(otpChallenge)
        .values({
          email: input.email,
          codeHash: input.codeHash,
          attempts: 0,
          expiresAt: input.expiresAt,
          createdAt: input.createdAt,
        })
        .returning();
      return { ...rows[0]! };
    },

    async incrementOtpAttempts(tx, id) {
      const rows = await asRunner(db, tx)
        .update(otpChallenge)
        .set({ attempts: sql`${otpChallenge.attempts} + 1` })
        .where(eq(otpChallenge.id, id))
        .returning();
      return rows[0] ? { ...rows[0] } : null;
    },

    async consumeOtpIfValid(tx, id, at) {
      const rows = await asRunner(db, tx)
        .update(otpChallenge)
        .set({ consumedAt: at })
        .where(
          and(
            eq(otpChallenge.id, id),
            isNull(otpChallenge.consumedAt),
            isNull(otpChallenge.invalidatedAt),
            lt(otpChallenge.attempts, 5),
            sql`${otpChallenge.expiresAt} > ${at}`,
          ),
        )
        .returning({ id: otpChallenge.id });
      return rows.length > 0;
    },

    async deleteExpiredOtps(tx, before) {
      const rows = await asRunner(db, tx)
        .delete(otpChallenge)
        .where(lte(otpChallenge.expiresAt, before))
        .returning({ id: otpChallenge.id });
      return rows.length;
    },

    async deleteOtpsByEmail(tx, email) {
      const rows = await asRunner(db, tx)
        .delete(otpChallenge)
        .where(eq(otpChallenge.email, email))
        .returning({ id: otpChallenge.id });
      return rows.length;
    },

    async listBlockRelationsForUser(tx, userId): Promise<BlockRelation[]> {
      const rows = await asRunner(db, tx)
        .select({ blockerId: block.blockerId, blockedId: block.blockedId })
        .from(block)
        .where(or(eq(block.blockerId, userId), eq(block.blockedId, userId)));
      return rows;
    },

    async listBlocksByBlocker(tx, blockerId): Promise<BlockRecord[]> {
      const rows = await asRunner(db, tx)
        .select()
        .from(block)
        .where(eq(block.blockerId, blockerId))
        .orderBy(desc(block.createdAt));
      return rows.map((row) => ({ ...row }));
    },

    async insertBlock(tx, input): Promise<BlockRecord> {
      const runner = asRunner(db, tx);
      const inserted = await runner
        .insert(block)
        .values({
          blockerId: input.blockerId,
          blockedId: input.blockedId,
          createdAt: input.createdAt,
        })
        .onConflictDoNothing({ target: [block.blockerId, block.blockedId] })
        .returning();
      if (inserted[0]) return { ...inserted[0] };
      const existing = await runner
        .select()
        .from(block)
        .where(
          and(
            eq(block.blockerId, input.blockerId),
            eq(block.blockedId, input.blockedId),
          ),
        )
        .limit(1);
      return { ...existing[0]! };
    },

    async deleteBlock(tx, blockerId, blockedId): Promise<boolean> {
      const rows = await asRunner(db, tx)
        .delete(block)
        .where(
          and(eq(block.blockerId, blockerId), eq(block.blockedId, blockedId)),
        )
        .returning({ id: block.id });
      return rows.length > 0;
    },

    async insertVerificationRequest(tx, input) {
      const rows = await asRunner(db, tx)
        .insert(verificationRequest)
        .values({
          userId: input.userId,
          cardFilePath: input.cardFilePath,
          status: input.status ?? "pending",
          createdAt: input.createdAt ?? new Date(),
        })
        .returning();
      return { ...rows[0]! };
    },

    async findLatestVerificationByUserId(tx, userId) {
      const rows = await asRunner(db, tx)
        .select()
        .from(verificationRequest)
        .where(eq(verificationRequest.userId, userId))
        .orderBy(desc(verificationRequest.createdAt))
        .limit(1);
      return rows[0] ? ({ ...rows[0] } as VerificationRequestRecord) : null;
    },

    async findVerificationRequestById(tx, id) {
      const rows = await asRunner(db, tx)
        .select()
        .from(verificationRequest)
        .where(eq(verificationRequest.id, id))
        .limit(1);
      return rows[0] ? ({ ...rows[0] } as VerificationRequestRecord) : null;
    },

    async listVerificationRequestsByStatus(tx, status) {
      const rows = await asRunner(db, tx)
        .select()
        .from(verificationRequest)
        .where(eq(verificationRequest.status, status))
        .orderBy(asc(verificationRequest.createdAt));
      return rows.map((row) => ({ ...row }) as VerificationRequestRecord);
    },

    async listVerificationRequestsByUser(tx, userId) {
      const rows = await asRunner(db, tx)
        .select()
        .from(verificationRequest)
        .where(eq(verificationRequest.userId, userId));
      return rows.map((row) => ({ ...row }) as VerificationRequestRecord);
    },

    async listPendingCardPaths(tx) {
      const rows = await asRunner(db, tx)
        .select({ cardFilePath: verificationRequest.cardFilePath })
        .from(verificationRequest)
        .where(eq(verificationRequest.status, "pending"));
      return rows.map((row) => row.cardFilePath).filter((p) => p.length > 0);
    },

    async updateVerificationRequest(tx, id, patch) {
      const rows = await asRunner(db, tx)
        .update(verificationRequest)
        .set(patch)
        .where(eq(verificationRequest.id, id))
        .returning();
      return rows[0] ? ({ ...rows[0] } as VerificationRequestRecord) : null;
    },

    async findBannedEmailHash(tx, emailHash): Promise<BannedEmailHashRecord | null> {
      const rows = await asRunner(db, tx)
        .select()
        .from(bannedEmailHash)
        .where(eq(bannedEmailHash.emailHash, emailHash))
        .limit(1);
      return rows[0] ? { ...rows[0] } : null;
    },

    async insertBannedEmailHash(tx, input) {
      await asRunner(db, tx)
        .insert(bannedEmailHash)
        .values({
          emailHash: input.emailHash,
          reason: input.reason ?? null,
          bannedAt: input.bannedAt,
        })
        .onConflictDoNothing({ target: bannedEmailHash.emailHash });
    },

    async countUsers(tx) {
      const runner = asRunner(db, tx);
      const totalRows = await runner
        .select({ count: sql<number>`count(*)::int` })
        .from(user);
      const verifiedRows = await runner
        .select({
          count: sql<number>`count(distinct ${verificationRequest.userId})::int`,
        })
        .from(verificationRequest)
        .where(eq(verificationRequest.status, "approved"));
      return {
        totalUsers: totalRows[0]?.count ?? 0,
        verifiedUsers: verifiedRows[0]?.count ?? 0,
      };
    },
  };
}
