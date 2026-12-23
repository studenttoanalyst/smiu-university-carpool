import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";
import nodemailer, { type Transporter } from "nodemailer";
import {
  BlockBodySchema,
  OtpRequestBodySchema,
  OtpVerifyBodySchema,
  ProfileUpdateBodySchema,
  type AccountStatus,
  type BlockedUser,
  type Gender,
  type OtpRequestBody,
  type OtpVerifyBody,
  type ProfileUpdateBody,
  type VerificationStatus,
} from "@smiu/contract";
import {
  badRequest,
  conflict,
  notFound,
  runUnitOfWork,
  systemClock,
  tooManyRequests,
  unauthorized,
  type Clock,
  type DomainEvent,
  type EventBus,
  type TransactionManager,
  type UnitOfWork,
} from "@smiu/platform";
import {
  InMemoryFileStore,
  validateCardImage,
  type FileStore,
} from "./file-store";
import type {
  BlockRecord,
  BlockRelation,
  IdentityAccessRepository,
  OtpChallengeRecord,
  ProfileRecord,
  SessionRecord,
  UserProfileView,
  UserRecord,
  VerificationRequestRecord,
  VisibilityScope,
  VisibilityTarget,
} from "./types";
import {
  ADMIN_SESSION_TTL_MS,
  MOBILE_SESSION_TTL_MS,
  OTP_MAX_ATTEMPTS,
  OTP_MAX_CODES_PER_HOUR,
  OTP_TTL_MS,
  TERMS_VERSION,
} from "./types";

export function normalizeEmail(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const atIndex = trimmed.lastIndexOf("@");
  if (atIndex === -1) return trimmed;
  let local = trimmed.slice(0, atIndex);
  let domain = trimmed.slice(atIndex + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") {
    const plusIndex = local.indexOf("+");
    if (plusIndex !== -1) local = local.slice(0, plusIndex);
    local = local.replace(/\./g, "");
  }
  return `${local}@${domain}`;
}

export function hashEmail(email: string): string {
  return createHash("sha256").update(normalizeEmail(email)).digest("hex");
}

export function hashOpaqueToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateOpaqueToken(): string {
  // 256 bits of randomness; only the hash is stored server-side (ADR-08).
  return randomBytes(32).toString("base64url");
}

function hashOtpCode(email: string, code: string): string {
  return createHash("sha256").update(`${normalizeEmail(email)}:${code}`).digest("hex");
}

function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

