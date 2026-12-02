const express = require("express");
const { body } = require("express-validator");
const migrationController = require("../controllers/migrationController");
const { requireAuth, verifyCsrf } = require("../middleware/authMiddleware");
const { handleValidationErrors } = require("../middleware/validationMiddleware");

const router = express.Router();

router.use(requireAuth);

router.post(
    "/local-import",
    verifyCsrf,
    [
        body("tasks").optional().isArray({ max: 200 }).withMessage("Tasks must be an array (max 200 items)."),
        body("sessions").optional().isArray({ max: 500 }).withMessage("Sessions must be an array (max 500 items)."),
        body("settings").optional({ values: "null" }).isObject().withMessage("Settings must be an object.")
    ],
    handleValidationErrors,
    migrationController.importLocalData
);

module.exports = router;
