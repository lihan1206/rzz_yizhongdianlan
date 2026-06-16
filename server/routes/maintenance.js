const express = require('express');
const router = express.Router();
const { getDb, saveDb, queryAll, queryOne } = require('../database');
const { authMiddleware } = require('../middleware/auth');

router.use(authMiddleware);

router.get('/', (req, res) => {
    const { page = 1, pageSize = 20, type, startDate, endDate } = req.query;

    let where = [];
    let params = [];

    if (type && type !== 'all') {
        where.push('type = ?');
        params.push(type);
    }
    if (startDate) {
        where.push('maintain_date >= ?');
        params.push(startDate);
    }
    if (endDate) {
        where.push('maintain_date <= ?');
        params.push(endDate);
    }

    const whereClause = where.length > 0 ? 'WHERE ' + where.join(' AND ') : '';

    const countRow = queryOne('SELECT COUNT(*) as cnt FROM maintenance_records ' + whereClause, params);
    const total = countRow ? countRow.cnt : 0;

    const offset = (parseInt(page) - 1) * parseInt(pageSize);
    const records = queryAll(
        `SELECT id, type, maintain_date, description, operator, result, next_date, created_at
         FROM maintenance_records ${whereClause} ORDER BY maintain_date DESC LIMIT ? OFFSET ?`,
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
    const { type, maintain_date, description, result, next_date } = req.body;
    if (!type || !maintain_date || !description) {
        return res.status(400).json({ error: '请填写完整的维护信息' });
    }

    const db = getDb();
    const operator = req.user.username;
    db.run('INSERT INTO maintenance_records (type, maintain_date, description, operator, result, next_date) VALUES (?, ?, ?, ?, ?, ?)',
        [type, maintain_date, description, operator, result || '', next_date || '']);
    saveDb();

    const id = queryOne('SELECT MAX(id) as id FROM maintenance_records');
    res.json({ id: id ? id.id : 0, message: '维护记录已添加' });
});

router.put('/:id', (req, res) => {
    const { type, maintain_date, description, result, next_date } = req.body;
    const db = getDb();
    db.run('UPDATE maintenance_records SET type = ?, maintain_date = ?, description = ?, result = ?, next_date = ? WHERE id = ?',
        [type, maintain_date, description, result || '', next_date || '', req.params.id]);
    saveDb();
    res.json({ message: '维护记录已更新' });
});

router.delete('/:id', (req, res) => {
    const db = getDb();
    db.run('DELETE FROM maintenance_records WHERE id = ?', [req.params.id]);
    saveDb();
    res.json({ message: '维护记录已删除' });
});

router.get('/upcoming', (req, res) => {
    const records = queryAll(
        "SELECT id, type, description, next_date, operator FROM maintenance_records WHERE next_date IS NOT NULL AND next_date != '' AND next_date <= date('now', '+7 days') ORDER BY next_date ASC LIMIT 10"
    );
    res.json(records);
});

module.exports = router;