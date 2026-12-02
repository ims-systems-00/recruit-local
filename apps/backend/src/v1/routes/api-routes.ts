import express, { Express } from "express";
import authRoutes from "../modules/authentication/auth.route";
import tenantRoutes from "../modules/tenant/tenant.route";
// import commentActivityRoutes from "../modules/comment-activity/comment-activity.route";

import fileMediaRoutes from "../modules/file-media/file-media.route";
import fileStorageRoutes from "../modules/file-storage/file-storage.route";
import notificationRoutes from "../modules/notification/notification.route";

// import invitationRoutes from "../modules/invitation/invitation.route";
// import documentFolderRoutes from "../modules/document-folder/document-folder.route";
import userRoutes from "../modules/user/user.route";
// import taskRoutes from "../modules/task/task.route";

import formBuilderRoutes from "../modules/forms/forms.routes";

import { deserializeUser } from "../../common/middlewares";
import publicRoutes from "./public.route";
// import responseTemplateRoutes from "../modules/response-template/response-template.route";
import jobProfileRoutes from "../modules/job-profile/job-profile.route";
import educationRoutes from "../modules/education/education.route";
import experienceRoutes from "../modules/experience/experience.route";
import certificationRoutes from "../modules/certification/certification.route";
import trainingRoutes from "../modules/training/training.route";
import interestRoutes from "../modules/interest/interest.route";
import skillRoutes from "../modules/skill/skill.route";
import jobRoute from "../modules/job/job.route";
import cvRoutes from "../modules/cv/cv.route";
import applicationRoutes from "../modules/application/application.route";
import kycRoutes from "../modules/kyc/kyc.route";
import eventRoutes from "../modules/event/event.route";
import eventRegistrationRoutes from "../modules/event-registration/event-registration.route";
import favouriteRoutes from "../modules/favourite/favourite.route";
import skillAssessment from "../modules/skill-assessment/skill-assessment.route";
import skillAssessmentResult from "../modules/skill-assessment-result/sar.route";
import statusRoutes from "../modules/status/status.route";
import actionRoutes from "../modules/action/action.route";
import postRoutes from "../modules/post/post.route";
import reactionRoute from "../modules/reaction/reaction.route";
import valueRoutes from "../modules/value/value.route";
import jobTitleRoutes from "../modules/job-title/job-title.route";
import industryRoutes from "../modules/industry/industry.route";
import experienceLevelRoutes from "../modules/experience-level/experience-level.route";
import workModeRoutes from "../modules/work-mode/work-mode.route";
import skillCatalogRoutes from "../modules/skill-catalog/skill-catalog.route";
import userInterestSurveyRoutes from "../modules/user-interest-survey/user-interest-survey.route";
import salaryRoutes from "../modules/salary/salary.route";
import agentRoutes from "../modules/agent/agent.route";
import promptRoutes from "../modules/prompt/prompt.route";
import billingRoutes from "../modules/billing/billing.route";

const router = express.Router();

const getApiRoutes = () => {
  router.use("/auth", authRoutes);
  router.use("/public", publicRoutes);

  router.use(deserializeUser);
  router.use("/job-titles", jobTitleRoutes);
  router.use("/industries", industryRoutes);
  router.use("/experience-levels", experienceLevelRoutes);
  router.use("/work-modes", workModeRoutes);
  router.use("/skill-catalog", skillCatalogRoutes);
  router.use("/tenants", tenantRoutes);
  // router.use("/comment-activities", commentActivityRoutes);
  router.use("/file-medias", fileMediaRoutes);
  router.use("/file-storage", fileStorageRoutes);
  router.use("/notifications", notificationRoutes);
  // router.use("/invitations", invitationRoutes);
  // router.use("/document-folders", documentFolderRoutes);
  router.use("/users", userRoutes);
  // router.use("/tasks", taskRoutes);
  router.use("/forms", formBuilderRoutes);
  // router.use("/response-templates", responseTemplateRoutes);
  router.use("/job-profiles", jobProfileRoutes);
  router.use("/educations", educationRoutes);
  router.use("/experiences", experienceRoutes);
  router.use("/certifications", certificationRoutes);
  router.use("/trainings", trainingRoutes);
  router.use("/interests", interestRoutes);
  router.use("/skills", skillRoutes);
  router.use("/jobs", jobRoute);
  router.use("/cvs", cvRoutes);
  router.use("/applications", applicationRoutes);
  router.use("/kycs", kycRoutes);
  router.use("/events", eventRoutes);
  router.use("/event-registrations", eventRegistrationRoutes);
  router.use("/favourites", favouriteRoutes);
  router.use("/skill-assessments", skillAssessment);
  router.use("/skill-assessment-results", skillAssessmentResult);
  router.use("/statuses", statusRoutes);
  router.use("/actions", actionRoutes);
  router.use("/posts", postRoutes);
  router.use("/reactions", reactionRoute);
  router.use("/values", valueRoutes);
  router.use("/user-interest-surveys", userInterestSurveyRoutes);
  router.use("/salaries", salaryRoutes);
  router.use("/agent", agentRoutes);
  router.use("/prompts", promptRoutes);
  router.use("/billing", billingRoutes);

  return router;
};

export const setupApiRoutes = (app: Express): void => {
  app.use("/api/v1", getApiRoutes());
};
