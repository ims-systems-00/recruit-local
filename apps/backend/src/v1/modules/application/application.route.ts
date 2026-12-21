import express from "express";

import {
  list,
  get,
  files,
  create,
  update,
  softRemove,
  hardRemove,
  restore,
  statusUpdate,
  moveItemOnBoard,
  overview,
  assess,
  assessWaiting,
} from "./application.controller";
import { handleController } from "../../../common/helper";
import { validate, validateQuery } from "../../../common/middlewares";
import {
  createBodySchema,
  updateBodySchema,
  idParamsSchema,
  statusUpdateBodySchema,
  moveBoardItemBodySchema,
  listQuerySchema,
  overviewQuerySchema,
  assessWaitingBodySchema,
} from "./application.validation";

const router = express.Router();
const validateBody = validate("body");
const validateParams = validate("params");

router.post(
  "/board/move/:id",
  validateParams(idParamsSchema),
  validateBody(moveBoardItemBodySchema),
  handleController(moveItemOnBoard)
);

// application routes
router.get("/", validateQuery(listQuerySchema), handleController(list));
// Before "/:id", or "overview" is taken for an application id.
router.get("/overview", validateQuery(overviewQuerySchema), handleController(overview));
router.get("/:id", validateParams(idParamsSchema), handleController(get));
router.get("/:id/files", validateParams(idParamsSchema), handleController(files));
router.post("/", validateBody(createBodySchema), handleController(create));
router.post("/assess-waiting", validateBody(assessWaitingBodySchema), handleController(assessWaiting));
router.post("/:id/assess", validateParams(idParamsSchema), handleController(assess));
router.put("/:id", validateParams(idParamsSchema), validateBody(updateBodySchema), handleController(update));
router.put(
  "/:id/status",
  validateParams(idParamsSchema),
  validateBody(statusUpdateBodySchema),
  handleController(statusUpdate)
);
router.delete("/:id/soft", validateParams(idParamsSchema), handleController(softRemove));
router.delete("/:id/hard", validateParams(idParamsSchema), handleController(hardRemove));
router.put("/:id/restore", validateParams(idParamsSchema), handleController(restore));

export default router;
