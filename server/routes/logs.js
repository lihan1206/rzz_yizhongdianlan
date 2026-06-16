const express = require('express');
const router = express.Router();
const { getDb, saveDb, queryAll, queryOne } = require('../database');
const { authMiddleware } = require('../middleware/auth');

router.use(authMiddleware);

router.get('/', (req, res) => {
    const { page = 1, pageSize = 20, action, operator, startDate, endDate } = req.query;
    let where = [];
    let params = [];

    if (action && action !== 'all') {
        where.push('action = ?');
        params.push(action);
    }
    if (operator && operator !== 'all') {
        where.push('operator = ?');
        params.push(operator);
    }
    if (startDate) {
        where.push('created_at >= ?');
        params.push(startDate + ' 00:00:00');
    }
    if (endDate) {
        where.push('created_at <= ?');
        params.push(endDate + ' 23:59:59');
    }

    const whereClause = where.length > 0 ? 'WHERE ' + where.join(' AND ') : '';
    const countRow = queryOne('SELECT COUNT(*) as cnt FROM setting_logs ' + whereClause, params);
    const total = countRow ? countRow.cnt : 0;
    const offset = (parseInt(page) - 1) * parseInt(pageSize);

    const records = queryAll(
        `SELECT id, action, target_key, old_value, new_value, operator, created_at
         FROM setting_logs ${whereClause}
         ORDER BY created_at DESC
         LIMIT ? OFFSET ?`,
        [...params, parseInt(pageSize), offset]
    );

    res.json({
        records,
        total,
        page: parseInt(page),
        pageSize: parseInt(pageSize),
        totalPages: Math.ceil(total / parseInt(pageSize))
    });
});

router.get('/actions', (req, res) => {
    const actions = queryAll('SELECT DISTINCT action FROM setting_logs ORDER BY action');
    res.json(actions.map(a => a.action));
});

router.get('/operators', (req, res) => {
    const operators = queryAll('SELECT DISTINCT operator FROM setting_logs ORDER BY operator');
    res.json(operators.map(o => o.operator));
});

router.get('/stats', (req, res) => {
    const today = new Date().toISOString().split('T')[0];
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const todayCount = queryOne(
        "SELECT COUNT(*) as cnt FROM setting_logs WHERE date(created_at) = ?",
        [today]
    );

    const weekCount = queryOne(
        "SELECT COUNT(*) as cnt FROM setting_logs WHERE date(created_at) >= ?",
        [weekAgo]
    );

    const byAction = queryAll(
        `SELECT action, COUNT(*) as cnt
         FROM setting_logs
         WHERE date(created_at) >= ?
         GROUP BY action
         ORDER BY cnt DESC`,
        [weekAgo]
    );

    const byOperator = queryAll(
        `SELECT operator, COUNT(*) as cnt
         FROM setting_logs
         WHERE date(created_at) >= ?
         GROUP BY operator
         ORDER BY cnt DESC`,
        [weekAgo]
    );

    res.json({
        todayCount: todayCount ? todayCount.cnt : 0,
        weekCount: weekCount ? weekCount.cnt : 0,
        byAction,
        byOperator
    });
});

router.post('/', (req, res) => {
    const { action, target_key, old_value, new_value } = req.body;

    if (!action || !target_key) {
        return res.status(400).json({ error: '请填写完整的日志信息' });
    }

    const db = getDb();
    db.run(
        'INSERT INTO setting_logs (action, target_key, old_value, new_value, operator) VALUES (?, ?, ?, ?, ?)',
        [action, target_key, old_value || '', new_value || '', req.user.username]
    );
    saveDb();

    const id = queryOne('SELECT MAX(id) as id FROM setting_logs');
    res.json({ id: id ? id.id : 0, message: '日志记录已添加' });
});

router.delete('/cleanup', (req, res) => {
    const { days = 30 } = req.body;

    const cutoffDate = new Date(Date.now() - parseInt(days) * 24 * 60 * 60 * 1000)
        .toISOString()
        .split('T')[0];

    const db = getDb();
    const result = db.run("DELETE FROM setting_logs WHERE date(created_at) < ?", [cutoffDate]);
    saveDb();

    res.json({ message: '日志清理完成', deleted: db.getRowsModified() });
});

module.exports = router;