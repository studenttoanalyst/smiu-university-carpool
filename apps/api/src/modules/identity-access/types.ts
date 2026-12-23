import type { AccountStatus, Gender, VerificationStatus } from "@smiu/contract";

export const TERMS_VERSION = "1.0" as const;
export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_MAX_CODES_PER_HOUR = 3;
export const MOBILE_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000;

export interface UserRecord {
  id: string;
  email: string;
  accountStatus: AccountStatus;
  lastActiveAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProfileRecord {
  id: string;
  userId: string;
  fullName: string;
  gender: Gender;
  department: string | null;
  semester: string | null;
  adultConfirmed: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  kind: "mobile" | "admin";
  lastUsedAt: Date;
  expiresAt: Date;
  createdAt: Date;
}

export interface OtpChallengeRecord {
  id: string;
  email: string;
  codeHash: string;
  attempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
  invalidatedAt: Date | null;
  createdAt: Date;
}

export interface TermsAcceptanceRecord {
  id: string;
  userId: string;
  termsVersion: string;
  acceptedAt: Date;
}

export interface VerificationRequestRecord {
  id: string;
  userId: string;
  cardFilePath: string;
  status: "pending" | "approved" | "rejected" | "revoked";
  reason: string | null;
  decidedBy: string | null;
  decidedAt: Date | null;
  createdAt: Date;
}

export interface BlockRecord {
  id: string;
  blockerId: string;
  blockedId: string;
  createdAt: Date;
}

export interface BlockRelation {
  blockerId: string;
  blockedId: string;
}

export interface BannedEmailHashRecord {
  emailHash: string;
  reason: string | null;
  bannedAt: Date;
}

/**
 * Public profile projection returned to other modules and the API.
 * Matches the contract's UserProfile shape.
 */
export interface UserProfileView {
  id: string;
  fullName: string;
  gender: Gender;
  department?: string;
  semester?: string;
  verificationStatus: VerificationStatus;
  accountStatus: AccountStatus;
  termsAccepted?: boolean;
  adultConfirmed?: boolean;
}

export interface VisibilityScope {
  viewerId: string;
  viewerAccountStatus: AccountStatus;
  /** User IDs blocked in either direction relative to the viewer. */
  blockedUserIds: string[];
  /** True when the viewer may see women-only content. */
  womenOnlyAllowed: boolean;
}

export interface VisibilityTarget {
  ownerId: string;
  ownerAccountStatus?: AccountStatus;
  status?: "active" | "paused" | "removed";
  womenOnly?: boolean;
}

/**
 * Storage port for Identity & Access. Methods receive the active transaction
 * so all writes in a request share one unit of work (ADR-09).
 */
export interface IdentityAccessRepository<Tx = unknown> {
  findUserById(tx: Tx, id: string): Promise<UserRecord | null>;
  findUserByEmail(tx: Tx, email: string): Promise<UserRecord | null>;
  insertUser(
    tx: Tx,
    input: {
      email: string;
      accountStatus?: AccountStatus;
      lastActiveAt?: Date | null;
      createdAt?: Date;
    },
  ): Promise<UserRecord>;
  updateUser(
    tx: Tx,
    id: string,
    patch: Partial<Pick<UserRecord, "accountStatus" | "lastActiveAt" | "updatedAt">>,
  ): Promise<UserRecord | null>;

  findProfileByUserId(tx: Tx, userId: string): Promise<ProfileRecord | null>;
  insertProfile(
    tx: Tx,
    input: {
      userId: string;
      fullName?: string;
      gender?: Gender;
      department?: string | null;
      semester?: string | null;
      adultConfirmed?: boolean;
      createdAt?: Date;
    },
  ): Promise<ProfileRecord>;
  updateProfile(
    tx: Tx,
    userId: string,
    patch: Partial<
      Pick<
        ProfileRecord,
        "fullName" | "gender" | "department" | "semester" | "adultConfirmed" | "updatedAt"
      >
    >,
  ): Promise<ProfileRecord | null>;
  deleteUser(tx: Tx, userId: string): Promise<boolean>;
  deleteOtpsByEmail(tx: Tx, email: string): Promise<number>;
  listVerificationRequestsByUser(
    tx: Tx,
    userId: string,
  ): Promise<VerificationRequestRecord[]>;
  listPendingCardPaths(tx: Tx): Promise<string[]>;
  countUsers(tx: Tx): Promise<{ totalUsers: number; verifiedUsers: number }>;

