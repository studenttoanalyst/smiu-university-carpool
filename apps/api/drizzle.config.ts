import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: [
    "../../packages/platform/src/db/schema.ts",
    "./src/modules/identity-access/schema.ts",
    "./src/modules/places/schema.ts",
    "./src/modules/trips/schema.ts",
    "./src/modules/seat-requests/schema.ts",
    "./src/modules/notifications/schema.ts",
    "./src/modules/chat/schema.ts",
    "./src/modules/safety-admin/schema.ts",
  ],
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url:
      process.env.DATABASE_URL ??
      "postgresql://carpool:carpool_dev_password@localhost:5432/smiu_carpool",
  },
});
