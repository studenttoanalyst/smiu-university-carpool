import { randomUUID } from "node:crypto";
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

interface IdentityMemoryState {
  users: Map<string, UserRecord>;
  profiles: Map<string, ProfileRecord>;
  sessions: Map<string, SessionRecord>;
  otps: Map<string, OtpChallengeRecord>;
  terms: Map<string, { userId: string; termsVersion: string; acceptedAt: Date }>;
  blocks: Map<string, BlockRecord>;
  verifications: Map<string, VerificationRequestRecord>;
  bannedEmails: Map<string, BannedEmailHashRecord>;
}

function cloneDate(value: Date): Date {
  return new Date(value.getTime());
}

/**
 * In-memory adapter used by unit tests and local demos. A PostgreSQL/Drizzle
 * adapter can implement the same repository contract later.
 */
export function createInMemoryIdentityRepository(
  initialState?: Partial<IdentityMemoryState>,
): IdentityAccessRepository<unknown> & { state: IdentityMemoryState } {
  const state: IdentityMemoryState = {
    users: new Map(initialState?.users ?? []),
    profiles: new Map(initialState?.profiles ?? []),
    sessions: new Map(initialState?.sessions ?? []),
    otps: new Map(initialState?.otps ?? []),
    terms: new Map(initialState?.terms ?? []),
    blocks: new Map(initialState?.blocks ?? []),
    verifications: new Map(initialState?.verifications ?? []),
    bannedEmails: new Map(initialState?.bannedEmails ?? []),
  };

  const cloneUser = (user: UserRecord): UserRecord => ({ ...user });
  const cloneProfile = (profile: ProfileRecord): ProfileRecord => ({ ...profile });
  const cloneSession = (session: SessionRecord): SessionRecord => ({ ...session });
  const cloneOtp = (otp: OtpChallengeRecord): OtpChallengeRecord => ({ ...otp });

  return {
    state,

    async findUserById(_tx, id) {
      const row = state.users.get(id);
      return row ? cloneUser(row) : null;
    },
    async findUserByEmail(_tx, email) {
      for (const row of state.users.values()) {
        if (row.email === email) return cloneUser(row);
      }
      return null;
    },
    async insertUser(_tx, input) {
      const now = input.createdAt ?? new Date();
      const row: UserRecord = {
        id: randomUUID(),
        email: input.email,
        accountStatus: input.accountStatus ?? "active",
        lastActiveAt: input.lastActiveAt ?? null,
        createdAt: now,
        updatedAt: now,
      };
      state.users.set(row.id, row);
      return cloneUser(row);
    },
    async updateUser(_tx, id, patch) {
      const row = state.users.get(id);
      if (!row) return null;
      const updated: UserRecord = { ...row, ...patch };
      state.users.set(id, updated);
      return cloneUser(updated);
    },

    async findProfileByUserId(_tx, userId) {
      const row = state.profiles.get(userId);
      return row ? cloneProfile(row) : null;
    },
    async insertProfile(_tx, input) {
      const now = input.createdAt ?? new Date();
      const row: ProfileRecord = {
        id: randomUUID(),
        userId: input.userId,
        fullName: input.fullName ?? "",
        gender: input.gender ?? "not_specified",
        department: input.department ?? null,
        semester: input.semester ?? null,
        adultConfirmed: input.adultConfirmed ?? false,
        createdAt: now,
        updatedAt: now,
      };
      state.profiles.set(input.userId, row);
      return cloneProfile(row);
    },
    async updateProfile(_tx, userId, patch) {
      const row = state.profiles.get(userId);
      if (!row) return null;
      const updated: ProfileRecord = { ...row, ...patch };
      state.profiles.set(userId, updated);
      return cloneProfile(updated);
    },
    async deleteUser(_tx, userId) {
      const existed = state.users.delete(userId);
      state.profiles.delete(userId);
      for (const [id, s] of state.sessions.entries()) {
        if (s.userId === userId) state.sessions.delete(id);
      }
      for (const [k, t] of state.terms.entries()) {
        if (t.userId === userId) state.terms.delete(k);
      }
      for (const [id, b] of state.blocks.entries()) {
        if (b.blockerId === userId || b.blockedId === userId) state.blocks.delete(id);
      }
      for (const [id, v] of state.verifications.entries()) {
        if (v.userId === userId) state.verifications.delete(id);
      }
      return existed;
    },
    async deleteOtpsByEmail(_tx, email) {
      let count = 0;
      for (const [id, row] of state.otps.entries()) {
        if (row.email === email) {
          state.otps.delete(id);
          count += 1;
        }
      }
      return count;
    },
    async listVerificationRequestsByUser(_tx, userId) {
      return [...state.verifications.values()]
        .filter((row) => row.userId === userId)
        .map((row) => ({ ...row, createdAt: cloneDate(row.createdAt) }));
    },
    async listPendingCardPaths(_tx) {
      return [...state.verifications.values()]
        .filter((row) => row.status === "pending" && row.cardFilePath.length > 0)
        .map((row) => row.cardFilePath);
    },
    async countUsers(_tx) {
      const totalUsers = state.users.size;
      const verifiedUserIds = new Set<string>();
      for (const v of state.verifications.values()) {
        if (v.status === "approved") verifiedUserIds.add(v.userId);
      }
      return { totalUsers, verifiedUsers: verifiedUserIds.size };
    },

    async insertTermsAcceptance(_tx, input) {
      const key = `${input.userId}:${input.termsVersion}`;
      if (!state.terms.has(key)) {
        state.terms.set(key, {
          userId: input.userId,
          termsVersion: input.termsVersion,
          acceptedAt: input.acceptedAt,
        });
      }
    },
    async hasTermsAcceptance(_tx, userId, termsVersion) {
      return state.terms.has(`${userId}:${termsVersion}`);
    },

    async insertSession(_tx, input) {
      const row: SessionRecord = {
        id: randomUUID(),
        userId: input.userId,
        tokenHash: input.tokenHash,
        kind: input.kind,
        lastUsedAt: input.lastUsedAt,
        expiresAt: input.expiresAt,
        createdAt: input.createdAt ?? input.lastUsedAt,
      };
      state.sessions.set(row.id, row);
      return cloneSession(row);
    },
    async findSessionByTokenHash(_tx, tokenHash) {
      for (const row of state.sessions.values()) {
        if (row.tokenHash === tokenHash) return cloneSession(row);
      }
      return null;
    },
    async updateSession(_tx, id, patch) {
      const row = state.sessions.get(id);
      if (!row) return null;
      const updated: SessionRecord = { ...row, ...patch };
      state.sessions.set(id, updated);
      return cloneSession(updated);
    },
    async deleteSession(_tx, id) {
      state.sessions.delete(id);
    },
    async deleteSessionsByUserId(_tx, userId) {
      for (const [id, row] of state.sessions.entries()) {
        if (row.userId === userId) state.sessions.delete(id);
      }
    },

    async findLatestOtpForEmail(_tx, email) {
      let latest: OtpChallengeRecord | null = null;
      for (const row of state.otps.values()) {
        if (row.email !== email) continue;
        if (!latest || row.createdAt.getTime() >= latest.createdAt.getTime()) {
          latest = row;
        }
      }
      return latest ? cloneOtp(latest) : null;
    },
    async countOtpsCreatedSince(_tx, email, since) {
      let count = 0;
      for (const row of state.otps.values()) {
        if (row.email === email && row.createdAt.getTime() >= since.getTime()) {
          count += 1;
        }
      }
      return count;
    },
    async invalidateActiveOtps(_tx, email, at) {
      for (const [id, row] of state.otps.entries()) {
        if (
          row.email === email &&
          row.consumedAt === null &&
          row.invalidatedAt === null
        ) {
          state.otps.set(id, { ...row, invalidatedAt: at });
        }
      }
    },
    async insertOtp(_tx, input) {
      const row: OtpChallengeRecord = {
        id: randomUUID(),
        email: input.email,
        codeHash: input.codeHash,
        attempts: 0,
        expiresAt: input.expiresAt,
        consumedAt: null,
        invalidatedAt: null,
        createdAt: input.createdAt,
      };
      state.otps.set(row.id, row);
      return cloneOtp(row);
    },
    async incrementOtpAttempts(_tx, id) {
      const row = state.otps.get(id);
      if (!row) return null;
      const updated: OtpChallengeRecord = { ...row, attempts: row.attempts + 1 };
      state.otps.set(id, updated);
      return cloneOtp(updated);
    },
    async consumeOtpIfValid(_tx, id, at) {
      const row = state.otps.get(id);
      if (
        !row ||
        row.consumedAt !== null ||
        row.invalidatedAt !== null ||
        row.attempts >= 5 ||
        row.expiresAt.getTime() <= at.getTime()
      ) {
        return false;
      }
      state.otps.set(id, { ...row, consumedAt: at });
      return true;
    },
    async deleteExpiredOtps(_tx, before) {
      let deleted = 0;
      for (const [id, row] of state.otps.entries()) {
        if (row.expiresAt.getTime() <= before.getTime()) {
          state.otps.delete(id);
          deleted += 1;
        }
      }
      return deleted;
    },

    async listBlockRelationsForUser(_tx, userId): Promise<BlockRelation[]> {
      const relations: BlockRelation[] = [];
      for (const row of state.blocks.values()) {
        if (row.blockerId === userId || row.blockedId === userId) {
          relations.push({ blockerId: row.blockerId, blockedId: row.blockedId });
        }
      }
      return relations;
    },
    async listBlocksByBlocker(_tx, blockerId) {
      return [...state.blocks.values()]
        .filter((row) => row.blockerId === blockerId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map((row) => ({ ...row }));
    },
    async insertBlock(_tx, input) {
      for (const row of state.blocks.values()) {
        if (
          row.blockerId === input.blockerId &&
          row.blockedId === input.blockedId
        ) {
          return { ...row };
        }
      }
      const row: BlockRecord = {
        id: randomUUID(),
        blockerId: input.blockerId,
        blockedId: input.blockedId,
        createdAt: input.createdAt,
      };
      state.blocks.set(row.id, row);
      return { ...row };
    },
    async deleteBlock(_tx, blockerId, blockedId) {
      let deleted = false;
      for (const [id, row] of state.blocks.entries()) {
        if (row.blockerId === blockerId && row.blockedId === blockedId) {
          state.blocks.delete(id);
          deleted = true;
        }
      }
      return deleted;
    },

    async insertVerificationRequest(_tx, input) {
      const row: VerificationRequestRecord = {
        id: randomUUID(),
        userId: input.userId,
        cardFilePath: input.cardFilePath,
        status: input.status ?? "pending",
        reason: null,
        decidedBy: null,
        decidedAt: null,
        createdAt: input.createdAt ?? new Date(),
      };
      state.verifications.set(row.id, row);
      return { ...row };
    },
    async findLatestVerificationByUserId(_tx, userId) {
      let latest: VerificationRequestRecord | null = null;
      for (const row of state.verifications.values()) {
        if (row.userId !== userId) continue;
        if (!latest || row.createdAt.getTime() >= latest.createdAt.getTime()) {
          latest = row;
        }
      }
      return latest ? { ...latest, createdAt: cloneDate(latest.createdAt) } : null;
    },
    async findVerificationRequestById(_tx, id) {
      const row = state.verifications.get(id);
      return row ? { ...row, createdAt: cloneDate(row.createdAt) } : null;
    },
    async listVerificationRequestsByStatus(_tx, status) {
      return [...state.verifications.values()]
        .filter((row) => row.status === status)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .map((row) => ({ ...row, createdAt: cloneDate(row.createdAt) }));
    },
    async updateVerificationRequest(_tx, id, patch) {
      const row = state.verifications.get(id);
      if (!row) return null;
      const updated: VerificationRequestRecord = { ...row, ...patch };
      state.verifications.set(id, updated);
      return { ...updated, createdAt: cloneDate(updated.createdAt) };
    },

    async findBannedEmailHash(_tx, emailHash) {
      const row = state.bannedEmails.get(emailHash);
      return row ? { ...row } : null;
    },
    async insertBannedEmailHash(_tx, input) {
      if (!state.bannedEmails.has(input.emailHash)) {
        state.bannedEmails.set(input.emailHash, {
          emailHash: input.emailHash,
          reason: input.reason ?? null,
          bannedAt: input.bannedAt,
        });
      }
    },
  };
}
