// prod indexes for monthly allowance usage, must match the schema
module.exports = {
  async up(db) {
    const usage = db.collection("billingusages");
    await usage.createIndex({ key: 1, applicationId: 1 }, { unique: true });
    await usage.createIndex({ tenantId: 1, key: 1, usedAt: 1 });
  },

  async down(db) {
    const [exists] = await db.listCollections({ name: "billingusages" }).toArray();
    if (exists) await db.collection("billingusages").drop();
  },
};
