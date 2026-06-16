const express = require('express');
const router = express.Router();
const { getDb, saveDb, queryAll, queryOne } = require('../database');
const { authMiddleware, adminOnly } = require('../middleware/auth');

router.use(authMiddleware);

router.get('/', (req, res) => {
    const rows = queryAll('SELECT key, value, description, updated_at, updated_by FROM system_settings ORDER BY key');
    const settings = {};
    rows.forEach(row => {
        settings[row.key] = {
            value: row.value,
            description: row.description,
            updated_at: row.updated_at,
            updated_by: row.updated_by
        };
    });
    res.json(settings);
});

router.put('/', adminOnly, (req, res) => {
    const { key, value, description } = req.body;
    if (!key) {
        return res.status(400).json({ error: '设置项键不能为空' });
    }

    const db = getDb();
    const existing = queryOne('SELECT id FROM system_settings WHERE key = ?', [key]);

    if (existing) {
        db.run('UPDATE system_settings SET value = ?, description = ?, updated_at = datetime("now","localtime"), updated_by = ? WHERE key = ?',
            [value || '', description || '', req.user.username, key]);
    } else {
        db.run('INSERT INTO system_settings (key, value, description, updated_by) VALUES (?, ?, ?, ?)',
            [key, value || '', description || '', req.user.username]);
    }
    saveDb();
    res.json({ message: '设置已保存' });
});

router.delete('/:key', adminOnly, (req, res) => {
    const db = getDb();
    db.run('DELETE FROM system_settings WHERE key = ?', [req.params.key]);
    saveDb();
    res.json({ message: '设置已删除' });
});

router.get('/logs', (req, res) => {
    const { page = 1, pageSize = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(pageSize);
    const records = queryAll(
        'SELECT id, action, target_key, old_value, new_value, operator, created_at FROM setting_logs ORDER BY created_at DESC LIMIT ? OFFSET ?',
        [parseInt(pageSize), offset]
    );
    const totalRow = queryOne('SELECT COUNT(*) as cnt FROM setting_logs');
    res.json({
        records,
        total: totalRow ? totalRow.cnt : 0,
        page: parseInt(page),
        pageSize: parseInt(pageSize)
    });
});

module.exports = router;