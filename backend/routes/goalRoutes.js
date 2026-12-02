const express = require("express");
const { body } = require("express-validator");
const goalController = require("../controllers/goalController");
const { requireAuth, verifyCsrf } = require("../middleware/authMiddleware");
const { handleValidationErrors } = require("../middleware/validationMiddleware");

const router = express.Router();

router.use(requireAuth);

const goalValidators = [
    body("dailyFocusTarget")
        .optional()
        .isInt({ min: 0, max: 24 })
        .withMessage("Daily focus target must be between 0 and 24 sessions."),
    body("weeklyFocusTarget")
        .optional()
        .isInt({ min: 0, max: 10080 })
        .withMessage("Weekly focus target must be between 0 and 10080 minutes.")
];

router.get("/", goalController.getGoals);
router.post("/", verifyCsrf, goalValidators, handleValidationErrors, goalController.createGoal);
router.put("/", verifyCsrf, goalValidators, handleValidationErrors, goalController.updateGoal);

module.exports = router;
