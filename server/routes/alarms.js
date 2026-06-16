const express = require('express');
const router = express.Router();
const { getDb, saveDb, queryAll, queryOne } = require('../database');
const { authMiddleware } = require('../middleware/auth');

router.use(authMiddleware);

router.get('/', (req, res) => {
    const { page = 1, pageSize = 20, level, startDate, endDate } = req.query;

    let where = [];
    let params = [];

    if (level && level !== 'all') {
        where.push('level = ?');
        params.push(level);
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

    const countRow = queryOne('SELECT COUNT(*) as cnt FROM alarm_logs ' + whereClause, params);
    const total = countRow ? countRow.cnt : 0;

    const offset = (parseInt(page) - 1) * parseInt(pageSize);
    const records = queryAll(
        `SELECT id, level, code, message, operator, resolved, resolved_by, resolved_at, created_at
         FROM alarm_logs ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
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

router.post('/', (req, res) => {
    const { level, code, message } = req.body;
    if (!level || !message) {
        return res.status(400).json({ error: '请填写报警等级和报警信息' });
    }

    const db = getDb();
    const operator = req.user.username;
    db.run('INSERT INTO alarm_logs (level, code, message, operator) VALUES (?, ?, ?, ?)',
        [level, code || '', message, operator]);
    saveDb();

    const id = queryOne('SELECT MAX(id) as id FROM alarm_logs');
    res.json({ id: id ? id.id : 0, message: '报警记录已添加' });
});

router.put('/:id/resolve', (req, res) => {
    const db = getDb();
    const resolvedBy = req.user.username;
    db.run("UPDATE alarm_logs SET resolved = 1, resolved_by = ?, resolved_at = datetime('now','localtime') WHERE id = ?",
        [resolvedBy, req.params.id]);
    saveDb();
    res.json({ message: '报警已处理' });
});

router.delete('/:id', (req, res) => {
    const db = getDb();
    db.run('DELETE FROM alarm_logs WHERE id = ?', [req.params.id]);
    saveDb();
    res.json({ message: '报警记录已删除' });
});

router.get('/stats', (req, res) => {
    const todayRow = queryOne("SELECT COUNT(*) as cnt FROM alarm_logs WHERE date(created_at) = date('now','localtime')");
    const todayCount = todayRow ? todayRow.cnt : 0;

    const unresolvedRow = queryOne('SELECT COUNT(*) as cnt FROM alarm_logs WHERE resolved = 0');
    const unresolvedCount = unresolvedRow ? unresolvedRow.cnt : 0;

    const criticalRow = queryOne("SELECT COUNT(*) as cnt FROM alarm_logs WHERE level = 'critical' AND resolved = 0");
    const criticalCount = criticalRow ? criticalRow.cnt : 0;

    res.json({
        todayCount,
        unresolvedCount,
        criticalCount
    });
});

function addAlarm(level, code, message, operator) {
    const db = getDb();
    db.run('INSERT INTO alarm_logs (level, code, message, operator) VALUES (?, ?, ?, ?)',
        [level, code || '', message, operator || 'system']);
    saveDb();
}

module.exports = router;
module.exports.addAlarm = addAlarm;