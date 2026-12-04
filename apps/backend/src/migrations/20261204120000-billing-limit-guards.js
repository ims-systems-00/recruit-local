// prod index for plan-limit guards, must match the schema
module.exports = {
  async up(db) {
    await db.collection("billinglimitguards").createIndex({ tenantId: 1, key: 1 }, { unique: true });
  },

  async down(db) {
    const [exists] = await db.listCollections({ name: "billinglimitguards" }).toArray();
    if (exists) await db.collection("billinglimitguards").drop();
  },
};
