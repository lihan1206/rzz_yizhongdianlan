const express = require('express');
const router = express.Router();
const { getDb, saveDb, queryAll, queryOne, getLastInsertId } = require('../database');
const { authMiddleware } = require('../middleware/auth');

router.use(authMiddleware);

router.get('/presets', (req, res) => {
    const rows = queryAll('SELECT id, name, length, speed, mode, cable_spec, created_by, created_at FROM params_presets ORDER BY created_at DESC');
    res.json(rows);
});

router.post('/presets', (req, res) => {
    const { name, length, speed, mode, cable_spec } = req.body;
    if (!name || length === undefined || !speed) {
        return res.status(400).json({ error: '请填写完整的预设参数' });
    }

    const db = getDb();
    db.run('INSERT INTO params_presets (name, length, speed, mode, cable_spec, created_by) VALUES (?, ?, ?, ?, ?, ?)',
        [name, length, speed, mode || 'single', cable_spec || '', req.user.id]);
    saveDb();

    const id = getLastInsertId('params_presets');
    res.json({ id, message: '预设保存成功' });
});

router.delete('/presets/:id', (req, res) => {
    const db = getDb();
    db.run('DELETE FROM params_presets WHERE id = ?', [req.params.id]);
    saveDb();
    res.json({ message: '预设已删除' });
});

router.get('/current', (req, res) => {
    const row = queryOne('SELECT length, speed, mode, cable_spec FROM params_presets ORDER BY created_at DESC LIMIT 1');
    if (row) {
        res.json(row);
    } else {
        res.json({ length: 50, speed: 'medium', mode: 'single', cable_spec: '' });
    }
});

module.exports = router;
