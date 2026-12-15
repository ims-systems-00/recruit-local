import mongoose from "mongoose";
import dotenv from "dotenv";
dotenv.config();
import { JOBS_STATUS_ENUMS, JOB_SKILL_REQUIREMENT_ENUMS } from "@rl/types";
import { connectDB } from "../.config/database";
import { Job } from "../models";
import { recomputeJobKeywords } from "../v1/modules/job/keyword.service";
import { logger } from "../common/helper/logger";
import { buildJobSkills, buildJobValues, loadCatalogues, profileFor, seniorityOf } from "./job-seed-profiles";

/**
 * Dev-only: give open jobs that predate the skills and values steps a set of
 * catalogue skills and values that fit the job, so job matching has something
 * to compare.
 *
 * Each title is matched against `PROFILES` (first match wins) for its skills,
 * and the profile's family gives its values. Seniority read off the title sets
 * the skill levels and adds leadership values. Only an empty `skills` or
 * `values` is filled — a job an employer already set up keeps what it has — so
 * re-running is safe. Every name is resolved against the live catalogues before
 * anything is written, and a title no profile matches is reported and skipped.
 *
 * Dry run by default; pass --write to save. Run with:
 *   pnpm --filter @rl/backend exec env-cmd -f .env.dev ts-node src/scripts/seed-job-skills-values.ts [--write]
 */

const seedJobSkillsValues = async () => {
  const write = process.argv.includes("--write");

  try {
    await connectDB();
    logger.info(`Connected to ${process.env.NODE_ENV} database${write ? "" : " (dry run, pass --write to save)"}`);

    const { skillId, value } = await loadCatalogues();

    const empty = (field: string) => ({ $or: [{ [field]: { $exists: false } }, { [field]: { $size: 0 } }] });
    const jobs = await Job.find({
      status: JOBS_STATUS_ENUMS.OPEN,
      "deleteMarker.status": { $ne: true },
      $or: [empty("skills"), empty("values")],
    })
      .select("title skills values")
      .sort({ title: 1 })
      .lean();

    const plan: { id: string; title: string; set: Record<string, unknown>; summary: string }[] = [];
    const unmatched: string[] = [];

    // Resolve everything first, so a bad name fails the run before any write.
    for (const job of jobs) {
      const title = job.title ?? "";
      const profile = profileFor(title);
      if (!profile) {
        unmatched.push(title);
        continue;
      }

      const seniority = seniorityOf(title);
      const set: Record<string, unknown> = {};
      const notes: string[] = [];

      if (!job.skills?.length) {
        const skills = buildJobSkills(profile, seniority, skillId);
        set.skills = skills.map(({ skill, level, requirement }) => ({ skill, level, requirement }));
        notes.push(
          `skills: ${skills
            .map(({ name, requirement }) => (requirement === JOB_SKILL_REQUIREMENT_ENUMS.REQUIRED ? `${name}*` : name))
            .join(", ")}`
        );
      }

      if (!job.values?.length) {
        const rows = buildJobValues(profile, seniority, value);
        set.values = rows.map(({ value: id, priority }) => ({ value: id, priority }));
        notes.push(`values: ${rows.map(({ label }) => label).join(", ")}`);
      }

      plan.push({ id: String(job._id), title, set, summary: `${title} (${seniority}) | ${notes.join(" | ")}` });
    }

    for (const { summary } of plan) logger.info(summary);
    logger.info(`${plan.length} of ${jobs.length} open jobs to fill (* = required skill)`);
    if (unmatched.length) logger.warn(`No profile for ${unmatched.length} titles, skipped: ${unmatched.join("; ")}`);

    if (!write) return;

    for (const { id, set } of plan) {
      await Job.updateOne({ _id: id }, { $set: set });
      // Skill names feed a job's match keywords, so recompute them as an edit would.
      await recomputeJobKeywords(id);
    }
    logger.info(`Filled ${plan.length} jobs.`);
  } catch (error) {
    logger.error("Seeding job skills and values failed", error);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
    process.exit();
  }
};

seedJobSkillsValues();
