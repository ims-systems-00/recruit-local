// the feature seeder only sets status on insert, so flip the existing row here
module.exports = {
  async up(db) {
    await db.collection("features").updateOne({ key: "ai_assessments" }, { $set: { status: "live" } });
  },

  async down(db) {
    await db.collection("features").updateOne({ key: "ai_assessments" }, { $set: { status: "coming_soon" } });
  },
};
