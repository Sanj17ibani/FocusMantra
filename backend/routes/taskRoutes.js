const express = require("express");
const { body } = require("express-validator");
const taskController = require("../controllers/taskController");
const { requireAuth, verifyCsrf } = require("../middleware/authMiddleware");
const { handleValidationErrors, validateObjectIdParam } = require("../middleware/validationMiddleware");
const { VALID_CATEGORIES } = require("../models/Task");

const router = express.Router();

// All task endpoints require authentication; mutations enforce CSRF protection
router.use(requireAuth);

const taskCreateValidators = [
    body("title")
        .trim()
        .notEmpty()
        .withMessage("Task title is required.")
        .isLength({ max: 120 })
        .withMessage("Task title must be 120 characters or fewer."),
    body("description")
        .optional({ values: "null" })
        .isString()
        .isLength({ max: 400 })
        .withMessage("Description must be 400 characters or fewer."),
    body("priority")
        .optional()
        .custom((v) => ["low", "medium", "high"].includes(String(v).toLowerCase()))
        .withMessage("Priority must be Low, Medium, or High."),
    body("category")
        .optional()
        .isIn(VALID_CATEGORIES)
        .withMessage(`Category must be one of: ${VALID_CATEGORIES.join(", ")}.`),
    body("dueDate")
        .optional({ values: "falsy" })
        .isISO8601()
        .withMessage("Due date must be a valid date."),
    body("estimatedPomodoros")
        .optional()
        .isInt({ min: 1, max: 99 })
        .withMessage("Estimated Pomodoros must be a whole number between 1 and 99.")
];

const taskUpdateValidators = [
    body("title")
        .optional()
        .trim()
        .notEmpty()
        .withMessage("Task title cannot be empty.")
        .isLength({ max: 120 })
        .withMessage("Task title must be 120 characters or fewer."),
    body("description")
        .optional({ values: "null" })
        .isString()
        .isLength({ max: 400 })
        .withMessage("Description must be 400 characters or fewer."),
    body("priority")
        .optional()
        .custom((v) => ["low", "medium", "high"].includes(String(v).toLowerCase()))
        .withMessage("Priority must be Low, Medium, or High."),
    body("category")
        .optional()
        .isIn(VALID_CATEGORIES)
        .withMessage(`Category must be one of: ${VALID_CATEGORIES.join(", ")}.`),
    body("dueDate")
        .optional({ values: "falsy" })
        .isISO8601()
        .withMessage("Due date must be a valid date."),
    body("estimatedPomodoros")
        .optional()
        .isInt({ min: 1, max: 99 })
        .withMessage("Estimated Pomodoros must be a whole number between 1 and 99.")
];

router.get("/", taskController.getTasks);
router.post("/", verifyCsrf, taskCreateValidators, handleValidationErrors, taskController.createTask);
router.get("/:id", validateObjectIdParam("id"), taskController.getTaskById);
router.put("/:id", verifyCsrf, validateObjectIdParam("id"), taskUpdateValidators, handleValidationErrors, taskController.updateTask);
router.patch(
    "/:id/status",
    verifyCsrf,
    validateObjectIdParam("id"),
    [
        body("status")
            .optional()
            .custom((v) => ["pending", "completed"].includes(String(v).toLowerCase()))
            .withMessage("Status must be Pending or Completed.")
    ],
    handleValidationErrors,
    taskController.updateTaskStatus
);
router.delete("/:id", verifyCsrf, validateObjectIdParam("id"), taskController.deleteTask);

module.exports = router;
