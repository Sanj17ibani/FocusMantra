const express = require("express");
const { body } = require("express-validator");
const sessionController = require("../controllers/sessionController");
const { requireAuth, verifyCsrf } = require("../middleware/authMiddleware");
const { handleValidationErrors, validateObjectIdParam } = require("../middleware/validationMiddleware");

const router = express.Router();

router.use(requireAuth);

router.get("/", sessionController.getSessions);

router.post(
    "/",
    verifyCsrf,
    [
        body("mode")
            .notEmpty()
            .withMessage("Session mode is required.")
            .custom((v) => ["pomodoro", "short break", "shortbreak", "long break", "longbreak"].includes(String(v).toLowerCase()))
            .withMessage("Mode must be Pomodoro, Short Break, or Long Break."),
        body("duration")
            .isInt({ min: 60, max: 10800 })
            .withMessage("Duration must be between 60 and 10800 seconds."),
        body("actualDuration")
            .optional()
            .isInt({ min: 0, max: 10800 })
            .withMessage("Actual duration must be between 0 and 10800 seconds."),
        body("startTime").isISO8601().withMessage("Valid ISO startTime is required."),
        body("endTime").isISO8601().withMessage("Valid ISO endTime is required."),
        body("status")
            .optional()
            .custom((v) => ["completed", "interrupted"].includes(String(v).toLowerCase()))
            .withMessage("Status must be Completed or Interrupted."),
        body("idempotencyKey")
            .optional()
            .isString()
            .isLength({ min: 4, max: 128 })
            .withMessage("Idempotency key must be between 4 and 128 characters.")
    ],
    handleValidationErrors,
    sessionController.createSession
);

router.get("/:id", validateObjectIdParam("id"), sessionController.getSessionById);

router.patch(
    "/:id/interrupt",
    verifyCsrf,
    validateObjectIdParam("id"),
    [body("endTime").optional().isISO8601().withMessage("endTime must be a valid ISO date.")],
    handleValidationErrors,
    sessionController.interruptSession
);

module.exports = router;
