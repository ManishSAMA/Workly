// infra/mongo/init-users.js — run once by the mongo container's init hook (DB §12.2).
// Creates a narrow application role plus three users: app, migrate, readonly.
db = db.getSiblingDB("workly");

db.createRole({
  role: "worklyApp",
  privileges: [
    { resource: { db: "workly", collection: "notifications" },            actions: ["find", "insert", "update", "remove"] },
    { resource: { db: "workly", collection: "notification_preferences" }, actions: ["find", "insert", "update", "remove"] },
    { resource: { db: "workly", collection: "voice_extractions" },        actions: ["find", "insert", "update", "remove"] },
    { resource: { db: "workly", collection: "match_events" },             actions: ["find", "insert", "update"] },   // update = anonymise only
    { resource: { db: "workly", collection: "product_events" },           actions: ["find", "insert"] },             // append-only
    { resource: { db: "workly", collection: "daily_metrics" },            actions: ["find", "insert", "update"] },
    { resource: { db: "workly", collection: "api_request_stats" },        actions: ["find", "insert", "update"] }
  ],
  roles: []
});

db.createUser({ user: process.env.MONGO_APP_USER, pwd: process.env.MONGO_APP_PASSWORD,
                roles: [{ role: "worklyApp", db: "workly" }] });
db.createUser({ user: process.env.MONGO_MIGRATE_USER, pwd: process.env.MONGO_MIGRATE_PASSWORD,
                roles: [{ role: "dbOwner", db: "workly" }] });            // collMod, createIndexes, _migrations
db.createUser({ user: process.env.MONGO_READONLY_USER, pwd: process.env.MONGO_READONLY_PASSWORD,
                roles: [{ role: "read", db: "workly" }] });               // analyst; narrow further if needed
// Backups use the built-in "backup" role on the admin database.
