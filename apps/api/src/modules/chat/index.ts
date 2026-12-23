/**
 * Public entry point for the chat module (ADR-02).
 * Other modules may import this file only.
 */
export const CHAT_MODULE = "chat" as const;

export * from "./repository";
export * from "./drizzle-repository";
export * from "./service";
