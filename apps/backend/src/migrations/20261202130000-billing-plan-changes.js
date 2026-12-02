/**
 * Index for the plan-change audit trail. Dev builds it via mongoose autoIndex;
 * this covers prod. Must match the schema index (a test checks). Idempotent.
 *
 * `down` refuses while the collection holds data: it records accepted terms.
 */
module.exports = {
  async up(db) {
    await db.collection("billingplanchanges").createIndex({ tenantId: 1, createdAt: -1 });
  },

  async down(db) {
    const count = await db.collection("billingplanchanges").countDocuments({}, { limit: 1 });
    if (count > 0) {
      throw new Error('Refusing to drop "billingplanchanges": it holds data. Export or remove it by hand first.');
    }

    const [exists] = await db.listCollections({ name: "billingplanchanges" }).toArray();
    if (exists) await db.collection("billingplanchanges").drop();
  },
};
