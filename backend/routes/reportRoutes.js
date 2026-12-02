const express = require("express");
const reportController = require("../controllers/reportController");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(requireAuth);

router.get("/daily", reportController.dailyReport);
router.get("/weekly", reportController.weeklyReport);
router.get("/monthly", reportController.monthlyReport);
router.get("/history", reportController.historyReport);

module.exports = router;
