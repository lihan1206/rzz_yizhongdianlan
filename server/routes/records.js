const express = require('express');
const router = express.Router();
const { getDb, saveDb, queryAll, queryOne } = require('../database');
const { authMiddleware } = require('../middleware/auth');

router.use(authMiddleware);

router.get('/', (req, res) => {
    const { page = 1, pageSize = 10, result, startDate, endDate } = req.query;

    let where = [];
    let params = [];

    if (result && result !== 'all') {
        where.push('result = ?');
        params.push(result);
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

    const countRow = queryOne('SELECT COUNT(*) as cnt FROM task_records ' + whereClause, params);
    const total = countRow ? countRow.cnt : 0;

    const offset = (parseInt(page) - 1) * parseInt(pageSize);
    const records = queryAll(
        `SELECT id, operator, length, speed, mode, cable_spec, result, duration, remark, created_at
         FROM task_records ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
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

router.get('/export', (req, res) => {
    const { result, startDate, endDate } = req.query;

    let where = [];
    let params = [];

    if (result && result !== 'all') {
        where.push('result = ?');
        params.push(result);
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

    const records = queryAll(
        `SELECT id, operator, length, speed, mode, cable_spec, result, duration, remark, created_at
         FROM task_records ${whereClause} ORDER BY created_at DESC`,
        params
    );

    const speedLabel = { low: '低速', medium: '中速', high: '高速' };
    const modeLabel = { single: '单层剥线', double: '双层剥线' };
    const resultLabel = { success: '成功', failed: '失败', interrupted: '中断' };

    let csv = '\uFEFF序号,操作人员,剥线长度(mm),剥线速度,剥线模式,电缆规格,操作结果,耗时(秒),备注,操作时间\n';
    records.forEach((r, i) => {
        csv += `${i + 1},${r.operator},${r.length},${speedLabel[r.speed] || r.speed},${modeLabel[r.mode] || r.mode},${r.cable_spec},${resultLabel[r.result] || r.result},${r.duration},${r.remark || ''},${r.created_at}\n`;
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=task_records.csv');
    res.send(csv);
});

router.delete('/:id', (req, res) => {
    const db = getDb();
    db.run('DELETE FROM task_records WHERE id = ?', [req.params.id]);
    saveDb();
    res.json({ message: '记录已删除' });
});

router.get('/summary', (req, res) => {
    const { startDate, endDate } = req.query;

    let where = [];
    let params = [];

    if (startDate) {
        where.push('created_at >= ?');
        params.push(startDate + ' 00:00:00');
    }
    if (endDate) {
        where.push('created_at <= ?');
        params.push(endDate + ' 23:59:59');
    }

    const whereClause = where.length > 0 ? 'WHERE ' + where.join(' AND ') : '';

    const total = queryOne('SELECT COUNT(*) as cnt, SUM(length) as total_length, SUM(duration) as total_duration FROM task_records ' + whereClause, params);
    const success = queryOne('SELECT COUNT(*) as cnt FROM task_records ' + whereClause + ' AND result = ?', [...params, 'success']);
    const failed = queryOne('SELECT COUNT(*) as cnt FROM task_records ' + whereClause + ' AND result = ?', [...params, 'failed']);
    const interrupted = queryOne('SELECT COUNT(*) as cnt FROM task_records ' + whereClause + ' AND result = ?', [...params, 'interrupted']);

    res.json({
        totalCount: total ? total.cnt : 0,
        successCount: success ? success.cnt : 0,
        failedCount: failed ? failed.cnt : 0,
        interruptedCount: interrupted ? interrupted.cnt : 0,
        totalLength: total ? total.total_length : 0,
        totalDuration: total ? total.total_duration : 0
    });
});

router.get('/operators', (req, res) => {
    const operators = queryAll('SELECT DISTINCT operator FROM task_records ORDER BY operator');
    res.json(operators.map(o => o.operator));
});

router.delete('/batch', (req, res) => {
    const { ids } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ error: '请选择要删除的记录' });
    }

    const db = getDb();
    const placeholders = ids.map(() => '?').join(',');
    db.run('DELETE FROM task_records WHERE id IN (' + placeholders + ')', ids);
    saveDb();

    res.json({ message: '批量删除完成', deleted: ids.length });
});

module.exports = router;