function sameHash(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function hashAdminPassword(password: string, salt = randomBytes(16).toString("hex")): string {
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyHashedAdminPassword(password: string, storedHash: string): boolean {
  if (storedHash.startsWith("scrypt:")) {
    const parts = storedHash.split(":");
    const salt = parts[1];
    const expectedHex = parts[2];
    if (!salt || !expectedHex) return false;
    const actual = scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (actual.length !== expected.length) return false;
    return timingSafeEqual(actual, expected);
  }
  if (storedHash.startsWith("sha256:")) {
    const expectedHex = storedHash.slice("sha256:".length);
    const actual = createHash("sha256").update(password).digest();
    const expected = Buffer.from(expectedHex, "hex");
    if (actual.length !== expected.length) return false;
    return timingSafeEqual(actual, expected);
  }
  return false;
}

export interface SmtpOtpConfig {
  host?: string;
  port?: number;
  secure?: boolean;
  user: string;
  pass: string;
  from: string;
}

export class SmtpOtpSender implements OtpSender {
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor(config: SmtpOtpConfig) {
    this.from = config.from;
    this.transporter = nodemailer.createTransport({
      host: config.host ?? "smtp.gmail.com",
      port: config.port ?? 465,
      secure: config.secure ?? true,
      auth: {
        user: config.user,
        pass: config.pass,
      },
    });
  }

  async send(email: string, code: string): Promise<void> {
    await this.transporter.sendMail({
      from: this.from,
      to: email,
      subject: "Your Humraah verification code",
      text: `Your SMIU University Carpool (Humraah) verification code is ${code}. It expires in 5 minutes.`,
    });
  }
}

export interface OtpSender {
  send(email: string, code: string): Promise<void>;
}

export class ConsoleOtpSender implements OtpSender {
  async send(email: string, code: string): Promise<void> {
    console.info(`[otp] ${email}: ${code}`);
  }
}

export class FakeOtpSender implements OtpSender {
  private readonly sent = new Map<string, string[]>();
  public sends = 0;

  async send(email: string, code: string): Promise<void> {
    this.sends += 1;
    const list = this.sent.get(email) ?? [];
    list.push(code);
    this.sent.set(email, list);
  }

  lastCode(email: string): string | undefined {
    const list = this.sent.get(normalizeEmail(email));
    return list?.[list.length - 1];
  }

  codesFor(email: string): string[] {
    return [...(this.sent.get(normalizeEmail(email)) ?? [])];
  }

  clear(): void {
    this.sent.clear();
    this.sends = 0;
  }
}

/**
 * Compute the central visibility policy once per request (ADR-03).
 * Returns plain data so every module can apply the same filters.
 */
export function visibilityScope(
  viewer: UserRecord,
  profile: ProfileRecord,
  blockRelations: ReadonlyArray<BlockRelation>,
): VisibilityScope {
  const blocked = new Set<string>();
  for (const relation of blockRelations) {
    if (relation.blockerId === viewer.id) {
      blocked.add(relation.blockedId);
    } else if (relation.blockedId === viewer.id) {
      blocked.add(relation.blockerId);
    }
  }
  return {
    viewerId: viewer.id,
    viewerAccountStatus: viewer.accountStatus,
    blockedUserIds: [...blocked].sort(),
    womenOnlyAllowed: profile.gender === "female",
  };
}

export function canSee(scope: VisibilityScope, target: VisibilityTarget): boolean {
  if (scope.viewerAccountStatus !== "active") return false;
  if (target.ownerId === scope.viewerId) return true;
  if (target.ownerAccountStatus && target.ownerAccountStatus !== "active") {
    return false;
  }
  if (target.status && target.status !== "active") return false;
  if (scope.blockedUserIds.includes(target.ownerId)) return false;
  if (target.womenOnly && !scope.womenOnlyAllowed) return false;
  return true;
}

export function canRequest(
  scope: VisibilityScope,
  target: VisibilityTarget,
): boolean {
  if (target.ownerId === scope.viewerId) return false;
  if (target.status && target.status !== "active") return false;
  return canSee(scope, target);
}

export function canChat(scope: VisibilityScope, target: VisibilityTarget): boolean {
  if (target.ownerId === scope.viewerId) return false;
  return canSee(scope, target);
}

/**
 * Hidden resources throw the same NOT_FOUND error as missing IDs (ADR-03).
 */
export function assertCanSee(
  scope: VisibilityScope,
  target: VisibilityTarget,
  message = "Resource not found.",
): void {
  if (!canSee(scope, target)) throw notFound(message);
}

export function assertCanRequest(
  scope: VisibilityScope,
  target: VisibilityTarget,
  message = "Resource not found.",
): void {
  if (!canRequest(scope, target)) throw notFound(message);
}

export function assertCanChat(
  scope: VisibilityScope,
  target: VisibilityTarget,
  message = "Resource not found.",
): void {
  if (!canChat(scope, target)) throw notFound(message);
}

function mapVerificationStatus(
  verification: VerificationRequestRecord | null,
): VerificationStatus {
  if (!verification) return "unverified";
  switch (verification.status) {
    case "approved":
      return "verified";
    case "pending":
      return "pending";
    case "rejected":
      return "rejected";
    case "revoked":
      return "revoked";
  }
}

function toProfileView(
  user: UserRecord,
  profile: ProfileRecord,
  verification: VerificationRequestRecord | null,
  termsAccepted: boolean,
): UserProfileView {
  const view: UserProfileView = {
    id: user.id,
    fullName: profile.fullName,
    gender: profile.gender,
    verificationStatus: mapVerificationStatus(verification),
    accountStatus: user.accountStatus,
    termsAccepted,
    adultConfirmed: profile.adultConfirmed,
  };
  if (profile.department !== null) view.department = profile.department;
  if (profile.semester !== null) view.semester = profile.semester;
  return view;
}

export interface AdminCredentials {
  email: string;
  password?: string;
  passwordHash?: string;
}

export interface IdentityAccessServiceDeps<Tx> {
  repo: IdentityAccessRepository<Tx>;
  transactionManager: TransactionManager<Tx>;
  eventBus: EventBus;
  clock?: Clock;
  otpSender?: OtpSender;
  fileStore?: FileStore;
  adminCredentials?: AdminCredentials;
  onPostCommitError?: (error: unknown, event: DomainEvent) => void;
}

export interface SessionValidationResult {
  user: UserProfileView;
  session: SessionRecord;
}

export class IdentityAccessService<Tx = unknown> {
  private readonly repo: IdentityAccessRepository<Tx>;
  private readonly deps: IdentityAccessServiceDeps<Tx>;
  private readonly clock: Clock;
  private readonly otpSender: OtpSender;
  private readonly fileStore: FileStore;
  private readonly adminEmail: string;
  private readonly adminPasswordHash: string;

  constructor(deps: IdentityAccessServiceDeps<Tx>) {
    this.deps = deps;
    this.repo = deps.repo;
    this.clock = deps.clock ?? systemClock;
    this.otpSender = deps.otpSender ?? new ConsoleOtpSender();
    this.fileStore = deps.fileStore ?? new InMemoryFileStore();
    const creds = deps.adminCredentials ?? {
      email: process.env.ADMIN_EMAIL ?? "admin@smiu.local",
      ...(process.env.ADMIN_PASSWORD_HASH
        ? { passwordHash: process.env.ADMIN_PASSWORD_HASH }
        : { password: process.env.ADMIN_PASSWORD ?? "admin" }),
    };
    this.adminEmail = normalizeEmail(creds.email);
    this.adminPasswordHash =
      creds.passwordHash ?? hashAdminPassword(creds.password ?? "admin");
  }

  private async loadProfile(
    tx: Tx,
    user: UserRecord,
    createIfMissing: boolean,
  ): Promise<ProfileRecord | null> {
    const existing = await this.repo.findProfileByUserId(tx, user.id);
    if (existing) return existing;
    if (!createIfMissing) return null;
    return this.repo.insertProfile(tx, { userId: user.id });
  }

  private async buildProfileView(
    tx: Tx,
    user: UserRecord,
    createProfileIfMissing: boolean,
  ): Promise<UserProfileView | null> {
    const profile = await this.loadProfile(tx, user, createProfileIfMissing);
    if (!profile) return null;
    const [verification, termsAccepted] = await Promise.all([
      this.repo.findLatestVerificationByUserId(tx, user.id),
      this.repo.hasTermsAcceptance(tx, user.id, TERMS_VERSION),
    ]);
    return toProfileView(user, profile, verification, termsAccepted);
  }

  async requestOtp(input: OtpRequestBody): Promise<{ accepted: true }> {
    const parsed = OtpRequestBodySchema.parse(input);
    const email = normalizeEmail(parsed.email);
    let code = "";

    await runUnitOfWork(this.deps, async (uow) => {
      const now = this.clock.now();
      const since = new Date(now.getTime() - 60 * 60 * 1000);
      const count = await this.repo.countOtpsCreatedSince(uow.tx, email, since);
      if (count >= OTP_MAX_CODES_PER_HOUR) {
        throw tooManyRequests("Too many OTP requests. Try again later.");
      }
      // A new code cancels all older active challenges for this email.
      await this.repo.invalidateActiveOtps(uow.tx, email, now);
      code = generateOtpCode();
      await this.repo.insertOtp(uow.tx, {
        email,
        codeHash: hashOtpCode(email, code),
        expiresAt: new Date(now.getTime() + OTP_TTL_MS),
        createdAt: now,
      });
    });

    // External delivery happens after commit and never reveals account existence.
    await this.otpSender.send(email, code);
    return { accepted: true };
  }

  async verifyOtp(input: OtpVerifyBody): Promise<{ token: string; user: UserProfileView }> {
    const parsed = OtpVerifyBodySchema.parse(input);
    const email = normalizeEmail(parsed.email);

    type VerifyOutcome =
      | { ok: false }
      | { ok: true; token: string; user: UserProfileView };

    const outcome = await runUnitOfWork(this.deps, async (uow): Promise<VerifyOutcome> => {
      const tx = uow.tx;
      const now = this.clock.now();

      const banned = await this.repo.findBannedEmailHash(tx, hashEmail(email));
      if (banned) return { ok: false };

      const challenge = await this.repo.findLatestOtpForEmail(tx, email);
      if (!challenge) return { ok: false };
      if (
        challenge.consumedAt !== null ||
        challenge.invalidatedAt !== null ||
        challenge.expiresAt.getTime() <= now.getTime() ||
        challenge.attempts >= OTP_MAX_ATTEMPTS
      ) {
        return { ok: false };
      }

      const expectedHash = hashOtpCode(email, parsed.code);
      if (!sameHash(expectedHash, challenge.codeHash)) {
        await this.repo.incrementOtpAttempts(tx, challenge.id);
        return { ok: false };
      }

      let user = await this.repo.findUserByEmail(tx, email);
      if (user && user.accountStatus !== "active") {
        return { ok: false };
      }

      const consumed = await this.repo.consumeOtpIfValid(tx, challenge.id, now);
      if (!consumed) return { ok: false };

      if (!user) {
        user = await this.repo.insertUser(tx, {
          email,
          accountStatus: "active",
          lastActiveAt: now,
          createdAt: now,
        });
        await this.repo.insertProfile(tx, { userId: user.id });
      } else {
        const updated = await this.repo.updateUser(tx, user.id, {
          lastActiveAt: now,
          updatedAt: now,
        });
        if (updated) user = updated;
      }

      const token = generateOpaqueToken();
      await this.repo.insertSession(tx, {
        userId: user.id,
        tokenHash: hashOpaqueToken(token),
        kind: "mobile",
        lastUsedAt: now,
        expiresAt: new Date(now.getTime() + MOBILE_SESSION_TTL_MS),
        createdAt: now,
      });

      const profileView = await this.buildProfileView(tx, user, true);
      if (!profileView) return { ok: false };
      return { ok: true, token, user: profileView };
    });

    if (!outcome.ok) {
      throw badRequest("Invalid or expired code.");
    }
    return { token: outcome.token, user: outcome.user };
  }

  async validateSession(rawToken: string | null | undefined): Promise<SessionValidationResult> {
    if (!rawToken || rawToken.trim().length === 0) {
      throw unauthorized("Invalid or expired session.");
    }
    const tokenHash = hashOpaqueToken(rawToken);

    const result = await runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const now = this.clock.now();
      const session = await this.repo.findSessionByTokenHash(tx, tokenHash);
      if (!session) return null;
      if (session.expiresAt.getTime() <= now.getTime()) {
        await this.repo.deleteSession(tx, session.id);
        return null;
      }

      const user = await this.repo.findUserById(tx, session.userId);
      if (!user || user.accountStatus !== "active") {
        await this.repo.deleteSession(tx, session.id);
        return null;
      }

      const lifetime =
        session.kind === "admin" ? ADMIN_SESSION_TTL_MS : MOBILE_SESSION_TTL_MS;
      const updatedSession =
        (await this.repo.updateSession(tx, session.id, {
          lastUsedAt: now,
          expiresAt: new Date(now.getTime() + lifetime),
        })) ?? session;
      await this.repo.updateUser(tx, user.id, {
        lastActiveAt: now,
        updatedAt: now,
      });

      const userView = await this.buildProfileView(tx, user, true);
      if (!userView) return null;
      return { user: userView, session: updatedSession };
    });

    if (!result) throw unauthorized("Invalid or expired session.");
    return result;
  }

  async logout(rawToken: string | null | undefined): Promise<void> {
    if (!rawToken || rawToken.trim().length === 0) {
      throw unauthorized("Invalid or expired session.");
    }
    const tokenHash = hashOpaqueToken(rawToken);
    const found = await runUnitOfWork(this.deps, async (uow) => {
      const session = await this.repo.findSessionByTokenHash(uow.tx, tokenHash);
      if (!session) return false;
      await this.repo.deleteSession(uow.tx, session.id);
      return true;
    });
    if (!found) throw unauthorized("Invalid or expired session.");
  }

  async getProfile(userId: string): Promise<UserProfileView> {
    const userView = await runUnitOfWork(this.deps, async (uow) => {
      const user = await this.repo.findUserById(uow.tx, userId);
      if (!user) return null;
      return this.buildProfileView(uow.tx, user, true);
    });
    if (!userView) throw notFound("Profile not found.");
    return userView;
  }

  /** Same as getProfile but takes an existing transaction. */
  async getUserProfileInTx(tx: Tx, userId: string): Promise<UserProfileView | null> {
    const user = await this.repo.findUserById(tx, userId);
    if (!user) return null;
    return this.buildProfileView(tx, user, false);
  }

  async updateProfile(
    userId: string,
    input: ProfileUpdateBody,
  ): Promise<UserProfileView> {
    const parsed = ProfileUpdateBodySchema.parse(input);
    const view = await runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const now = this.clock.now();
      const user = await this.repo.findUserById(tx, userId);
      if (!user) throw notFound("Profile not found.");
      const existingProfile = await this.loadProfile(tx, user, true);
      if (!existingProfile) throw notFound("Profile not found.");

      if (
        parsed.gender !== undefined &&
        existingProfile.gender !== "not_specified" &&
        parsed.gender !== existingProfile.gender
      ) {
        throw conflict("Gender cannot be changed after initial setup.");
      }

      if (parsed.confirmAdult === false) {
        throw badRequest("You must confirm that you are 18 years or older.");
      }
      if (
        parsed.acceptTerms === true &&
        parsed.confirmAdult !== true &&
        !existingProfile.adultConfirmed
      ) {
        throw badRequest(
          "You must confirm you are 18+ when accepting the Terms of Service.",
        );
      }

      await this.repo.updateProfile(tx, userId, {
        ...(parsed.fullName !== undefined ? { fullName: parsed.fullName } : {}),
        ...(parsed.gender !== undefined ? { gender: parsed.gender } : {}),
        ...(parsed.department !== undefined
          ? { department: parsed.department }
          : {}),
        ...(parsed.semester !== undefined ? { semester: parsed.semester } : {}),
        ...(parsed.confirmAdult === true ? { adultConfirmed: true } : {}),
        updatedAt: now,
      });
      await this.repo.updateUser(tx, userId, { lastActiveAt: now, updatedAt: now });
      if (parsed.acceptTerms === true) {
        await this.repo.insertTermsAcceptance(tx, {
          userId,
          termsVersion: TERMS_VERSION,
          acceptedAt: now,
        });
      }
      const updated = await this.buildProfileView(tx, user, true);
      if (!updated) throw notFound("Profile not found.");
      return updated;
    });
    return view;
  }

  async deleteAccount(userId: string): Promise<void> {
    const cardPaths = await runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const user = await this.repo.findUserById(tx, userId);
      if (!user) throw notFound("User not found.");
      const verifications = await this.repo.listVerificationRequestsByUser(
        tx,
        userId,
      );
      const paths = verifications
        .map((v) => v.cardFilePath)
        .filter((p) => p.length > 0);
      uow.publish({ type: "AccountDeleted", payload: { userId } });
      await this.repo.deleteSessionsByUserId(tx, userId);
      await this.repo.deleteOtpsByEmail(tx, user.email);
      await this.repo.deleteUser(tx, userId);
      return paths;
    });

    for (const path of cardPaths) {
      await this.fileStore.delete(path);
    }
  }

  async listBlockedUsers(blockerId: string): Promise<BlockedUser[]> {
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const blocks = await this.repo.listBlocksByBlocker(tx, blockerId);
      const result: BlockedUser[] = [];
      for (const b of blocks) {
        const profile = await this.repo.findProfileByUserId(tx, b.blockedId);
        result.push({
          userId: b.blockedId,
          fullName: profile?.fullName || "SMIU Student",
          createdAt: b.createdAt.toISOString(),
        });
      }
      return result;
    });
  }

  async unblockUser(blockerId: string, targetUserId: string): Promise<void> {
    const parsed = BlockBodySchema.parse({ targetUserId });
    await runUnitOfWork(this.deps, async (uow) => {
      const deleted = await this.repo.deleteBlock(
        uow.tx,
        blockerId,
        parsed.targetUserId,
      );
      if (!deleted) throw notFound("Blocked user not found.");
    });
  }

  async blockUser(blockerId: string, targetUserId: string): Promise<BlockRecord> {
    const parsed = BlockBodySchema.parse({ targetUserId });
    if (parsed.targetUserId === blockerId) {
      throw badRequest("You cannot block yourself.");
    }
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const target = await this.repo.findUserById(tx, parsed.targetUserId);
      if (!target) throw notFound("User not found.");
      const record = await this.repo.insertBlock(tx, {
        blockerId,
        blockedId: parsed.targetUserId,
        createdAt: this.clock.now(),
      });
      uow.publish({
        type: "UserBlocked",
        payload: {
          blockId: record.id,
          blockerId,
          blockedId: parsed.targetUserId,
        },
      });
      return record;
    });
  }

  async visibilityScope(tx: Tx, viewerId: string): Promise<VisibilityScope> {
    const viewer = await this.repo.findUserById(tx, viewerId);
    if (!viewer) throw notFound("User not found.");
    const profile =
      (await this.repo.findProfileByUserId(tx, viewerId)) ??
      (await this.repo.insertProfile(tx, { userId: viewerId }));
    const relations = await this.repo.listBlockRelationsForUser(tx, viewerId);
    return visibilityScope(viewer, profile, relations);
  }

  /** Convenience wrapper that opens its own unit of work. */
  async getVisibilityScope(viewerId: string): Promise<VisibilityScope> {
    return runUnitOfWork(this.deps, (uow) => this.visibilityScope(uow.tx, viewerId));
  }

  canSee(scope: VisibilityScope, target: VisibilityTarget): boolean {
    return canSee(scope, target);
  }

  canRequest(scope: VisibilityScope, target: VisibilityTarget): boolean {
    return canRequest(scope, target);
  }

  canChat(scope: VisibilityScope, target: VisibilityTarget): boolean {
    return canChat(scope, target);
  }

  async suspend(targetUserId: string, reason?: string): Promise<UserProfileView> {
    return runUnitOfWork(this.deps, async (uow) => {
      const { profile, event } = await this.moderateAccountInTx(
        uow.tx,
        targetUserId,
        "suspend",
        reason,
      );
      uow.publish(event);
      return profile;
    });
  }

  async ban(targetUserId: string, reason?: string): Promise<UserProfileView> {
    return runUnitOfWork(this.deps, async (uow) => {
      const { profile, event } = await this.moderateAccountInTx(
        uow.tx,
        targetUserId,
        "ban",
        reason,
      );
      uow.publish(event);
      return profile;
    });
  }

  async reinstate(targetUserId: string): Promise<UserProfileView> {
    return runUnitOfWork(this.deps, async (uow) => {
      const { profile, event } = await this.moderateAccountInTx(
        uow.tx,
        targetUserId,
        "reinstate",
      );
      uow.publish(event);
      return profile;
    });
  }

  /**
   * Apply a moderation status change inside an existing transaction and
   * return the event for the caller to publish (keeps moderation atomic).
   */
  async moderateAccountInTx(
    tx: Tx,
    targetUserId: string,
    action: "suspend" | "ban" | "reinstate",
    reason?: string,
  ): Promise<{ profile: UserProfileView; event: DomainEvent }> {
    const user = await this.repo.findUserById(tx, targetUserId);
    if (!user) throw notFound("User not found.");
    const now = this.clock.now();

    let nextStatus: AccountStatus;
    let eventType: "AccountSuspended" | "AccountBanned" | "AccountReinstated";
    if (action === "suspend") {
      nextStatus = "suspended";
      eventType = "AccountSuspended";
    } else if (action === "ban") {
      nextStatus = "banned";
      eventType = "AccountBanned";
    } else {
      nextStatus = "active";
      eventType = "AccountReinstated";
    }

    await this.repo.updateUser(tx, targetUserId, {
      accountStatus: nextStatus,
      updatedAt: now,
    });
    if (action === "suspend" || action === "ban") {
      await this.repo.deleteSessionsByUserId(tx, targetUserId);
    }
    if (action === "ban") {
      await this.repo.insertBannedEmailHash(tx, {
        emailHash: hashEmail(user.email),
        reason: reason ?? null,
        bannedAt: now,
      });
    }

    const updated: UserRecord = {
      ...user,
      accountStatus: nextStatus,
      updatedAt: now,
    };
    const profile = await this.buildProfileView(tx, updated, true);
    if (!profile) throw notFound("User not found.");
    return {
      profile,
      event: { type: eventType, payload: { userId: targetUserId } },
    };
  }

  async submitCard(
    userId: string,
    cardFilePath: string,
  ): Promise<VerificationRequestRecord> {
    if (!cardFilePath) throw badRequest("Card file path is required.");
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const user = await this.repo.findUserById(tx, userId);
      if (!user) throw notFound("User not found.");
      const pending = await this.repo.findLatestVerificationByUserId(tx, userId);
      if (pending && pending.status === "pending") {
        throw conflict("A verification request is already pending.");
      }
      return this.repo.insertVerificationRequest(tx, {
        userId,
        cardFilePath,
        createdAt: this.clock.now(),
      });
    });
  }

  async submitCardUpload(
    userId: string,
    upload: { bytes: Buffer; contentType: string },
  ): Promise<VerificationRequestRecord> {
    try {
      validateCardImage(upload);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "";
      if (reason === "UNSUPPORTED_CARD_TYPE") {
        throw badRequest("Unsupported card image type. Use JPEG or PNG.");
      }
      if (reason === "CARD_IMAGE_TOO_LARGE") {
        throw badRequest("Card image must be 5 MB or smaller.");
      }
      throw badRequest("Card image is required.");
    }
    const path = await this.fileStore.save(upload);
    try {
      return await this.submitCard(userId, path);
    } catch (error) {
      await this.fileStore.delete(path);
      throw error;
    }
  }

  async listPendingVerificationRequestsInTx(
    tx: Tx,
  ): Promise<Array<{ verification: VerificationRequestRecord; fullName: string }>> {
    const requests = await this.repo.listVerificationRequestsByStatus(
      tx,
      "pending",
    );
    const result: Array<{
      verification: VerificationRequestRecord;
      fullName: string;
    }> = [];
    for (const verification of requests) {
      const user = await this.repo.findUserById(tx, verification.userId);
      if (!user) continue;
      const profile = await this.repo.findProfileByUserId(tx, verification.userId);
      result.push({ verification, fullName: profile?.fullName ?? "" });
    }
    return result;
  }

  async getVerificationRequestByIdInTx(
    tx: Tx,
    id: string,
  ): Promise<VerificationRequestRecord | null> {
    return this.repo.findVerificationRequestById(tx, id);
  }

  async decideVerificationInTx(
    tx: Tx,
    input: {
      verificationId: string;
      decision: "approved" | "rejected";
      reason?: string;
      adminId: string;
      now?: Date;
    },
  ): Promise<VerificationRequestRecord> {
    const existing = await this.repo.findVerificationRequestById(
      tx,
      input.verificationId,
    );
    if (!existing) throw notFound("Verification request not found.");
    if (existing.status !== "pending") {
      throw conflict("Verification request already decided.");
    }
    const now = input.now ?? this.clock.now();
    const updated = await this.repo.updateVerificationRequest(
      tx,
      input.verificationId,
      {
        status: input.decision,
        reason: input.reason ?? null,
        decidedBy: input.adminId,
        decidedAt: now,
      },
    );
    if (!updated) throw notFound("Verification request not found.");
    return updated;
  }

  async adminLogin(input: {
    email: string;
    password: string;
  }): Promise<{ token: string; user: UserProfileView }> {
    const email = normalizeEmail(input.email);
    const emailMatch = sameHash(
      createHash("sha256").update(email).digest("hex"),
      createHash("sha256").update(this.adminEmail).digest("hex"),
    );
    const passwordMatch = verifyHashedAdminPassword(
      input.password,
      this.adminPasswordHash,
    );
    if (!emailMatch || !passwordMatch) {
      throw unauthorized("Invalid admin credentials.");
    }
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const now = this.clock.now();
      let user = await this.repo.findUserByEmail(tx, email);
      if (!user) {
        user = await this.repo.insertUser(tx, {
          email,
          accountStatus: "active",
          lastActiveAt: now,
          createdAt: now,
        });
        await this.repo.insertProfile(tx, { userId: user.id });
      } else if (user.accountStatus !== "active") {
        throw unauthorized("Invalid admin credentials.");
      }
      const token = generateOpaqueToken();
      await this.repo.insertSession(tx, {
        userId: user.id,
        tokenHash: hashOpaqueToken(token),
        kind: "admin",
        lastUsedAt: now,
        expiresAt: new Date(now.getTime() + ADMIN_SESSION_TTL_MS),
        createdAt: now,
      });
      const userView = await this.buildProfileView(tx, user, true);
      if (!userView) throw notFound("Profile not found.");
      return { token, user: userView };
    });
  }

  /** Scheduled cleanup: remove challenges past their expiry. */
  async removeExpiredOtps(now: Date = this.clock.now()): Promise<number> {
    return runUnitOfWork(this.deps, (uow) =>
      this.repo.deleteExpiredOtps(uow.tx, now),
    );
  }

  /** Scheduled cleanup: delete card images with no pending verification request. */
  async sweepLeftoverCardImages(): Promise<number> {
    const pendingPaths = await runUnitOfWork(this.deps, (uow) =>
      this.repo.listPendingCardPaths(uow.tx),
    );
    const activeSet = new Set(pendingPaths);
    const allFiles = await this.fileStore.listAllPaths();
    let removed = 0;
    for (const filePath of allFiles) {
      if (!activeSet.has(filePath)) {
        await this.fileStore.delete(filePath);
        removed += 1;
      }
    }
    return removed;
  }

  async countUsersInTx(
    tx: Tx,
  ): Promise<{ totalUsers: number; verifiedUsers: number }> {
    return this.repo.countUsers(tx);
  }
}

export type { ProfileUpdateBody };
export type IdentityGender = Gender;
