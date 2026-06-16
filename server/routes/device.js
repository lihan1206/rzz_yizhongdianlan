const express = require('express');
const router = express.Router();
const { queryAll, queryOne } = require('../database');
const { authMiddleware } = require('../middleware/auth');

router.use(authMiddleware);

router.get('/status', (req, res) => {
    const row = queryOne('SELECT online, work_state, current_task, updated_at FROM device_status WHERE id = 1');
    if (!row) {
        return res.json({ online: false, work_state: 'offline', current_task: '', updated_at: '' });
    }
    res.json({
        online: row.online === 1,
        work_state: row.work_state,
        current_task: row.current_task,
        updated_at: row.updated_at
    });
});

router.get('/stats', (req, res) => {
    const todayCountRow = queryOne("SELECT COUNT(*) as cnt FROM task_records WHERE date(created_at) = date('now','localtime')");
    const todayCount = todayCountRow ? todayCountRow.cnt : 0;

    const todayLengthRow = queryOne("SELECT COALESCE(SUM(length), 0) as total FROM task_records WHERE date(created_at) = date('now','localtime') AND result = 'success'");
    const todayLength = todayLengthRow ? todayLengthRow.total : 0;

    const totalCountRow = queryOne('SELECT COUNT(*) as cnt FROM task_records');
    const totalCount = totalCountRow ? totalCountRow.cnt : 0;

    const totalLengthRow = queryOne("SELECT COALESCE(SUM(length), 0) as total FROM task_records WHERE result = 'success'");
    const totalLength = totalLengthRow ? totalLengthRow.total : 0;

    res.json({
        todayCount,
        todayLength,
        totalCount,
        totalLength
    });
});

router.get('/history', (req, res) => {
    const { hours = 24 } = req.query;
    const records = queryAll(
        `SELECT work_state, COUNT(*) as cnt
         FROM device_status
         WHERE updated_at >= datetime('now', '-${parseInt(hours)} hours')
         GROUP BY work_state`,
        []
    );
    res.json(records);
});

router.get('/uptime', (req, res) => {
    const total = queryOne('SELECT COUNT(*) as cnt FROM device_status');
    const online = queryOne('SELECT COUNT(*) as cnt FROM device_status WHERE online = 1');
    const uptime = total && online ? ((online.cnt / total.cnt) * 100).toFixed(2) : '0.00';
    res.json({ uptime, totalRecords: total ? total.cnt : 0, onlineRecords: online ? online.cnt : 0 });
});

module.exports = router;