  insertTermsAcceptance(
    tx: Tx,
    input: { userId: string; termsVersion: string; acceptedAt: Date },
  ): Promise<void>;
  hasTermsAcceptance(
    tx: Tx,
    userId: string,
    termsVersion: string,
  ): Promise<boolean>;

  insertSession(
    tx: Tx,
    input: {
      userId: string;
      tokenHash: string;
      kind: "mobile" | "admin";
      lastUsedAt: Date;
      expiresAt: Date;
      createdAt?: Date;
    },
  ): Promise<SessionRecord>;
  findSessionByTokenHash(tx: Tx, tokenHash: string): Promise<SessionRecord | null>;
  updateSession(
    tx: Tx,
    id: string,
    patch: Partial<Pick<SessionRecord, "lastUsedAt" | "expiresAt">>,
  ): Promise<SessionRecord | null>;
  deleteSession(tx: Tx, id: string): Promise<void>;
  deleteSessionsByUserId(tx: Tx, userId: string): Promise<void>;

  findLatestOtpForEmail(tx: Tx, email: string): Promise<OtpChallengeRecord | null>;
  countOtpsCreatedSince(tx: Tx, email: string, since: Date): Promise<number>;
  invalidateActiveOtps(tx: Tx, email: string, at: Date): Promise<void>;
  insertOtp(
    tx: Tx,
    input: {
      email: string;
      codeHash: string;
      expiresAt: Date;
      createdAt: Date;
    },
  ): Promise<OtpChallengeRecord>;
  incrementOtpAttempts(tx: Tx, id: string): Promise<OtpChallengeRecord | null>;
  consumeOtpIfValid(tx: Tx, id: string, at: Date): Promise<boolean>;
  deleteExpiredOtps(tx: Tx, before: Date): Promise<number>;

  listBlockRelationsForUser(tx: Tx, userId: string): Promise<BlockRelation[]>;
  listBlocksByBlocker(tx: Tx, blockerId: string): Promise<BlockRecord[]>;
  insertBlock(
    tx: Tx,
    input: { blockerId: string; blockedId: string; createdAt: Date },
  ): Promise<BlockRecord>;
  deleteBlock(tx: Tx, blockerId: string, blockedId: string): Promise<boolean>;

  insertVerificationRequest(
    tx: Tx,
    input: {
      userId: string;
      cardFilePath: string;
      status?: "pending" | "approved" | "rejected" | "revoked";
      createdAt?: Date;
    },
  ): Promise<VerificationRequestRecord>;
  findLatestVerificationByUserId(
    tx: Tx,
    userId: string,
  ): Promise<VerificationRequestRecord | null>;
  findVerificationRequestById(
    tx: Tx,
    id: string,
  ): Promise<VerificationRequestRecord | null>;
  listVerificationRequestsByStatus(
    tx: Tx,
    status: "pending" | "approved" | "rejected" | "revoked",
  ): Promise<VerificationRequestRecord[]>;
  updateVerificationRequest(
    tx: Tx,
    id: string,
    patch: Partial<
      Pick<
        VerificationRequestRecord,
        "status" | "reason" | "decidedBy" | "decidedAt"
      >
    >,
  ): Promise<VerificationRequestRecord | null>;

  findBannedEmailHash(
    tx: Tx,
    emailHash: string,
  ): Promise<BannedEmailHashRecord | null>;
  insertBannedEmailHash(
    tx: Tx,
    input: { emailHash: string; reason?: string | null; bannedAt: Date },
  ): Promise<void>;
}
