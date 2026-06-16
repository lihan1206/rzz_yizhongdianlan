const express = require('express');
const router = express.Router();
const { queryAll, queryOne } = require('../database');
const { authMiddleware } = require('../middleware/auth');

router.use(authMiddleware);

router.get('/daily', (req, res) => {
    const days = parseInt(req.query.days) || 7;
    const records = queryAll(
        `SELECT date(created_at) as date, COUNT(*) as count, SUM(length) as total_length,
         SUM(CASE WHEN result = 'success' THEN 1 ELSE 0 END) as success_count,
         SUM(CASE WHEN result = 'failed' THEN 1 ELSE 0 END) as failed_count,
         SUM(CASE WHEN result = 'interrupted' THEN 1 ELSE 0 END) as interrupted_count
         FROM task_records
         WHERE created_at >= date('now', '-${days} days')
         GROUP BY date(created_at)
         ORDER BY date ASC`
    );
    res.json(records);
});

router.get('/operators', (req, res) => {
    const records = queryAll(
        `SELECT operator, COUNT(*) as total_count,
         SUM(CASE WHEN result = 'success' THEN 1 ELSE 0 END) as success_count,
         SUM(length) as total_length,
         SUM(duration) as total_duration
         FROM task_records
         GROUP BY operator
         ORDER BY total_count DESC`
    );
    res.json(records);
});

router.get('/cable-stats', (req, res) => {
    const records = queryAll(
        `SELECT cable_spec, COUNT(*) as count, SUM(length) as total_length,
         AVG(duration) as avg_duration
         FROM task_records
         WHERE cable_spec IS NOT NULL AND cable_spec != ''
         GROUP BY cable_spec
         ORDER BY count DESC
         LIMIT 20`
    );
    res.json(records);
});

router.get('/speed-stats', (req, res) => {
    const records = queryAll(
        `SELECT speed, COUNT(*) as count, SUM(length) as total_length,
         AVG(duration) as avg_duration,
         SUM(CASE WHEN result = 'success' THEN 1 ELSE 0 END) * 100.0 / COUNT(*) as success_rate
         FROM task_records
         GROUP BY speed`
    );
    res.json(records);
});

router.get('/monthly', (req, res) => {
    const records = queryAll(
        `SELECT strftime('%Y-%m', created_at) as month,
         COUNT(*) as count, SUM(length) as total_length,
         SUM(CASE WHEN result = 'success' THEN 1 ELSE 0 END) as success_count
         FROM task_records
         GROUP BY strftime('%Y-%m', created_at)
         ORDER BY month DESC
         LIMIT 12`
    );
    res.json(records);
});

router.get('/summary', (req, res) => {
    const totalRow = queryOne('SELECT COUNT(*) as cnt, SUM(length) as total_length FROM task_records WHERE result = ?', ['success']);
    const avgDailyRow = queryOne("SELECT AVG(daily_count) as avg FROM (SELECT COUNT(*) as daily_count FROM task_records GROUP BY date(created_at))");
    const successRateRow = queryOne("SELECT COUNT(*) * 100.0 / (SELECT COUNT(*) FROM task_records WHERE result != '') as rate FROM task_records WHERE result = 'success'");
    const peakHourRow = queryOne("SELECT strftime('%H', created_at) as hour, COUNT(*) as cnt FROM task_records GROUP BY hour ORDER BY cnt DESC LIMIT 1");

    res.json({
        totalTasks: totalRow ? totalRow.cnt : 0,
        totalLength: totalRow ? totalRow.total_length : 0,
        avgDailyTasks: avgDailyRow ? Math.round(avgDailyRow.avg || 0) : 0,
        successRate: successRateRow ? (successRateRow.rate || 0).toFixed(1) : 0,
        peakHour: peakHourRow ? peakHourRow.hour : '09'
    });
});

module.exports = router;