// prod index for the add-on audit trail, must match the schema
module.exports = {
  async up(db) {
    await db.collection("billingaddonchanges").createIndex({ tenantId: 1, createdAt: -1 });
  },

  // holds accepted terms, so it's never dropped with data in it
  async down(db) {
    const count = await db.collection("billingaddonchanges").countDocuments({}, { limit: 1 });
    if (count > 0) {
      throw new Error('Refusing to drop "billingaddonchanges": it holds data. Export or remove it by hand first.');
    }

    const [exists] = await db.listCollections({ name: "billingaddonchanges" }).toArray();
    if (exists) await db.collection("billingaddonchanges").drop();
  },
};
