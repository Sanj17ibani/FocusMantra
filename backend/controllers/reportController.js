const {
    parseTimezoneOffsetMinutes,
    getDailyReport,
    getWeeklyReport,
    getMonthlyReport,
    getSessionHistory
} = require("../services/analyticsService");

/**
 * GET /api/reports/daily
 */
async function dailyReport(req, res, next) {
    try {
        const tzOffset = parseTimezoneOffsetMinutes(req.query.tzOffsetMinutes);
        const report = await getDailyReport(req.user._id, tzOffset);
        return res.status(200).json({
            success: true,
            message: "Daily report generated successfully.",
            data: report
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * GET /api/reports/weekly
 */
async function weeklyReport(req, res, next) {
    try {
        const tzOffset = parseTimezoneOffsetMinutes(req.query.tzOffsetMinutes);
        const report = await getWeeklyReport(req.user._id, tzOffset);
        return res.status(200).json({
            success: true,
            message: "Weekly report generated successfully.",
            data: report
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * GET /api/reports/monthly
 */
async function monthlyReport(req, res, next) {
    try {
        const tzOffset = parseTimezoneOffsetMinutes(req.query.tzOffsetMinutes);
        const report = await getMonthlyReport(req.user._id, tzOffset);
        return res.status(200).json({
            success: true,
            message: "Monthly report generated successfully.",
            data: report
        });
    } catch (err) {
        return next(err);
    }
}

/**
 * GET /api/reports/history
 */
async function historyReport(req, res, next) {
    try {
        const result = await getSessionHistory(req.user._id, {
            page: req.query.page,
            limit: req.query.limit,
            mode: req.query.mode,
            status: req.query.status
        });
        return res.status(200).json({
            success: true,
            message: "Session history retrieved successfully.",
            data: result
        });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    dailyReport,
    weeklyReport,
    monthlyReport,
    historyReport
};
